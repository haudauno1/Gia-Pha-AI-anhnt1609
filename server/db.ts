import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_ADMIN_PASSWORD, DEFAULT_MEMBER_PASSWORD, hashPassword } from './auth';

function resolveWritableDataDir(): string {
  const preferred = process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.resolve(process.cwd(), 'data');
  try {
    fs.mkdirSync(path.join(preferred, 'uploads'), { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), 'giapha-data');
    fs.mkdirSync(path.join(fallback, 'uploads'), { recursive: true });
    return fallback;
  }
}

export const DATA_DIR = resolveWritableDataDir();
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const DB_PATH = path.join(DATA_DIR, 'giapha.sqlite');

export const db = new DatabaseSync(DB_PATH);

export function initDatabase(): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS clan_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      clan_name TEXT NOT NULL,
      clan_subtitle TEXT NOT NULL DEFAULT '',
      scroll_motto TEXT NOT NULL DEFAULT '',
      hometown TEXT NOT NULL DEFAULT '',
      ancestral_hall TEXT NOT NULL DEFAULT '',
      member_password_hash TEXT NOT NULL,
      admin_password_hash TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      taboo_name TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL CHECK (gender IN ('male', 'female')),
      member_type TEXT NOT NULL CHECK (member_type IN ('xuat_dinh', 'con_gai', 'vo_dau', 'chong_re')),
      generation INTEGER NOT NULL DEFAULT 1,
      branch_name TEXT NOT NULL DEFAULT 'Chi Trưởng',
      child_order INTEGER NOT NULL DEFAULT 1,
      is_eldest INTEGER NOT NULL DEFAULT 0,
      is_martyr INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'alive' CHECK (status IN ('alive', 'deceased')),
      birth_date TEXT NOT NULL DEFAULT '',
      death_date TEXT NOT NULL DEFAULT '',
      lunar_death_date TEXT NOT NULL DEFAULT '',
      father_id TEXT REFERENCES members(id) ON DELETE SET NULL,
      mother_id TEXT REFERENCES members(id) ON DELETE SET NULL,
      spouse_id TEXT REFERENCES members(id) ON DELETE SET NULL,
      avatar_url TEXT NOT NULL DEFAULT '',
      occupation TEXT NOT NULL DEFAULT '',
      workplace TEXT NOT NULL DEFAULT '',
      academic_degree TEXT NOT NULL DEFAULT '',
      academic_title TEXT NOT NULL DEFAULT '',
      awards TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      husband_family_info TEXT NOT NULL DEFAULT '',
      biography TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      verified INTEGER NOT NULL DEFAULT 1,
      verified_by TEXT NOT NULL DEFAULT '',
      verified_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_members_generation ON members(generation);
    CREATE INDEX IF NOT EXISTS idx_members_father ON members(father_id);
    CREATE INDEX IF NOT EXISTS idx_members_spouse ON members(spouse_id);

    CREATE TABLE IF NOT EXISTS member_photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      caption TEXT NOT NULL DEFAULT '',
      is_avatar INTEGER NOT NULL DEFAULT 0,
      uploaded_by TEXT NOT NULL DEFAULT 'Admin',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_photos_member ON member_photos(member_id);

    CREATE TABLE IF NOT EXISTS proposals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action_type TEXT NOT NULL CHECK (action_type IN ('update_member', 'add_child', 'add_spouse', 'delete_member')),
      target_member_id TEXT,
      proposer_name TEXT NOT NULL,
      proposer_contact TEXT NOT NULL,
      proposer_relation TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      reviewed_by TEXT,
      review_note TEXT,
      created_at TEXT NOT NULL,
      reviewed_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_proposals_status_id ON proposals(status, id);
  `);

  const existingSettings = db.prepare('SELECT id FROM clan_settings WHERE id = 1').get();
  if (!existingSettings) {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO clan_settings (
        id, clan_name, clan_subtitle, scroll_motto, hometown, ancestral_hall,
        member_password_hash, admin_password_hash, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'GIA PHẢ DÒNG TỘC HỌ NGUYỄN',
      'Thủy Tổ Từ Đường • Gìn Giữ Cội Nguồn Muôn Đời',
      'Cây có gốc mới nở cành xanh ngọn • Nước có nguồn mới bể rộng sông sâu',
      'Làng Phú Minh, Huyện Đông Anh, Hà Nội',
      'Từ Đường Họ Nguyễn — Xóm Đông',
      hashPassword(DEFAULT_MEMBER_PASSWORD),
      hashPassword(DEFAULT_ADMIN_PASSWORD),
      now
    );
  }
}
