import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { buildLunarMemorials } from '../shared/lunar';
import { computeClanStats, generateNextMemberId, membersToCsv, parseCsvToRecords } from '../shared/stats';
import type {
  BootstrapPayload,
  ClanSettings,
  Member,
  MemberPhoto,
  Proposal,
  ProposalAction,
  UserRole,
} from '../shared/types';
import {
  askGenealogyAssistant,
  composeAncestralText,
  digitizeGenealogySource,
  GEMINI_MODEL,
  resolveApiKey,
  suggestSafeNames,
} from './ai';
import { createSessionToken, hashPassword, verifyPassword, verifySessionToken } from './auth';
import { db, initDatabase, UPLOADS_DIR } from './db';
import { realtimeHub } from './realtime';
import { seedDemoData } from './seed';

initDatabase();
seedDemoData(false);

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

// Configure Multer for photo uploads (avatar & gallery)
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.jpg';
    const memberId = String(req.params.id || 'member').replace(/[^a-zA-Z0-9_-]/g, '');
    cb(null, `${memberId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Chỉ chấp nhận định dạng ảnh JPG, PNG, WEBP hoặc GIF (tối đa 5MB).'));
    }
  },
});

// Extend Express Request with role
interface AuthedRequest extends Request {
  userRole?: UserRole;
}

function attachRole(req: AuthedRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
  req.userRole = verifySessionToken(token);
  next();
}

function requireRole(allowed: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const role = req.userRole ?? 'guest';
    if (!allowed.includes(role)) {
      res.status(403).json({
        error:
          allowed.includes('member') && !allowed.includes('guest')
            ? 'Tính năng này yêu cầu đăng nhập quyền Thành viên hoặc Quản trị viên.'
            : 'Tính năng này chỉ dành cho Quản trị viên (Admin).',
      });
      return;
    }
    next();
  };
}

app.use(attachRole);

// ---------- DB helpers ----------
function getAllMembers(): Member[] {
  return db
    .prepare('SELECT * FROM members ORDER BY generation ASC, child_order ASC, id ASC')
    .all() as unknown as Member[];
}

function getAllPhotosMap(): Record<string, MemberPhoto[]> {
  const rows = db
    .prepare('SELECT * FROM member_photos ORDER BY is_avatar DESC, created_at DESC')
    .all() as unknown as MemberPhoto[];
  const map: Record<string, MemberPhoto[]> = {};
  for (const r of rows) {
    if (!map[r.member_id]) map[r.member_id] = [];
    map[r.member_id].push(r);
  }
  return map;
}

function getSettingsRow() {
  return db.prepare('SELECT * FROM clan_settings WHERE id = 1').get() as unknown as ClanSettings & {
    member_password_hash: string;
    admin_password_hash: string;
  };
}

function getPublicSettings(): ClanSettings {
  const row = getSettingsRow();
  return {
    clan_name: row.clan_name,
    clan_subtitle: row.clan_subtitle,
    scroll_motto: row.scroll_motto,
    hometown: row.hometown,
    ancestral_hall: row.ancestral_hall,
    updated_at: row.updated_at,
  };
}

function getPendingProposalsCount(): number {
  const row = db
    .prepare("SELECT COUNT(*) as cnt FROM proposals WHERE status = 'pending'")
    .get() as { cnt: number };
  return row.cnt;
}

function sanitizeMemberPayload(
  body: Record<string, unknown>,
  fallback?: Partial<Member>
): Omit<Member, 'created_at' | 'updated_at'> {
  const gender = body.gender === 'female' ? 'female' : body.gender === 'male' ? 'male' : fallback?.gender ?? 'male';
  const validTypes = ['xuat_dinh', 'con_gai', 'vo_dau', 'chong_re'] as const;
  const rawType = String(body.member_type ?? fallback?.member_type ?? (gender === 'male' ? 'xuat_dinh' : 'con_gai'));
  const memberType = (validTypes as readonly string[]).includes(rawType)
    ? (rawType as Member['member_type'])
    : gender === 'male'
    ? 'xuat_dinh'
    : 'con_gai';

  const status = body.status === 'deceased' ? 'deceased' : body.status === 'alive' ? 'alive' : fallback?.status ?? 'alive';

  const nullIfEmpty = (v: unknown, fb?: string | null): string | null => {
    if (v === undefined) return fb ?? null;
    if (v === null) return null;
    const s = String(v).trim();
    return s.length > 0 ? s : null;
  };

  return {
    id: String(body.id ?? fallback?.id ?? '').trim(),
    full_name: String(body.full_name ?? fallback?.full_name ?? '').trim(),
    taboo_name: String(body.taboo_name ?? fallback?.taboo_name ?? '').trim(),
    gender,
    member_type: memberType,
    generation: Math.max(1, Number(body.generation ?? fallback?.generation ?? 1) || 1),
    branch_name: String(body.branch_name ?? fallback?.branch_name ?? 'Chi 1 (Trưởng)').trim(),
    child_order: Math.max(1, Number(body.child_order ?? fallback?.child_order ?? 1) || 1),
    is_eldest: Number(body.is_eldest ?? fallback?.is_eldest ?? 0) ? 1 : 0,
    is_martyr: Number(body.is_martyr ?? fallback?.is_martyr ?? 0) ? 1 : 0,
    status,
    birth_date: String(body.birth_date ?? fallback?.birth_date ?? '').trim(),
    death_date: String(body.death_date ?? fallback?.death_date ?? '').trim(),
    lunar_death_date: String(body.lunar_death_date ?? fallback?.lunar_death_date ?? '').trim(),
    father_id: nullIfEmpty(body.father_id, fallback?.father_id),
    mother_id: nullIfEmpty(body.mother_id, fallback?.mother_id),
    spouse_id: nullIfEmpty(body.spouse_id, fallback?.spouse_id),
    avatar_url: String(body.avatar_url ?? fallback?.avatar_url ?? '').trim(),
    occupation: String(body.occupation ?? fallback?.occupation ?? '').trim(),
    workplace: String(body.workplace ?? fallback?.workplace ?? '').trim(),
    academic_degree: String(body.academic_degree ?? fallback?.academic_degree ?? '').trim(),
    academic_title: String(body.academic_title ?? fallback?.academic_title ?? '').trim(),
    awards: String(body.awards ?? fallback?.awards ?? '').trim(),
    address: String(body.address ?? fallback?.address ?? '').trim(),
    phone: String(body.phone ?? fallback?.phone ?? '').trim(),
    husband_family_info: String(body.husband_family_info ?? fallback?.husband_family_info ?? '').trim(),
    biography: String(body.biography ?? fallback?.biography ?? '').trim(),
    notes: String(body.notes ?? fallback?.notes ?? '').trim(),
    verified: Number(body.verified ?? fallback?.verified ?? 1) ? 1 : 0,
    verified_by: String(body.verified_by ?? fallback?.verified_by ?? '').trim(),
    verified_at: (body.verified_at as string | null | undefined) ?? fallback?.verified_at ?? null,
  };
}

function insertMember(m: Omit<Member, 'created_at' | 'updated_at'>): Member {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO members (
      id, full_name, taboo_name, gender, member_type, generation, branch_name,
      child_order, is_eldest, is_martyr, status, birth_date, death_date,
      lunar_death_date, father_id, mother_id, spouse_id, avatar_url,
      occupation, workplace, academic_degree, academic_title, awards,
      address, phone, husband_family_info, biography, notes,
      verified, verified_by, verified_at, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?
    )
  `).run(
    m.id,
    m.full_name,
    m.taboo_name,
    m.gender,
    m.member_type,
    m.generation,
    m.branch_name,
    m.child_order,
    m.is_eldest,
    m.is_martyr,
    m.status,
    m.birth_date,
    m.death_date,
    m.lunar_death_date,
    m.father_id,
    m.mother_id,
    m.spouse_id,
    m.avatar_url,
    m.occupation,
    m.workplace,
    m.academic_degree,
    m.academic_title,
    m.awards,
    m.address,
    m.phone,
    m.husband_family_info,
    m.biography,
    m.notes,
    m.verified,
    m.verified_by,
    m.verified_at,
    now,
    now
  );
  return db.prepare('SELECT * FROM members WHERE id = ?').get(m.id) as unknown as Member;
}

