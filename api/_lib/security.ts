import crypto from "crypto";
import { getAdminPassword, getAdminPasswordHash, getAuthSecret, getGithubToken } from "./config.js";

function sha256Buffer(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

const AUTH_SECRET_PLACEHOLDERS = new Set([
  "your_random_64_char_hex_secret",
  "changeme",
  "replace_me",
]);

function isValidExplicitSecret(value: string | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed || AUTH_SECRET_PLACEHOLDERS.has(trimmed.toLowerCase())) return false;
  if (trimmed.includes("<") && trimmed.includes(">")) return false;
  return true;
}

function isPlaceholderHash(value: string): boolean {
  const trimmed = value.trim();
  return !trimmed || (trimmed.includes("<") && trimmed.includes(">"));
}

function getHmacSecret(): Buffer {
  const rawExplicit = getAuthSecret();
  const explicit = isValidExplicitSecret(rawExplicit) ? rawExplicit : undefined;
  const seed =
    explicit ||
    `${getAdminPassword() || ""}:${getGithubToken() || ""}:${getAdminPasswordHash() || ""}:shivansh-cms-hmac-v1`;
  return sha256Buffer(seed);
}

/**
 * Verifies a plaintext password against `ADMIN_PASSWORD_HASH` (scrypt/sha256)
 * or `ADMIN_PASSWORD` using constant-time `crypto.timingSafeEqual`.
 */
export function verifyAdminPassword(candidate: string | undefined): boolean {
  if (!candidate || typeof candidate !== "string") return false;

  const storedHash = getAdminPasswordHash();
  if (storedHash && !isPlaceholderHash(storedHash)) {
    if (storedHash.startsWith("scrypt:")) {
      const parts = storedHash.split(":");
      if (parts.length !== 3) return false;
      const [, salt, hexDigest] = parts;
      try {
        const expected = Buffer.from(hexDigest, "hex");
        const derived = crypto.scryptSync(candidate, salt, expected.length);
        return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
      } catch {
        return false;
      }
    }

    if (storedHash.startsWith("sha256:")) {
      const hexDigest = storedHash.slice("sha256:".length);
      try {
        const expected = Buffer.from(hexDigest, "hex");
        const actual = sha256Buffer(candidate);
        return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
      } catch {
        return false;
      }
    }
  }

  const adminPassword = getAdminPassword();
  if (!adminPassword) return false;

  const expectedHash = sha256Buffer(adminPassword);
  const candidateHash = sha256Buffer(candidate);
  return crypto.timingSafeEqual(expectedHash, candidateHash);
}

/**
 * Generates an HMAC-SHA256 signed session token (`base64url(payload).hex(hmac)`).
 */
export function signAuthToken(role: string, ttlMs = 86_400_000): string {
  const payload = {
    role,
    exp: Date.now() + ttlMs,
    nonce: crypto.randomBytes(8).toString("hex"),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getHmacSecret()).update(payloadB64).digest("hex");
  return `${payloadB64}.${sig}`;
}

/**
 * Verifies an HMAC-SHA256 signed session token in constant time and checks expiration.
 */
export function verifyAuthToken(token: string | undefined): { valid: boolean; role?: string } {
  if (!token || typeof token !== "string") return { valid: false };
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return { valid: false };

  const payloadB64 = token.slice(0, dotIdx);
  const providedSigHex = token.slice(dotIdx + 1);
  if (!payloadB64 || !providedSigHex) return { valid: false };

  try {
    const expectedSigHex = crypto
      .createHmac("sha256", getHmacSecret())
      .update(payloadB64)
      .digest("hex");

    const providedBuf = Buffer.from(providedSigHex, "hex");
    const expectedBuf = Buffer.from(expectedSigHex, "hex");
    if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      return { valid: false };
    }

    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (!parsed || typeof parsed.exp !== "number" || parsed.exp <= Date.now()) {
      return { valid: false };
    }
    if (typeof parsed.role !== "string" || !parsed.role) {
      return { valid: false };
    }

    return { valid: true, role: parsed.role };
  } catch {
    return { valid: false };
  }
}

/**
 * Authenticates an API request via Bearer/body HMAC token or hashed password check.
 */
export function verifyAdminRequest(
  headers: Record<string, any> | undefined,
  body: Record<string, any> | undefined
): { ok: boolean; role?: string } {
  const authHeader = headers?.authorization || headers?.Authorization;
  const bearer =
    typeof authHeader === "string" && authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : undefined;

  const token = bearer || (typeof body?.token === "string" ? body.token : undefined);
  if (token) {
    const tokenRes = verifyAuthToken(token);
    if (tokenRes.valid) {
      return { ok: true, role: tokenRes.role };
    }
  }

  const password = typeof body?.password === "string" ? body.password : undefined;
  if (password && verifyAdminPassword(password)) {
    return { ok: true, role: typeof body?.role === "string" ? body.role : "admin" };
  }

  return { ok: false };
}
