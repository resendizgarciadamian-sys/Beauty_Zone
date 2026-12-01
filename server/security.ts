import crypto from 'node:crypto';
import type { UserRole } from '../src/types/beautyzone.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : EPHEMERAL_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuffer = Buffer.from(keyHex, 'hex');
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

export function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface SessionPayload {
  userId: string;
  email: string;
  role: UserRole;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12 hours
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  if (!safeCompareStrings(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.userId || !parsed.role || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function generateShortCode(): string {
  // 8-character uppercase alphanumeric activation / recovery code
  return crypto.randomBytes(5).toString('hex').toUpperCase().slice(0, 8);
}

// Login rate limiter (attempt control)
interface AttemptRecord {
  count: number;
  lockedUntil: number;
}

const attemptMap = new Map<string, AttemptRecord>();
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 5 * 60 * 1000;

export function checkRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const rec = attemptMap.get(key);
  if (!rec) return { allowed: true, retryAfterSec: 0 };
  if (rec.lockedUntil > Date.now()) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((rec.lockedUntil - Date.now()) / 1000),
    };
  }
  if (rec.lockedUntil !== 0 && rec.lockedUntil <= Date.now()) {
    attemptMap.delete(key);
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordFailedAttempt(key: string): void {
  const rec = attemptMap.get(key) || { count: 0, lockedUntil: 0 };
  rec.count += 1;
  if (rec.count >= MAX_FAILED_ATTEMPTS) {
    rec.lockedUntil = Date.now() + LOCK_DURATION_MS;
  }
  attemptMap.set(key, rec);
}

export function clearFailedAttempts(key: string): void {
  attemptMap.delete(key);
}

// Section 16 & URL safety validators
export function isValidEmail(val: unknown): val is string {
  return typeof val === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim()) && val.length <= 160;
}

export function isValidDigitString(val: unknown, minLen: number, maxLen: number): val is string {
  if (typeof val !== 'string') return false;
  const cleaned = val.trim();
  return new RegExp(`^\\d{${minLen},${maxLen}}$`).test(cleaned);
}

export function isValidPrice(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0 && val <= 1000000;
}

export function isValidIntRange(val: unknown, min: number, max: number): val is number {
  return typeof val === 'number' && Number.isInteger(val) && val >= min && val <= max;
}

export function isValidCoordinate(val: unknown, min: number, max: number): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max;
}

export function isSafeMediaUrl(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 5_500_000) return false;
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return true;
  }
  if (/^data:video\/(mp4|webm|quicktime);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