function updateMemberInDb(id: string, m: Omit<Member, 'created_at' | 'updated_at'>): Member {
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE members SET
      full_name = ?, taboo_name = ?, gender = ?, member_type = ?, generation = ?,
      branch_name = ?, child_order = ?, is_eldest = ?, is_martyr = ?, status = ?,
      birth_date = ?, death_date = ?, lunar_death_date = ?, father_id = ?, mother_id = ?,
      spouse_id = ?, avatar_url = ?, occupation = ?, workplace = ?, academic_degree = ?,
      academic_title = ?, awards = ?, address = ?, phone = ?, husband_family_info = ?,
      biography = ?, notes = ?, verified = ?, verified_by = ?, verified_at = ?, updated_at = ?
    WHERE id = ?
  `).run(
    m.full_name,
    m.taboo_name,
    m.gender,
    m.member_type,
    m.generation,
    m.branch_name,
    m.child_order,
    m.is_eldest,
    m.is_martyr,
    m.status,
    m.birth_date,
    m.death_date,
    m.lunar_death_date,
    m.father_id,
    m.mother_id,
    m.spouse_id,
    m.avatar_url,
    m.occupation,
    m.workplace,
    m.academic_degree,
    m.academic_title,
    m.awards,
    m.address,
    m.phone,
    m.husband_family_info,
    m.biography,
    m.notes,
    m.verified,
    m.verified_by,
    m.verified_at,
    now,
    id
  );
  return db.prepare('SELECT * FROM members WHERE id = ?').get(id) as unknown as Member;
}

/**
 * Prevent cycles when linking parent/child (nối nhánh)
 */
function wouldCreateCycle(memberId: string, newParentId: string | null): boolean {
  if (!newParentId) return false;
  if (memberId === newParentId) return true;
  const members = getAllMembers();
  const byId = new Map(members.map((m) => [m.id, m]));
  const visited = new Set<string>();
  const queue = [newParentId];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr === memberId) return true;
    if (visited.has(curr)) continue;
    visited.add(curr);
    const node = byId.get(curr);
    if (node?.father_id) queue.push(node.father_id);
    if (node?.mother_id) queue.push(node.mother_id);
  }
  return false;
}

// ==================== HEALTH CHECK (Cloud Run / AI Studio) ====================
app.get('/api/health', (_req, res) => {
  const { source } = resolveApiKey();
  res.json({
    ok: true,
    service: 'gia-pha-dong-toc',
    geminiConfigured: source === 'server_env',
    model: GEMINI_MODEL,
    timestamp: new Date().toISOString(),
  });
});

// ==================== GOOGLE GEMINI AI ASSISTANT ROUTES ====================
app.get('/api/ai/status', (req, res) => {
  const headerKey = typeof req.headers['x-gemini-api-key'] === 'string' ? req.headers['x-gemini-api-key'] : undefined;
  const { apiKey, source } = resolveApiKey(headerKey);
  res.json({
    configured: Boolean(apiKey),
    source,
    model: GEMINI_MODEL,
    mode: 'fullstack',
  });
});

app.post('/api/ai/chat', async (req, res) => {
  try {
    const headerKey = typeof req.headers['x-gemini-api-key'] === 'string' ? req.headers['x-gemini-api-key'] : undefined;
    const { apiKey } = resolveApiKey(headerKey);
    if (!apiKey) {
      res.status(400).json({
        error:
          'Chưa cấu hình GEMINI_API_KEY. Khi chạy trên Google AI Studio / Cloud Run khóa sẽ được cấp tự động, hoặc bạn có thể nhập tạm API Key ở ô cài đặt phía trên.',
      });
      return;
    }
    const question = String(req.body?.question ?? '').trim();
    if (!question) {
      res.status(400).json({ error: 'Vui lòng nhập câu hỏi.' });
      return;
    }
    const result = await askGenealogyAssistant({
      apiKey,
      question,
      settings: getPublicSettings(),
      members: getAllMembers(),
      previousInteractionId: req.body?.previous_interaction_id
        ? String(req.body.previous_interaction_id)
        : undefined,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Lỗi gọi Gemini AI. Vui lòng kiểm tra API Key.',
    });
  }
});

app.post('/api/ai/digitize', async (req, res) => {
  try {
    const headerKey = typeof req.headers['x-gemini-api-key'] === 'string' ? req.headers['x-gemini-api-key'] : undefined;
    const { apiKey } = resolveApiKey(headerKey);
    if (!apiKey) {
      res.status(400).json({ error: 'Chưa cấu hình GEMINI_API_KEY.' });
      return;
    }
    const rawText = typeof req.body?.raw_text === 'string' ? req.body.raw_text : '';
    const imageBase64 = typeof req.body?.image_base64 === 'string' ? req.body.image_base64 : '';
    const imageMimeType = typeof req.body?.image_mime_type === 'string' ? req.body.image_mime_type : 'image/jpeg';

    if (!rawText.trim() && !imageBase64) {
      res.status(400).json({ error: 'Vui lòng tải ảnh chụp gia phả giấy hoặc dán nội dung văn bản.' });
      return;
    }

    const result = await digitizeGenealogySource({
      apiKey,
      rawText,
      imageBase64: imageBase64 || undefined,
      imageMimeType,
      settings: getPublicSettings(),
      existingMembers: getAllMembers(),
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Không thể số hóa tài liệu gia phả.',
    });
  }
});

app.post('/api/ai/compose', async (req, res) => {
  try {
    const headerKey = typeof req.headers['x-gemini-api-key'] === 'string' ? req.headers['x-gemini-api-key'] : undefined;
    const { apiKey } = resolveApiKey(headerKey);
    if (!apiKey) {
      res.status(400).json({ error: 'Chưa cấu hình GEMINI_API_KEY.' });
      return;
    }
    const memberId = String(req.body?.member_id ?? '').trim();
    const mode = req.body?.mode === 'biography' ? 'biography' : 'vankhan';
    const extraNotes = String(req.body?.extra_notes ?? '').trim();
    const all = getAllMembers();
    const member = all.find((m) => m.id === memberId);
    if (!member) {
      res.status(404).json({ error: 'Không tìm thấy thành viên được chọn.' });
      return;
    }
    const result = await composeAncestralText({
      apiKey,
      mode,
      member,
      allMembers: all,
      settings: getPublicSettings(),
      extraNotes,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Không thể biên soạn nội dung bằng Gemini AI.',
    });
  }
});

app.post('/api/ai/suggest-names', async (req, res) => {
  try {
    const headerKey = typeof req.headers['x-gemini-api-key'] === 'string' ? req.headers['x-gemini-api-key'] : undefined;
    const { apiKey } = resolveApiKey(headerKey);
    if (!apiKey) {
      res.status(400).json({ error: 'Chưa cấu hình GEMINI_API_KEY.' });
      return;
    }
    const surname = String(req.body?.surname ?? 'Nguyễn').trim() || 'Nguyễn';
    const gender = req.body?.gender === 'female' ? 'female' : 'male';
    const styleWish = String(req.body?.style_wish ?? '').trim();
    const parentId = req.body?.parent_id ? String(req.body.parent_id).trim() : null;
    const result = await suggestSafeNames({
      apiKey,
      surname,
      gender,
      styleWish,
      parentId,
      members: getAllMembers(),
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Không thể gợi ý tên bằng Gemini AI.',
    });
  }
});

// ==================== REALTIME SSE ====================
app.get('/api/events', (req, res) => {
  const clientId = realtimeHub.addClient(res);
  req.on('close', () => {
    realtimeHub.removeClient(clientId);
  });
});

// ==================== BOOTSTRAP ====================
app.get('/api/bootstrap', (req: AuthedRequest, res) => {
  const members = getAllMembers();
  const payload: BootstrapPayload = {
    settings: getPublicSettings(),
    members,
    photos: getAllPhotosMap(),
    stats: computeClanStats(members),
    memorials: buildLunarMemorials(members),
    pendingProposalsCount: getPendingProposalsCount(),
    role: req.userRole ?? 'guest',
    onlineCount: realtimeHub.getOnlineCount(),
  };
  res.json(payload);
});

// ==================== AUTH ====================
app.get('/api/auth/me', (req: AuthedRequest, res) => {
  res.json({ role: req.userRole ?? 'guest' });
});

app.post('/api/auth/login', (req, res) => {
  const password = String(req.body?.password ?? '').trim();
  if (!password) {
    res.status(400).json({ error: 'Vui lòng nhập mật khẩu.' });
    return;
  }
  const settings = getSettingsRow();
  if (verifyPassword(password, settings.admin_password_hash)) {
    const token = createSessionToken('admin');
    res.json({ role: 'admin', token, message: 'Đăng nhập thành công với quyền Quản trị viên (Admin).' });
    return;
  }
  if (verifyPassword(password, settings.member_password_hash)) {
    const token = createSessionToken('member');
    res.json({ role: 'member', token, message: 'Đăng nhập thành công với quyền Thành viên dòng họ.' });
    return;
  }
  res.status(401).json({ error: 'Mật khẩu không chính xác. Vui lòng thử lại.' });
});

app.post('/api/auth/logout', (_req, res) => {
  res.json({ role: 'guest' });
});

// ==================== MEMBERS CRUD ====================
app.get('/api/members', (_req, res) => {
  res.json(getAllMembers());
});

app.post('/api/members', requireRole(['admin']), (req: AuthedRequest, res) => {
  try {
    const all = getAllMembers();
    const generation = Math.max(1, Number(req.body?.generation ?? 1) || 1);
    const id = String(req.body?.id || '').trim() || generateNextMemberId(all, generation);
    if (!req.body?.full_name || !String(req.body.full_name).trim()) {
      res.status(400).json({ error: 'Họ và tên là trường bắt buộc.' });
      return;
    }
    const existing = db.prepare('SELECT id FROM members WHERE id = ?').get(id);
    if (existing) {
      res.status(409).json({ error: `Mã thành viên ${id} đã tồn tại.` });
      return;
    }
    const data = sanitizeMemberPayload({
      ...req.body,
      id,
      verified: req.body?.verified ?? 1,
      verified_by: 'Quản trị viên',
      verified_at: new Date().toISOString(),
    });
    const created = insertMember(data);
    realtimeHub.broadcast({
      type: 'members_updated',
      timestamp: new Date().toISOString(),
      message: `Admin vừa thêm thành viên ${created.full_name}`,
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể tạo thành viên.' });
  }
});

app.put('/api/members/:id', requireRole(['admin']), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT * FROM members WHERE id = ?').get(id) as unknown as Member | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy thành viên.' });
    return;
  }
  const merged = sanitizeMemberPayload(req.body ?? {}, existing);
  if (!merged.full_name) {
    res.status(400).json({ error: 'Họ và tên không được để trống.' });
    return;
  }
  if (wouldCreateCycle(id, merged.father_id) || wouldCreateCycle(id, merged.mother_id)) {
    res.status(400).json({ error: 'Quan hệ Bố/Mẹ không hợp lệ (tạo vòng lặp phả hệ).' });
    return;
  }
  const updated = updateMemberInDb(id, merged);
  realtimeHub.broadcast({
    type: 'members_updated',
    timestamp: new Date().toISOString(),
    message: `Đã cập nhật hồ sơ ${updated.full_name}`,
  });
  res.json(updated);
});

app.delete('/api/members/:id', requireRole(['admin']), (req, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT * FROM members WHERE id = ?').get(id) as unknown as Member | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy thành viên.' });
    return;
  }
  db.prepare('DELETE FROM members WHERE id = ?').run(id);
  realtimeHub.broadcast({
    type: 'members_updated',
    timestamp: new Date().toISOString(),
    message: `Đã xóa thành viên ${existing.full_name}`,
  });
  res.json({ deleted: id });
});

app.post('/api/members/:id/verify', requireRole(['member', 'admin']), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT * FROM members WHERE id = ?').get(id) as unknown as Member | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy thành viên.' });
    return;
  }
  const verifier =
    String(req.body?.verified_by || '').trim() ||
    (req.userRole === 'admin' ? 'Quản trị viên (Admin)' : 'Thành viên dòng họ');
  const now = new Date().toISOString();
  db.prepare('UPDATE members SET verified = 1, verified_by = ?, verified_at = ?, updated_at = ? WHERE id = ?').run(
    verifier,
    now,
    now,
    id
  );
  const updated = db.prepare('SELECT * FROM members WHERE id = ?').get(id) as unknown as Member;
  realtimeHub.broadcast({
    type: 'members_updated',
    timestamp: now,
    message: `Đã xác nhận chính xác thông tin của ${updated.full_name}`,
  });
  res.json(updated);
});

// Branch Linking (Nối nhánh / Đổi cha mẹ / Liên kết vợ chồng + tự động cập nhật đời con cháu)
app.post('/api/members/:id/link', requireRole(['admin']), (req, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT * FROM members WHERE id = ?').get(id) as unknown as Member | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy thành viên.' });
    return;
  }
  const fatherId = req.body?.father_id ? String(req.body.father_id).trim() : null;
  const motherId = req.body?.mother_id ? String(req.body.mother_id).trim() : null;
  const spouseId = req.body?.spouse_id ? String(req.body.spouse_id).trim() : null;

  if (wouldCreateCycle(id, fatherId) || wouldCreateCycle(id, motherId)) {
    res.status(400).json({ error: 'Không thể nối nhánh vì sẽ tạo vòng lặp tổ tiên - hậu duệ.' });
    return;
  }

  let newGen = existing.generation;
  if (fatherId) {
    const f = db.prepare('SELECT generation FROM members WHERE id = ?').get(fatherId) as
      | { generation: number }
      | undefined;
    if (f) newGen = f.generation + 1;
  } else if (motherId) {
    const m = db.prepare('SELECT generation FROM members WHERE id = ?').get(motherId) as
      | { generation: number }
      | undefined;
    if (m) newGen = m.generation + 1;
  } else if (spouseId) {
    const s = db.prepare('SELECT generation FROM members WHERE id = ?').get(spouseId) as
      | { generation: number }
      | undefined;
    if (s) newGen = s.generation;
  }

  const genDelta = newGen - existing.generation;
  const now = new Date().toISOString();

  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare(
      'UPDATE members SET father_id = ?, mother_id = ?, spouse_id = ?, generation = ?, updated_at = ? WHERE id = ?'
    ).run(fatherId, motherId, spouseId, newGen, now, id);

    // Cascade generation shift to descendants & spouses if subtree moved up/down
    if (genDelta !== 0) {
      const all = getAllMembers();
      const visited = new Set<string>([id]);
      const queue = [id];
      while (queue.length > 0) {
        const currId = queue.shift()!;
        for (const cand of all) {
          if (visited.has(cand.id)) continue;
          if (cand.father_id === currId || cand.mother_id === currId || cand.spouse_id === currId) {
            visited.add(cand.id);
            db.prepare('UPDATE members SET generation = ?, updated_at = ? WHERE id = ?').run(
              Math.max(1, cand.generation + genDelta),
              now,
              cand.id
            );
            queue.push(cand.id);
          }
        }
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Lỗi khi nối nhánh.' });
    return;
  }

  realtimeHub.broadcast({
    type: 'members_updated',
    timestamp: now,
    message: `Admin vừa nối nhánh thành công cho ${existing.full_name}`,
  });
  res.json({ ok: true, id, newGeneration: newGen });
});

// ==================== PHOTOS (AVATAR & GALLERY) ====================
app.post(
  '/api/members/:id/photos',
  requireRole(['member', 'admin']),
  upload.single('photo'),
  (req: AuthedRequest, res) => {
    const id = String(req.params.id);
    const existing = db.prepare('SELECT id, full_name FROM members WHERE id = ?').get(id) as
      | { id: string; full_name: string }
      | undefined;
    if (!existing) {
      if (req.file) fs.unlink(req.file.path, () => {});
      res.status(404).json({ error: 'Không tìm thấy thành viên.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Chưa chọn tệp hình ảnh.' });
      return;
    }

    const isAvatar = String(req.body?.is_avatar) === '1' || String(req.body?.is_avatar) === 'true' ? 1 : 0;
    const caption = String(req.body?.caption ?? '').trim();
    const uploadedBy = req.userRole === 'admin' ? 'Quản trị viên' : 'Thành viên dòng họ';
    const url = `/uploads/${req.file.filename}`;
    const now = new Date().toISOString();

    db.exec('BEGIN TRANSACTION');
    try {
      if (isAvatar) {
        db.prepare('UPDATE member_photos SET is_avatar = 0 WHERE member_id = ?').run(id);
        db.prepare('UPDATE members SET avatar_url = ?, updated_at = ? WHERE id = ?').run(url, now, id);
      }
      const info = db
        .prepare(
          'INSERT INTO member_photos (member_id, url, caption, is_avatar, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(id, url, caption, isAvatar, uploadedBy, now);
      db.exec('COMMIT');

      const created = db.prepare('SELECT * FROM member_photos WHERE id = ?').get(info.lastInsertRowid);
      realtimeHub.broadcast({
        type: 'photo_updated',
        timestamp: now,
        message: `Đã tải ảnh mới cho ${existing.full_name}`,
      });
      res.status(201).json(created);
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(500).json({ error: err instanceof Error ? err.message : 'Lỗi lưu ảnh.' });
    }
  }
);

app.delete('/api/photos/:photoId', requireRole(['admin']), (req, res) => {
  const photoId = Number(req.params.photoId);
  const photo = db.prepare('SELECT * FROM member_photos WHERE id = ?').get(photoId) as unknown as
    | MemberPhoto
    | undefined;
  if (!photo) {
    res.status(404).json({ error: 'Không tìm thấy ảnh.' });
    return;
  }
  db.prepare('DELETE FROM member_photos WHERE id = ?').run(photoId);
  if (photo.is_avatar) {
    db.prepare("UPDATE members SET avatar_url = '' WHERE id = ?").run(photo.member_id);
  }
  const diskPath = path.join(UPLOADS_DIR, path.basename(photo.url));
  fs.unlink(diskPath, () => {});
  realtimeHub.broadcast({
    type: 'photo_updated',
    timestamp: new Date().toISOString(),
  });
  res.json({ deleted: photoId });
});

// ==================== PROPOSALS & FIFO QUEUE ====================
app.get('/api/proposals', requireRole(['member', 'admin']), (_req, res) => {
  // Strictly ordered FIFO: pending first ordered by id ASC (oldest first), then reviewed history newest first
  const pending = db
    .prepare("SELECT * FROM proposals WHERE status = 'pending' ORDER BY id ASC")
    .all() as unknown as Proposal[];
  const history = db
    .prepare("SELECT * FROM proposals WHERE status != 'pending' ORDER BY reviewed_at DESC, id DESC LIMIT 50")
    .all() as unknown as Proposal[];
  res.json({ pending, history });
});

app.post('/api/proposals', requireRole(['member', 'admin']), (req: AuthedRequest, res) => {
  const actionType = String(req.body?.action_type ?? 'update_member') as ProposalAction;
  const allowedActions: ProposalAction[] = ['update_member', 'add_child', 'add_spouse', 'delete_member'];
  if (!allowedActions.includes(actionType)) {
    res.status(400).json({ error: 'Loại đề xuất không hợp lệ.' });
    return;
  }

  const proposerName = String(req.body?.proposer_name ?? '').trim();
  const proposerContact = String(req.body?.proposer_contact ?? '').trim();
  const proposerRelation = String(req.body?.proposer_relation ?? '').trim();
  const reason = String(req.body?.reason ?? '').trim();
  const targetMemberId = req.body?.target_member_id ? String(req.body.target_member_id).trim() : null;
  const payloadObj = req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {};

  if (!proposerName || !proposerContact || !proposerRelation) {
    res.status(400).json({
      error: 'Vui lòng điền đủ Họ tên người gửi, Liên hệ/SĐT và Mối quan hệ với dòng họ.',
    });
    return;
  }

  const now = new Date().toISOString();
  const info = db
    .prepare(`
      INSERT INTO proposals (
        action_type, target_member_id, proposer_name, proposer_contact,
        proposer_relation, reason, payload_json, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    `)
    .run(
      actionType,
      targetMemberId,
      proposerName,
      proposerContact,
      proposerRelation,
      reason,
      JSON.stringify(payloadObj),
      now
    );

  const created = db.prepare('SELECT * FROM proposals WHERE id = ?').get(info.lastInsertRowid);
  realtimeHub.broadcast({
    type: 'proposals_updated',
    timestamp: now,
    message: `${proposerName} vừa gửi một đề xuất mới vào hàng chờ duyệt FIFO`,
  });
  res.status(201).json(created);
});

app.post('/api/proposals/:id/approve', requireRole(['admin']), (req, res) => {
  const proposalId = Number(req.params.id);
  const proposal = db.prepare('SELECT * FROM proposals WHERE id = ?').get(proposalId) as unknown as
    | Proposal
    | undefined;
  if (!proposal) {
    res.status(404).json({ error: 'Không tìm thấy đề xuất.' });
    return;
  }
  if (proposal.status !== 'pending') {
    res.status(400).json({ error: 'Đề xuất này đã được xử lý trước đó.' });
    return;
  }

  const reviewNote = String(req.body?.review_note ?? 'Đã đối chiếu và phê duyệt').trim();
  const now = new Date().toISOString();
  const payload = JSON.parse(proposal.payload_json || '{}') as Record<string, unknown>;

  db.exec('BEGIN TRANSACTION');
  try {
    if (proposal.action_type === 'update_member') {
      if (!proposal.target_member_id) throw new Error('Thiếu mã đối tượng cần cập nhật.');
      const existing = db
        .prepare('SELECT * FROM members WHERE id = ?')
        .get(proposal.target_member_id) as unknown as Member | undefined;
      if (!existing) throw new Error('Thành viên mục tiêu không còn tồn tại.');

      const merged = sanitizeMemberPayload(
        { ...payload, verified: 1, verified_by: `Admin (từ đề xuất #${proposal.id})`, verified_at: now },
        existing
      );
      updateMemberInDb(existing.id, merged);
    } else if (proposal.action_type === 'add_child' || proposal.action_type === 'add_spouse') {
      const all = getAllMembers();
      const target = proposal.target_member_id
        ? all.find((m) => m.id === proposal.target_member_id)
        : undefined;

      let gen = Number(payload.generation ?? 0);
      if (!gen && target) {
        gen = proposal.action_type === 'add_child' ? target.generation + 1 : target.generation;
      }
      if (!gen) gen = 1;

      const requestedId = String(payload.id ?? '').trim();
      const id =
        requestedId && !all.some((m) => m.id === requestedId)
          ? requestedId
          : generateNextMemberId(all, gen);

      const defaults: Partial<Member> = {
        id,
        generation: gen,
        branch_name: target?.branch_name ?? 'Chi 1 (Trưởng)',
        verified: 1,
        verified_by: `Admin (duyệt đề xuất #${proposal.id})`,
        verified_at: now,
      };

      if (proposal.action_type === 'add_child' && target) {
        if (target.gender === 'male') {
          defaults.father_id = target.id;
          const spouse = all.find((m) => m.spouse_id === target.id || m.id === target.spouse_id);
          if (spouse) defaults.mother_id = spouse.id;
        } else {
          defaults.mother_id = target.id;
          const spouse = all.find((m) => m.spouse_id === target.id || m.id === target.spouse_id);
          if (spouse) defaults.father_id = spouse.id;
        }
      } else if (proposal.action_type === 'add_spouse' && target) {
        defaults.spouse_id = target.id;
        defaults.gender = target.gender === 'male' ? 'female' : 'male';
        defaults.member_type = target.gender === 'male' ? 'vo_dau' : 'chong_re';
      }

      const memberData = sanitizeMemberPayload({ ...payload, id }, defaults);
      if (!memberData.full_name) throw new Error('Họ và tên thành viên mới không được để trống.');
      insertMember(memberData);
    } else if (proposal.action_type === 'delete_member') {
      if (proposal.target_member_id) {
        db.prepare('DELETE FROM members WHERE id = ?').run(proposal.target_member_id);
      }
    }

    db.prepare(
      "UPDATE proposals SET status = 'approved', reviewed_by = 'Quản trị viên (Admin)', review_note = ?, reviewed_at = ? WHERE id = ?"
    ).run(reviewNote, now, proposalId);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể duyệt đề xuất.' });
    return;
  }

  realtimeHub.broadcast({
    type: 'members_updated',
    timestamp: now,
    message: `Admin đã phê duyệt đề xuất #${proposalId}`,
  });
  realtimeHub.broadcast({
    type: 'proposals_updated',
    timestamp: now,
  });
  res.json({ ok: true, id: proposalId, status: 'approved' });
});

