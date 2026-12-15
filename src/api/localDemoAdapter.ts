import { GoogleGenAI } from '@google/genai';
import { buildLunarMemorials, getTodayLunarSummary } from '@shared/lunar';
import { createInitialDemoDataset } from '@shared/seedData';
import { computeClanStats, generateNextMemberId, membersToCsv, parseCsvToRecords } from '@shared/stats';
import { checkTabooName } from '@shared/taboo';
import type {
  AiDigitizedMember,
  AiNameSuggestion,
  AiStatus,
  BootstrapPayload,
  ClanSettings,
  Member,
  MemberPhoto,
  Proposal,
  ProposalAction,
  RealtimeEvent,
  UserRole,
} from '@shared/types';

/**
 * Zero-Backend Browser Demo Adapter
 * Automatically activates when the app is deployed as a static web demo (e.g., AI Studio frontend preview,
 * GitHub Pages, Vercel/Netlify static) where Express + SQLite is not running.
 * - Persists state in localStorage
 * - Syncs open browser tabs in real time via BroadcastChannel
 * - Calls Gemini 4 Hydrogen directly via @google/genai when a user supplies an AI Studio API key
 */

const STORAGE_KEY = 'giapha_static_demo_db_v1';
const ROLE_KEY = 'giapha_static_demo_role_v1';
const CHANNEL_NAME = 'giapha_demo_sync_v1';
const GEMINI_MODEL = 'gemini-4-hydrogen';

interface LocalDbState {
  settings: ClanSettings;
  members: Member[];
  photos: Record<string, MemberPhoto[]>;
  proposals: Proposal[];
  nextProposalId: number;
  nextPhotoId: number;
  memberPassword: string;
  adminPassword: string;
}

const listeners = new Set<(event: RealtimeEvent) => void>();
let bc: BroadcastChannel | null = null;

if (typeof BroadcastChannel !== 'undefined') {
  try {
    bc = new BroadcastChannel(CHANNEL_NAME);
    bc.onmessage = (evt) => {
      if (evt.data && typeof evt.data === 'object') {
        listeners.forEach((fn) => fn(evt.data as RealtimeEvent));
      }
    };
  } catch {
    bc = null;
  }
}

function broadcast(type: RealtimeEvent['type'], message?: string) {
  const evt: RealtimeEvent = {
    type,
    timestamp: new Date().toISOString(),
    onlineCount: 1,
    message,
  };
  bc?.postMessage(evt);
  listeners.forEach((fn) => fn(evt));
}

function initFreshState(): LocalDbState {
  const seed = createInitialDemoDataset();
  return {
    settings: seed.settings,
    members: seed.members,
    photos: {},
    proposals: seed.proposals,
    nextProposalId: seed.proposals.length + 1,
    nextPhotoId: 1,
    memberPassword: 'thanhvien123',
    adminPassword: 'admin123',
  };
}

function loadState(): LocalDbState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalDbState;
      if (parsed && Array.isArray(parsed.members) && parsed.settings) {
        return parsed;
      }
    }
  } catch {
    // fall through
  }
  const fresh = initFreshState();
  saveState(fresh);
  return fresh;
}

function saveState(state: LocalDbState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

function getLocalRole(): UserRole {
  try {
    const r = localStorage.getItem(ROLE_KEY);
    if (r === 'admin' || r === 'member') return r;
  } catch {
    // ignore
  }
  return 'guest';
}

function setLocalRole(role: UserRole) {
  try {
    localStorage.setItem(ROLE_KEY, role);
  } catch {
    // ignore
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
    reader.readAsDataURL(file);
  });
}

function buildCompactContext(settings: ClanSettings, members: Member[]): string {
  const stats = computeClanStats(members);
  const memorials = buildLunarMemorials(members);
  const today = getTodayLunarSummary();
  return [
    `Dòng họ: ${settings.clan_name} (${settings.hometown})`,
    `Hôm nay: ${today.solarLabel} DL | ${today.lunarLabel}`,
    `Tổng: ${stats.total} thành viên, ${stats.generations} đời, Liệt sỹ: ${stats.martyrs_count}.`,
    `Ngày giỗ sắp tới: ${memorials
      .slice()
      .sort((a, b) => a.days_until - b.days_until)
      .slice(0, 6)
      .map((m) => `${m.full_name} (${m.lunar_date} ÂL, còn ${m.days_until} ngày)`)
      .join('; ')}`,
    `Danh sách:\n${members
      .map(
        (m) =>
          `[${m.id}] ${m.full_name} (Đ${m.generation}, ${m.branch_name}, ${m.status}${m.is_martyr ? ', LIỆT SỸ' : ''}, sinh ${m.birth_date || '?'}, giỗ ${m.lunar_death_date || '-'})`
      )
      .join('\n')}`,
  ].join('\n');
}

