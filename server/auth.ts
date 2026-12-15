import crypto from 'node:crypto';
import type { UserRole } from '../shared/types';

const TOKEN_SECRET = process.env.GIAPHA_SECRET || 'gia-pha-dong-toc-local-secret-v1-2026';
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export const DEFAULT_MEMBER_PASSWORD = process.env.MEMBER_PASSWORD || 'thanhvien123';
export const DEFAULT_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(password, salt, 32);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

interface SessionPayload {
  role: UserRole;
  exp: number;
}

export function createSessionToken(role: UserRole): string {
  const payload: SessionPayload = {
    role,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): UserRole {
  if (!token) return 'guest';
  const parts = token.split('.');
  if (parts.length !== 2) return 'guest';
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return 'guest';
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (payload.exp < Date.now()) return 'guest';
    if (payload.role === 'admin' || payload.role === 'member') return payload.role;
    return 'guest';
  } catch {
    return 'guest';
  }
}