app.post('/api/proposals/:id/reject', requireRole(['admin']), (req, res) => {
  const proposalId = Number(req.params.id);
  const proposal = db.prepare('SELECT * FROM proposals WHERE id = ?').get(proposalId) as unknown as
    | Proposal
    | undefined;
  if (!proposal) {
    res.status(404).json({ error: 'Không tìm thấy đề xuất.' });
    return;
  }
  const reviewNote = String(req.body?.review_note ?? 'Chưa đủ căn cứ xác minh').trim();
  const now = new Date().toISOString();
  db.prepare(
    "UPDATE proposals SET status = 'rejected', reviewed_by = 'Quản trị viên (Admin)', review_note = ?, reviewed_at = ? WHERE id = ?"
  ).run(reviewNote, now, proposalId);

  realtimeHub.broadcast({
    type: 'proposals_updated',
    timestamp: now,
    message: `Admin đã từ chối đề xuất #${proposalId}`,
  });
  res.json({ ok: true, id: proposalId, status: 'rejected' });
});

// ==================== EXPORT / IMPORT JSON & CSV ====================
app.get('/api/export/json', requireRole(['admin']), (_req, res) => {
  const payload = {
    exported_at: new Date().toISOString(),
    version: '1.0',
    settings: getPublicSettings(),
    members: getAllMembers(),
  };
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="gia-pha-backup.json"');
  res.send(JSON.stringify(payload, null, 2));
});

