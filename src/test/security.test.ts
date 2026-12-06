// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import crypto from "crypto";
import {
  verifyAdminPassword,
  signAuthToken,
  verifyAuthToken,
  verifyAdminRequest,
} from "../../api/_lib/security";
import { resolveLlmProvider } from "../../api/_lib/config";
import { buildUpdatedEnvContent, hashPasswordScrypt } from "../../scripts/setup-env.mjs";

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

  it("treats AI_BASE_URL as optional and ignores stale legacy OPENAI_BASE_URL when AI_API_KEY is set", () => {
    process.env.AI_API_KEY = "gsk_test_groq_key";
    process.env.AI_MODEL = "llama-3.3-70b-versatile";
    delete process.env.AI_BASE_URL;
    process.env.OPENAI_API_KEY = "sk-legacy";
    process.env.OPENAI_BASE_URL = "https://aicredits.in/v1";
    process.env.OPENAI_MODEL = "gpt-4.1-nano";

    const resolved = resolveLlmProvider();
    expect(resolved.provider).toBe("groq");
    expect(resolved.baseUrl).toBe("https://api.groq.com/openai/v1");
    expect(resolved.model).toBe("llama-3.3-70b-versatile");
    expect(resolved.apiKey).toBe("gsk_test_groq_key");
  });

  it("updates .env entries cleanly without clobbering unrelated keys and hashes admin password", () => {
    const initial = "# Header\nEMAILJS_SERVICE_ID=svc_123\nAI_BASE_URL=https://old.example/v1\nADMIN_PASSWORD=old\n";
    const hash = hashPasswordScrypt("BuyerPass99!");
    process.env.ADMIN_PASSWORD_HASH = hash;
    expect(verifyAdminPassword("BuyerPass99!")).toBe(true);

    const updated = buildUpdatedEnvContent(
      initial,
      { AI_API_KEY: "gsk_newkey", AI_MODEL: "llama-3.1-8b-instant", ADMIN_PASSWORD_HASH: hash },
      ["AI_BASE_URL", "ADMIN_PASSWORD"]
    );
    expect(updated).toContain("EMAILJS_SERVICE_ID=svc_123");
    expect(updated).toContain("AI_API_KEY=gsk_newkey");
    expect(updated).not.toContain("AI_BASE_URL=");
    expect(updated).not.toContain("ADMIN_PASSWORD=");
  });
});
