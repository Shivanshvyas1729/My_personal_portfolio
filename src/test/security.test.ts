// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import crypto from "crypto";
import {
  verifyAdminPassword,
  signAuthToken,
  verifyAuthToken,
  verifyAdminRequest,
} from "../../api/_lib/security";

describe("Server Security & Hashing", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.NODE_ENV = "production";
    process.env.AUTH_SECRET = "test-hmac-secret-key";
    process.env.ADMIN_PASSWORD = "MyTestPassword123!";
    delete process.env.ADMIN_PASSWORD_HASH;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("verifies plaintext ADMIN_PASSWORD via SHA-256 timingSafeEqual", () => {
    expect(verifyAdminPassword("MyTestPassword123!")).toBe(true);
    expect(verifyAdminPassword("WrongPassword")).toBe(false);
    expect(verifyAdminPassword("")).toBe(false);
  });

  it("verifies sha256:<hex> ADMIN_PASSWORD_HASH", () => {
    const digest = crypto.createHash("sha256").update("HashedSecret!").digest("hex");
    process.env.ADMIN_PASSWORD_HASH = `sha256:${digest}`;
    expect(verifyAdminPassword("HashedSecret!")).toBe(true);
    expect(verifyAdminPassword("Wrong")).toBe(false);
  });

  it("verifies scrypt:<salt>:<hex> ADMIN_PASSWORD_HASH", () => {
    const salt = "randomsalt123";
    const derived = crypto.scryptSync("ScryptSecret!", salt, 64).toString("hex");
    process.env.ADMIN_PASSWORD_HASH = `scrypt:${salt}:${derived}`;
    expect(verifyAdminPassword("ScryptSecret!")).toBe(true);
    expect(verifyAdminPassword("Wrong")).toBe(false);
  });

  it("signs and verifies HMAC-SHA256 session tokens and rejects tampering or expiry", () => {
    const token = signAuthToken("admin", 60_000);
    expect(verifyAuthToken(token)).toEqual({ valid: true, role: "admin" });

    // Tamper signature
    const [payload, sig] = token.split(".");
    const tamperedSig = (sig[0] === "a" ? "b" : "a") + sig.slice(1);
    expect(verifyAuthToken(`${payload}.${tamperedSig}`)).toEqual({ valid: false });

    // Expired token
    const expired = signAuthToken("admin", -1000);
    expect(verifyAuthToken(expired)).toEqual({ valid: false });
  });

  it("authenticates requests via Bearer HMAC token", () => {
    const token = signAuthToken("admin", 60_000);
    expect(verifyAdminRequest({ authorization: `Bearer ${token}` }, {})).toEqual({
      ok: true,
      role: "admin",
    });
    expect(verifyAdminRequest({ authorization: "Bearer invalid.token" }, {})).toEqual({
      ok: false,
    });
  });
});