app.get('/api/export/csv', requireRole(['admin']), (_req, res) => {
  const csv = membersToCsv(getAllMembers());
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="gia-pha-danh-sach.csv"');
  res.send(csv);
});

app.post('/api/import/json', requireRole(['admin']), (req, res) => {
  try {
    const mode = req.body?.mode === 'merge' ? 'merge' : 'replace';
    const rawMembers = Array.isArray(req.body?.members) ? req.body.members : Array.isArray(req.body) ? req.body : null;
    if (!rawMembers || rawMembers.length === 0) {
      res.status(400).json({ error: 'Dữ liệu JSON không hợp lệ hoặc không có thành viên nào.' });
      return;
    }

    const now = new Date().toISOString();
    db.exec('PRAGMA foreign_keys = OFF; BEGIN TRANSACTION;');
    try {
      if (mode === 'replace') {
        db.exec('DELETE FROM members;');
      }
      let imported = 0;
      for (const raw of rawMembers) {
        if (!raw || typeof raw !== 'object' || !raw.full_name) continue;
        const clean = sanitizeMemberPayload(raw as Record<string, unknown>);
        if (!clean.id) clean.id = `IMP_${imported + 1}`;
        const exists = db.prepare('SELECT id FROM members WHERE id = ?').get(clean.id);
        if (exists) {
          updateMemberInDb(clean.id, clean);
        } else {
          insertMember(clean);
        }
        imported++;
      }

      if (req.body?.settings && typeof req.body.settings === 'object') {
        const s = req.body.settings;
        db.prepare(
          'UPDATE clan_settings SET clan_name = COALESCE(?, clan_name), clan_subtitle = COALESCE(?, clan_subtitle), scroll_motto = COALESCE(?, scroll_motto), hometown = COALESCE(?, hometown), ancestral_hall = COALESCE(?, ancestral_hall), updated_at = ? WHERE id = 1'
        ).run(
          s.clan_name ?? null,
          s.clan_subtitle ?? null,
          s.scroll_motto ?? null,
          s.hometown ?? null,
          s.ancestral_hall ?? null,
          now
        );
      }
      db.exec('COMMIT; PRAGMA foreign_keys = ON;');
      realtimeHub.broadcast({
        type: 'members_updated',
        timestamp: now,
        message: `Admin vừa nhập ${imported} thành viên từ tệp JSON`,
      });
      res.json({ ok: true, imported });
    } catch (err) {
      db.exec('ROLLBACK; PRAGMA foreign_keys = ON;');
      throw err;
    }
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi khi nhập dữ liệu JSON.' });
  }
});