export const localDemoAdapter = {
  subscribe(onEvent: (e: RealtimeEvent) => void, onStatus?: (connected: boolean) => void) {
    listeners.add(onEvent);
    onStatus?.(true);
    return () => {
      listeners.delete(onEvent);
    };
  },

  async bootstrap(): Promise<BootstrapPayload> {
    const st = loadState();
    return {
      settings: st.settings,
      members: st.members,
      photos: st.photos,
      stats: computeClanStats(st.members),
      memorials: buildLunarMemorials(st.members),
      pendingProposalsCount: st.proposals.filter((p) => p.status === 'pending').length,
      role: getLocalRole(),
      onlineCount: 1,
    };
  },

  async login(password: string) {
    const st = loadState();
    if (password === st.adminPassword) {
      setLocalRole('admin');
      return { role: 'admin' as UserRole, token: 'local-admin', message: 'Đăng nhập thành công (Admin — Chế độ Demo Web).' };
    }
    if (password === st.memberPassword) {
      setLocalRole('member');
      return { role: 'member' as UserRole, token: 'local-member', message: 'Đăng nhập thành công (Thành viên — Chế độ Demo Web).' };
    }
    throw new Error('Mật khẩu không chính xác. (Demo mặc định: thanhvien123 / admin123)');
  },

  async logout() {
    setLocalRole('guest');
    return { role: 'guest' as UserRole };
  },

  async createMember(data: Partial<Member>): Promise<Member> {
    const st = loadState();
    const now = new Date().toISOString();
    const gen = Math.max(1, Number(data.generation ?? 1) || 1);
    const id = data.id?.trim() || generateNextMemberId(st.members, gen);
    const created: Member = {
      id,
      full_name: (data.full_name || '').trim().toUpperCase(),
      taboo_name: data.taboo_name || '',
      gender: data.gender === 'female' ? 'female' : 'male',
      member_type: data.member_type || 'xuat_dinh',
      generation: gen,
      branch_name: data.branch_name || 'Chi 1 (Trưởng)',
      child_order: data.child_order || 1,
      is_eldest: data.is_eldest ? 1 : 0,
      is_martyr: data.is_martyr ? 1 : 0,
      status: data.status === 'deceased' ? 'deceased' : 'alive',
      birth_date: data.birth_date || '',
      death_date: data.death_date || '',
      lunar_death_date: data.lunar_death_date || '',
      father_id: data.father_id ?? null,
      mother_id: data.mother_id ?? null,
      spouse_id: data.spouse_id ?? null,
      avatar_url: data.avatar_url || '',
      occupation: data.occupation || '',
      workplace: data.workplace || '',
      academic_degree: data.academic_degree || '',
      academic_title: data.academic_title || '',
      awards: data.awards || '',
      address: data.address || '',
      phone: data.phone || '',
      husband_family_info: data.husband_family_info || '',
      biography: data.biography || '',
      notes: data.notes || '',
      verified: 1,
      verified_by: 'Quản trị viên',
      verified_at: now,
      created_at: now,
      updated_at: now,
    };
    st.members.push(created);
    saveState(st);
    broadcast('members_updated', `Đã thêm ${created.full_name}`);
    return created;
  },

  async updateMember(id: string, data: Partial<Member>): Promise<Member> {
    const st = loadState();
    const idx = st.members.findIndex((m) => m.id === id);
    if (idx === -1) throw new Error('Không tìm thấy thành viên.');
    st.members[idx] = { ...st.members[idx], ...data, id, updated_at: new Date().toISOString() };
    saveState(st);
    broadcast('members_updated', `Đã cập nhật ${st.members[idx].full_name}`);
    return st.members[idx];
  },

  async deleteMember(id: string) {
    const st = loadState();
    st.members = st.members.filter((m) => m.id !== id);
    saveState(st);
    broadcast('members_updated', 'Đã xóa thành viên');
    return { deleted: id };
  },

  async verifyMember(id: string): Promise<Member> {
    const st = loadState();
    const m = st.members.find((x) => x.id === id);
    if (!m) throw new Error('Không tìm thấy thành viên.');
    m.verified = 1;
    m.verified_by = getLocalRole() === 'admin' ? 'Quản trị viên' : 'Thành viên dòng họ';
    m.verified_at = new Date().toISOString();
    saveState(st);
    broadcast('members_updated', `Đã xác nhận ${m.full_name}`);
    return m;
  },

  async linkMember(
    id: string,
    links: { father_id: string | null; mother_id: string | null; spouse_id: string | null }
  ) {
    const st = loadState();
    const m = st.members.find((x) => x.id === id);
    if (!m) throw new Error('Không tìm thấy thành viên.');
    m.father_id = links.father_id;
    m.mother_id = links.mother_id;
    m.spouse_id = links.spouse_id;
    const parent = st.members.find((x) => x.id === (links.father_id || links.mother_id));
    if (parent) m.generation = parent.generation + 1;
    saveState(st);
    broadcast('members_updated', `Đã nối nhánh cho ${m.full_name}`);
    return { ok: true, id, newGeneration: m.generation };
  },

  async uploadPhoto(memberId: string, file: File, options: { is_avatar?: boolean; caption?: string } = {}) {
    const st = loadState();
    const url = await fileToDataUrl(file);
    const photo: MemberPhoto = {
      id: st.nextPhotoId++,
      member_id: memberId,
      url,
      caption: options.caption || '',
      is_avatar: options.is_avatar ? 1 : 0,
      uploaded_by: getLocalRole() === 'admin' ? 'Quản trị viên' : 'Thành viên',
      created_at: new Date().toISOString(),
    };
    const arr = st.photos[memberId] ?? [];
    if (options.is_avatar) {
      arr.forEach((p) => (p.is_avatar = 0));
      const m = st.members.find((x) => x.id === memberId);
      if (m) m.avatar_url = url;
    }
    st.photos[memberId] = [photo, ...arr];
    saveState(st);
    broadcast('photo_updated', 'Đã tải ảnh tư liệu');
    return photo;
  },

  async deletePhoto(photoId: number) {
    const st = loadState();
    for (const [mid, arr] of Object.entries(st.photos)) {
      st.photos[mid] = arr.filter((p) => p.id !== photoId);
    }
    saveState(st);
    broadcast('photo_updated');
    return { deleted: photoId };
  },

  async listProposals() {
    const st = loadState();
    return {
      pending: st.proposals.filter((p) => p.status === 'pending').sort((a, b) => a.id - b.id),
      history: st.proposals.filter((p) => p.status !== 'pending').sort((a, b) => b.id - a.id),
    };
  },

  async submitProposal(body: {
    action_type: ProposalAction;
    target_member_id: string | null;
    proposer_name: string;
    proposer_contact: string;
    proposer_relation: string;
    reason?: string;
    payload: Partial<Member>;
  }): Promise<Proposal> {
    const st = loadState();
    const created: Proposal = {
      id: st.nextProposalId++,
      action_type: body.action_type,
      target_member_id: body.target_member_id,
      proposer_name: body.proposer_name,
      proposer_contact: body.proposer_contact,
      proposer_relation: body.proposer_relation,
      reason: body.reason || '',
      payload_json: JSON.stringify(body.payload),
      status: 'pending',
      reviewed_by: null,
      review_note: null,
      created_at: new Date().toISOString(),
      reviewed_at: null,
    };
    st.proposals.push(created);
    saveState(st);
    broadcast('proposals_updated', `${created.proposer_name} vừa gửi đề xuất mới`);
    return created;
  },

  async approveProposal(id: number, reviewNote?: string) {
    const st = loadState();
    const p = st.proposals.find((x) => x.id === id);
    if (!p) throw new Error('Không tìm thấy đề xuất.');
    const payload = JSON.parse(p.payload_json || '{}') as Partial<Member>;
    if (p.action_type === 'update_member' && p.target_member_id) {
      await this.updateMember(p.target_member_id, { ...payload, verified: 1 });
    } else if (p.action_type === 'add_child' || p.action_type === 'add_spouse') {
      const target = st.members.find((m) => m.id === p.target_member_id);
      const gen = p.action_type === 'add_child' ? (target?.generation ?? 1) + 1 : target?.generation ?? 1;
      await this.createMember({
        ...payload,
        generation: payload.generation || gen,
        father_id:
          payload.father_id ?? (p.action_type === 'add_child' && target?.gender === 'male' ? target.id : null),
        spouse_id: payload.spouse_id ?? (p.action_type === 'add_spouse' ? target?.id ?? null : null),
      });
    }
    const fresh = loadState();
    const prop = fresh.proposals.find((x) => x.id === id);
    if (prop) {
      prop.status = 'approved';
      prop.reviewed_by = 'Quản trị viên';
      prop.review_note = reviewNote || 'Đã phê duyệt';
      prop.reviewed_at = new Date().toISOString();
    }
    saveState(fresh);
    broadcast('proposals_updated');
    return { ok: true };
  },

  async rejectProposal(id: number, reviewNote?: string) {
    const st = loadState();
    const p = st.proposals.find((x) => x.id === id);
    if (!p) throw new Error('Không tìm thấy đề xuất.');
    p.status = 'rejected';
    p.reviewed_by = 'Quản trị viên';
    p.review_note = reviewNote || 'Từ chối';
    p.reviewed_at = new Date().toISOString();
    saveState(st);
    broadcast('proposals_updated');
    return { ok: true };
  },

  async updateSettings(
    settings: Partial<ClanSettings> & { new_member_password?: string; new_admin_password?: string }
  ) {
    const st = loadState();
    st.settings = {
      ...st.settings,
      clan_name: settings.clan_name ?? st.settings.clan_name,
      clan_subtitle: settings.clan_subtitle ?? st.settings.clan_subtitle,
      scroll_motto: settings.scroll_motto ?? st.settings.scroll_motto,
      hometown: settings.hometown ?? st.settings.hometown,
      ancestral_hall: settings.ancestral_hall ?? st.settings.ancestral_hall,
      updated_at: new Date().toISOString(),
    };
    if (settings.new_member_password) st.memberPassword = settings.new_member_password;
    if (settings.new_admin_password) st.adminPassword = settings.new_admin_password;
    saveState(st);
    broadcast('settings_updated', 'Đã cập nhật cài đặt dòng họ');
    return st.settings;
  },

  async resetDemo() {
    const fresh = initFreshState();
    saveState(fresh);
    broadcast('members_updated', 'Đã khôi phục dữ liệu mẫu');
    return { ok: true };
  },

  async downloadExport(format: 'json' | 'csv') {
    const st = loadState();
    const content =
      format === 'json'
        ? JSON.stringify({ exported_at: new Date().toISOString(), settings: st.settings, members: st.members }, null, 2)
        : membersToCsv(st.members);
    const blob = new Blob([content], {
      type: format === 'json' ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = format === 'json' ? 'gia-pha-backup.json' : 'gia-pha-danh-sach.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  async importJson(data: unknown, mode: 'replace' | 'merge') {
    const rawMembers = Array.isArray(data)
      ? data
      : Array.isArray((data as { members?: unknown[] })?.members)
      ? (data as { members: unknown[] }).members
      : [];
    const st = loadState();
    if (mode === 'replace') st.members = [];
    for (const r of rawMembers) {
      if (!r || typeof r !== 'object' || !(r as Member).full_name) continue;
      const m = r as Partial<Member>;
      const existingIdx = st.members.findIndex((x) => x.id === m.id);
      if (existingIdx >= 0) {
        st.members[existingIdx] = { ...st.members[existingIdx], ...m };
      } else {
        await this.createMember(m);
      }
    }
    saveState(loadState());
    broadcast('members_updated');
    return { ok: true, imported: rawMembers.length };
  },

  async importCsv(csv: string, mode: 'replace' | 'merge') {
    const recs = parseCsvToRecords(csv);
    return this.importJson(recs, mode);
  },

  // Direct client-side Gemini API calls when running in static demo mode (user enters AI Studio key)
  aiStatus(clientKey: string | null): AiStatus {
    return {
      configured: Boolean(clientKey?.trim()),
      source: clientKey?.trim() ? 'client_key' : 'none',
      model: GEMINI_MODEL,
      mode: 'static_demo',
    };
  },

  async aiChat(apiKey: string, question: string, previousInteractionId?: string) {
    const st = loadState();
    const ai = new GoogleGenAI({ apiKey });
    const ctx = buildCompactContext(st.settings, st.members);
    const res = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'Bạn là Trợ lý AI Gia Phả Dòng Tộc. Chỉ trả lời dựa trên dữ liệu gia phả cung cấp, văn phong trang trọng bằng tiếng Việt.',
      input: previousInteractionId ? question : `Dữ liệu gia phả:\n${ctx}\n\nCâu hỏi: ${question}`,
      previous_interaction_id: previousInteractionId || undefined,
    });
    return { answer: res.output_text || '', interactionId: res.id };
  },

  async aiDigitize(apiKey: string, body: { raw_text?: string; image_base64?: string; image_mime_type?: string }) {
    const ai = new GoogleGenAI({ apiKey });
    const parts: Array<{ type: 'text'; text: string } | { type: 'image'; data: string; mime_type: string }> = [
      {
        type: 'text',
        text: `Trích xuất danh sách thành viên gia phả từ nội dung sau thành JSON chuẩn (full_name IN HOA, gender, member_type, generation, status, birth_date, death_date, lunar_death_date, father_name, spouse_name, biography).\n${body.raw_text || ''}`,
      },
    ];
    if (body.image_base64 && body.image_mime_type) {
      parts.push({
        type: 'image',
        data: body.image_base64.replace(/^data:[^;]+;base64,/, ''),
        mime_type: body.image_mime_type,
      });
    }
    const res = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: parts as never,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            members: { type: 'array', items: { type: 'object' } },
          },
          required: ['summary', 'members'],
        },
      },
    });
    const parsed = JSON.parse(res.output_text || '{}') as { summary?: string; members?: AiDigitizedMember[] };
    return { summary: parsed.summary || 'Đã trích xuất.', members: parsed.members || [] };
  },

  async aiCompose(apiKey: string, memberId: string, mode: 'vankhan' | 'biography', extraNotes?: string) {
    const st = loadState();
    const m = st.members.find((x) => x.id === memberId);
    if (!m) throw new Error('Không tìm thấy thành viên.');
    const ai = new GoogleGenAI({ apiKey });
    const prompt =
      mode === 'vankhan'
        ? `Soạn bài văn khấn ngày giỗ cổ truyền Việt Nam trang trọng cho ${m.full_name} (Tên húy: ${m.taboo_name || 'chưa rõ'}, Đời ${m.generation}, ngày giỗ ${m.lunar_death_date || 'chưa rõ'} ÂL) tại ${st.settings.ancestral_hall}, ${st.settings.hometown}. ${extraNotes || ''}`
        : `Biên tập đoạn ký ức & tiểu sử trang trọng (150-200 chữ) cho ${m.full_name} (Đời ${m.generation}, sinh ${m.birth_date || '?'}, nghề nghiệp ${m.occupation || 'chưa rõ'}, tiểu sử: ${m.biography || 'chưa có'}). ${extraNotes || ''}`;
    const res = await ai.interactions.create({ model: GEMINI_MODEL, input: prompt });
    return { content: res.output_text || '' };
  },

  async aiSuggestNames(
    apiKey: string,
    body: { surname: string; gender: 'male' | 'female'; style_wish?: string; parent_id?: string | null }
  ): Promise<{ suggestions: AiNameSuggestion[] }> {
    const st = loadState();
    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: `Gợi ý 6 tên tiếng Việt hay cho bé ${body.gender === 'male' ? 'trai' : 'gái'} họ ${body.surname}. Mong muốn: ${body.style_wish || 'bình an, học giỏi'}. Trả về JSON { suggestions: [{ full_name, meaning, style }] }.`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            suggestions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  full_name: { type: 'string' },
                  meaning: { type: 'string' },
                  style: { type: 'string' },
                },
                required: ['full_name', 'meaning', 'style'],
              },
            },
          },
          required: ['suggestions'],
        },
      },
    });
    const parsed = JSON.parse(res.output_text || '{}') as {
      suggestions?: { full_name: string; meaning: string; style: string }[];
    };
    return {
      suggestions: (parsed.suggestions || []).map((s) => {
        const chk = checkTabooName(st.members, s.full_name, body.parent_id || null);
        return { ...s, taboo_status: chk.overallStatus, taboo_summary: chk.summary };
      }),
    };
  },
};
