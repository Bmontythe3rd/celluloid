import crypto from 'node:crypto';
import net from 'node:net';
import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';

export const SESSION_COOKIE_NAME = 'celluloid_session';
export const SESSION_TTL_DAYS = 30;
export const SESSION_TTL_SECONDS = SESSION_TTL_DAYS * 24 * 60 * 60;

const SCRYPT_KEYLEN = 64;
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };

export function hashPassword(password) {
  const pwd = String(password ?? '');
  if (pwd.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }
  if (pwd.length > 128) {
    throw new Error('Password must be 128 characters or fewer.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pwd, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  const pwd = String(password ?? '');
  const parts = String(storedHash ?? '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(pwd, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function generateOpaqueToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value ?? '')).digest('hex');
}

export function generateRecoveryCodes(count = 8) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const plaintext = [];
  const hashes = [];
  for (let i = 0; i < count; i++) {
    let raw = '';
    const bytes = crypto.randomBytes(8);
    for (let j = 0; j < 8; j++) {
      raw += alphabet[bytes[j] % alphabet.length];
    }
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4)}`;
    plaintext.push(formatted);
    hashes.push(sha256Hex(normalizeRecoveryCode(formatted)));
  }
  return { plaintext, hashes };
}

export function normalizeRecoveryCode(raw) {
  return String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function verifyAndConsumeRecoveryCode(rawInput, storedHashes) {
  const normalized = normalizeRecoveryCode(rawInput);
  if (normalized.length < 6 || !Array.isArray(storedHashes) || storedHashes.length === 0) {
    return { matched: false, remainingHashes: storedHashes || [] };
  }
  const candidateBuf = Buffer.from(sha256Hex(normalized), 'hex');
  let matchIndex = -1;
  for (let i = 0; i < storedHashes.length; i++) {
    try {
      const targetBuf = Buffer.from(String(storedHashes[i]), 'hex');
      if (targetBuf.length === candidateBuf.length && crypto.timingSafeEqual(candidateBuf, targetBuf)) {
        matchIndex = i;
      }
    } catch {
      // ignore malformed hash entry
    }
  }
  if (matchIndex === -1) {
    return { matched: false, remainingHashes: storedHashes };
  }
  const remainingHashes = storedHashes.filter((_, idx) => idx !== matchIndex);
  return { matched: true, remainingHashes };
}

export async function createTotpEnrollment(username) {
  const secret = new OTPAuth.Secret({ size: 20 });
  const totp = new OTPAuth.TOTP({
    issuer: 'Celluloid',
    label: username,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  });
  const otpauthUri = totp.toString();
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
    margin: 2,
    width: 240,
    color: {
      dark: '#000000',
      light: '#FFFFFF',
    },
  });
  return {
    secretBase32: secret.base32,
    otpauthUri,
    qrDataUrl,
  };
}

export function verifyTotpCode(secretBase32, rawCode) {
  const token = String(rawCode ?? '').replace(/[\s-]+/g, '');
  if (!/^[0-9]{6}$/.test(token) || !secretBase32) {
    return false;
  }
  try {
    const totp = new OTPAuth.TOTP({
      issuer: 'Celluloid',
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(secretBase32),
    });
    return totp.validate({ token, window: 1 }) !== null;
  } catch {
    return false;
  }
}

export function resolveWebAuthnContext(req) {
  const envOrigin = (process.env.WEBAUTHN_ORIGIN || '').trim();
  const envRpId = (process.env.WEBAUTHN_RP_ID || '').trim();
  const rpName = (process.env.WEBAUTHN_RP_NAME || 'Celluloid').trim() || 'Celluloid';

  let origin = envOrigin;
  if (!origin) {
    const originHeader = (req.get('origin') || '').trim();
    if (/^https?:\/\/[^/\s]+$/i.test(originHeader)) {
      origin = originHeader;
    } else {
      const forwardedProto = (req.get('x-forwarded-proto') || '').split(',')[0].trim();
      const proto = forwardedProto || req.protocol || 'http';
      const host = (req.get('x-forwarded-host') || req.get('host') || 'localhost:8080')
        .split(',')[0]
        .trim();
      origin = `${proto}://${host}`;
    }
  }

  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    throw new Error('Could not determine a valid origin for Passkey/FIDO2 authentication.');
  }

  const rpID = envRpId || parsed.hostname;
  const isIp = net.isIP(rpID) !== 0;
  if (isIp) {
    throw new Error(
      `Passkeys and FIDO2 hardware keys require a domain name over HTTPS (for example, enable Tailscale Serve with "tailscale serve --bg 8080" and open https://<machine>.<tailnet>.ts.net) or http://localhost — browsers do not allow WebAuthn on bare IP addresses (${rpID}).`
    );
  }

  if (parsed.protocol !== 'https:' && rpID !== 'localhost') {
    throw new Error(
      'Passkeys and FIDO2 hardware keys require HTTPS (such as Tailscale Serve https://<machine>.<tailnet>.ts.net) or http://localhost.'
    );
  }

  return {
    rpName,
    rpID,
    origin: parsed.origin,
  };
}

export function isRequestSecure(req) {
  const forwardedProto = (req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  return Boolean(req.secure || forwardedProto === 'https');
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function extractSessionToken(req) {
  const authHeader = req.get('authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookies(req.get('cookie'));
  return cookies[SESSION_COOKIE_NAME] || '';
}

export function setSessionCookie(res, req, rawToken) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isRequestSecure(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res, req) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isRequestSecure(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 20 } = {}) {
  const hits = new Map();

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const ip =
      (req.get('x-forwarded-for') || '').split(',')[0].trim() ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';
    const key = `${req.path}:${ip}`;
    const existing = hits.get(key) || [];
    const recent = existing.filter((ts) => now - ts < windowMs);
    if (recent.length >= max) {
      hits.set(key, recent);
      return res.status(429).json({
        error: 'Too many authentication attempts. Please wait a few minutes and try again.',
      });
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 2000) {
      for (const [k, arr] of hits.entries()) {
        const filtered = arr.filter((ts) => now - ts < windowMs);
        if (filtered.length === 0) hits.delete(k);
        else hits.set(k, filtered);
      }
    }
    return next();
  };
}