app.post('/api/import/csv', requireRole(['admin']), (req, res) => {
  try {
    const csvText = String(req.body?.csv ?? '');
    const mode = req.body?.mode === 'merge' ? 'merge' : 'replace';
    const records = parseCsvToRecords(csvText);
    if (records.length === 0) {
      res.status(400).json({ error: 'Tệp CSV rỗng hoặc sai định dạng cột.' });
      return;
    }

    const now = new Date().toISOString();
    db.exec('PRAGMA foreign_keys = OFF; BEGIN TRANSACTION;');
    try {
      if (mode === 'replace') {
        db.exec('DELETE FROM members;');
      }
      let imported = 0;
      for (const r of records) {
        if (!r.full_name) continue;
        const clean = sanitizeMemberPayload(r);
        if (!clean.id) clean.id = `CSV_${imported + 1}`;
        const exists = db.prepare('SELECT id FROM members WHERE id = ?').get(clean.id);
        if (exists) updateMemberInDb(clean.id, clean);
        else insertMember(clean);
        imported++;
      }
      db.exec('COMMIT; PRAGMA foreign_keys = ON;');
      realtimeHub.broadcast({
        type: 'members_updated',
        timestamp: now,
        message: `Admin vừa nhập ${imported} thành viên từ tệp CSV`,
      });
      res.json({ ok: true, imported });
    } catch (err) {
      db.exec('ROLLBACK; PRAGMA foreign_keys = ON;');
      throw err;
    }
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi khi nhập CSV.' });
  }
});

