// ============================================================
// Admin session auth
// ============================================================
// Deliberately minimal — a single shared password (set via the
// ADMIN_PASSWORD env var) protects the /admin panel, no user accounts or
// database-backed sessions. This matches the actual use case: one curator
// (or a small trusted team) managing the known-entities list, not a
// multi-user product with different permission levels.
//
// Session token format: `${expiryEpochMs}.${hmacSignature}`
// - Signed with HMAC-SHA256 using a key derived from ADMIN_PASSWORD, so
//   the cookie can't be forged without knowing the password.
// - Stored as an httpOnly, secure, sameSite=lax cookie — not readable
//   from client-side JS, and not sent on cross-site requests.
// - No server-side session store needed (works fine across serverless
//   cold starts) since the signature itself is the proof of validity.

import { createHmac, timingSafeEqual } from 'node:crypto';

export const ADMIN_SESSION_COOKIE = 'internshield_admin_session';
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getSigningKey(): string {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) {
    throw new Error(
      'ADMIN_PASSWORD is not set. Set it in your environment variables to enable the admin panel.'
    );
  }
  // Derive a signing key from the password rather than using it directly,
  // so the raw password itself never appears inside the cookie's HMAC input.
  return createHmac('sha256', 'internshield-admin-session-key').update(password).digest('hex');
}

export function isAdminPanelConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD);
}

export function checkAdminPassword(candidate: string): boolean {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return false;
  // Constant-time comparison so response timing can't leak how many
  // leading characters of a guess were correct.
  const a = Buffer.from(candidate);
  const b = Buffer.from(password);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function createSessionToken(): string {
  const expiry = Date.now() + SESSION_DURATION_MS;
  const signature = signPayload(String(expiry));
  return `${expiry}.${signature}`;
}

export function verifySessionToken(token: string | undefined | null): boolean {
  if (!token) return false;
  const [expiryStr, signature] = token.split('.');
  if (!expiryStr || !signature) return false;

  const expiry = Number(expiryStr);
  if (!Number.isFinite(expiry) || Date.now() > expiry) return false;

  const expectedSignature = signPayload(expiryStr);
  const a = Buffer.from(signature);
  const b = Buffer.from(expectedSignature);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function signPayload(payload: string): string {
  return createHmac('sha256', getSigningKey()).update(payload).digest('hex');
}