// ==================== CLAN SETTINGS & DEMO RESET ====================
app.put('/api/settings', requireRole(['admin']), (req, res) => {
  const current = getSettingsRow();
  const clanName = String(req.body?.clan_name ?? current.clan_name).trim() || current.clan_name;
  const clanSubtitle = String(req.body?.clan_subtitle ?? current.clan_subtitle).trim();
  const scrollMotto = String(req.body?.scroll_motto ?? current.scroll_motto).trim();
  const hometown = String(req.body?.hometown ?? current.hometown).trim();
  const ancestralHall = String(req.body?.ancestral_hall ?? current.ancestral_hall).trim();

  const newMemberPwd = String(req.body?.new_member_password ?? '').trim();
  const newAdminPwd = String(req.body?.new_admin_password ?? '').trim();
  const memberHash = newMemberPwd.length >= 4 ? hashPassword(newMemberPwd) : current.member_password_hash;
  const adminHash = newAdminPwd.length >= 4 ? hashPassword(newAdminPwd) : current.admin_password_hash;
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE clan_settings
    SET clan_name = ?, clan_subtitle = ?, scroll_motto = ?, hometown = ?, ancestral_hall = ?,
        member_password_hash = ?, admin_password_hash = ?, updated_at = ?
    WHERE id = 1
  `).run(clanName, clanSubtitle, scrollMotto, hometown, ancestralHall, memberHash, adminHash, now);

  realtimeHub.broadcast({
    type: 'settings_updated',
    timestamp: now,
    message: 'Admin đã cập nhật thông tin dòng họ',
  });
  res.json(getPublicSettings());
});

app.post('/api/settings/reset-demo', requireRole(['admin']), (_req, res) => {
  seedDemoData(true);
  const now = new Date().toISOString();
  realtimeHub.broadcast({
    type: 'members_updated',
    timestamp: now,
    message: 'Đã khôi phục dữ liệu mẫu Gia Phả Dòng Tộc',
  });
  realtimeHub.broadcast({ type: 'proposals_updated', timestamp: now });
  res.json({ ok: true });
});

// ==================== FRONTEND SERVING (UNIFIED SINGLE-PORT FOR AI STUDIO & CLOUD RUN) ====================
const DIST_DIR = path.resolve(process.cwd(), 'dist');
const DIST_INDEX = path.join(DIST_DIR, 'index.html');
const FORCE_VITE = process.argv.includes('--vite') || process.env.USE_VITE_MIDDLEWARE === '1';

async function startServer() {
  if (!FORCE_VITE && fs.existsSync(DIST_INDEX)) {
    app.use(express.static(DIST_DIR));
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
      res.sendFile(DIST_INDEX);
    });
    console.log('[GiaPha Server] Serving production static build from dist/');
  } else {
    // Automatically mount Vite SPA middleware on the exact same port when running in
    // dev mode or in Google AI Studio Build preview (where dist/ has not been prebuilt)
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    console.log('[GiaPha Server] Mounted Vite SPA middleware on same port (AI Studio / Dev mode)');
  }

  // Global error handler (including Multer upload errors)
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    res.status(400).json({ error: err.message || 'Lỗi xử lý yêu cầu.' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[GiaPha Server] Running on http://localhost:${PORT} (SQLite: ${path.basename(UPLOADS_DIR)}/giapha.sqlite)`
    );
  });
}

startServer().catch((err) => {
  console.error('[GiaPha Server] Failed to start:', err);
  process.exit(1);
});
