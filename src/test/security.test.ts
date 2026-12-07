// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import crypto from "crypto";
import {
  verifyAdminPassword,
  signAuthToken,
  verifyAuthToken,
  verifyAdminRequest,
} from "../../api/_lib/security";
import { resolveLlmProvider, getRuntimeConfig } from "../../api/_lib/config";
import {
  buildUpdatedEnvContent,
  hashPasswordScrypt,
  resolveSetCommand,
  autoHashPlaintextPassword,
  parseEnvFile,
  parseGitRemoteUrl,
  detectGitOriginInfo,
  applyUnchangingDefaults,
} from "../../scripts/setup-env.mjs";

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

  it("ignores placeholder ADMIN_PASSWORD_HASH and placeholder AUTH_SECRET when plaintext ADMIN_PASSWORD is set", () => {
    process.env.ADMIN_PASSWORD_HASH = "scrypt:<16-byte-salt-hex>:<64-byte-derived-hex>";
    process.env.ADMIN_PASSWORD = "mansi";
    process.env.AUTH_SECRET = "your_random_64_char_hex_secret";

    expect(verifyAdminPassword("mansi")).toBe(true);
    expect(verifyAdminPassword("wrong")).toBe(false);

    const token = signAuthToken("admin", 60_000);
    expect(verifyAuthToken(token)).toEqual({ valid: true, role: "admin" });
  });

  it("supports AWS CLI-style `set password` auto-hashing and `hash` migration", () => {
    const map = parseEnvFile("ADMIN_PASSWORD=mansi\n");
    const autoUpdates: Record<string, string> = {};
    const autoRemove: string[] = [];
    expect(autoHashPlaintextPassword(map, autoUpdates, autoRemove)).toBe(true);
    expect(autoUpdates.ADMIN_PASSWORD_HASH).toMatch(/^scrypt:[a-f0-9]+:[a-f0-9]+$/);
    expect(autoRemove).toContain("ADMIN_PASSWORD");

    process.env.ADMIN_PASSWORD_HASH = autoUpdates.ADMIN_PASSWORD_HASH;
    delete process.env.ADMIN_PASSWORD;
    expect(verifyAdminPassword("mansi")).toBe(true);

    const setRes = resolveSetCommand(parseEnvFile(""), "password", "NewPass!42");
    expect(setRes.canonicalKey).toBe("ADMIN_PASSWORD_HASH");
    expect(setRes.updates.ADMIN_PASSWORD_HASH).toMatch(/^scrypt:/);
    expect(setRes.removeKeys).toContain("ADMIN_PASSWORD");
    process.env.ADMIN_PASSWORD_HASH = setRes.updates.ADMIN_PASSWORD_HASH;
    expect(verifyAdminPassword("NewPass!42")).toBe(true);

    const cloudRes = resolveSetCommand(parseEnvFile(""), "cloudinary-preset", "unsigned_demo");
    expect(cloudRes.canonicalKey).toBe("VITE_CLOUDINARY_UPLOAD_PRESET");
    expect(cloudRes.updates.VITE_CLOUDINARY_UPLOAD_PRESET).toBe("unsigned_demo");

    const emailRes = resolveSetCommand(parseEnvFile(""), "emailjs-key", "pk_test_123");
    expect(emailRes.canonicalKey).toBe("EMAIL_API_KEY");
    expect(emailRes.updates.EMAIL_API_KEY).toBe("pk_test_123");
  });

  it("auto-detects forked Vercel repository metadata ahead of fallback config.yaml", () => {
    delete process.env.GITHUB_OWNER;
    delete process.env.GITHUB_REPO;
    delete process.env.VITE_GITHUB_OWNER;
    delete process.env.VITE_GITHUB_REPO;
    process.env.VERCEL = "1";
    process.env.VERCEL_GIT_REPO_OWNER = "buyer-org";
    process.env.VERCEL_GIT_REPO_SLUG = "buyer-portfolio";

    const runtime = getRuntimeConfig();
    expect(runtime.owner).toBe("buyer-org");
    expect(runtime.repo).toBe("buyer-portfolio");
  });

  it("parses cloned git remote URLs and applies local setup defaults without clobbering existing values", () => {
    expect(parseGitRemoteUrl("https://github.com/Alice/my.portfolio.git")).toEqual({
      owner: "Alice",
      repo: "my.portfolio",
    });
    expect(parseGitRemoteUrl("git@github.com:Bob/ai-site.git")).toEqual({
      owner: "Bob",
      repo: "ai-site",
    });

    const detected = detectGitOriginInfo();
    expect(detected.owner).toBeTruthy();
    expect(detected.repo).toBeTruthy();
    expect(detected.branch).toBeTruthy();

    const emptyMap = parseEnvFile("GITHUB_OWNER=YourGitHubUsername\nGITHUB_REPO=YourRepoName\n");
    const updates: Record<string, string> = {};
    applyUnchangingDefaults(emptyMap, updates);
    expect(updates.GITHUB_OWNER).toBe(detected.owner);
    expect(updates.GITHUB_REPO).toBe(detected.repo);
    expect(updates.GITHUB_BRANCH).toBe(detected.branch);
    expect(updates.CMS_MODE).toBe("local");
    expect(updates.ADMIN_USERNAME).toBe("admin");
    expect(updates.AUTH_SECRET).toMatch(/^[a-f0-9]{64}$/);

    const existingMap = parseEnvFile(
      "GITHUB_OWNER=CustomOwner\nGITHUB_REPO=CustomRepo\nGITHUB_BRANCH=dev\nCMS_MODE=github\nADMIN_USERNAME=boss\nAUTH_SECRET=custom_real_secret_key_value_12345\n"
    );
    const keepUpdates: Record<string, string> = {};
    applyUnchangingDefaults(existingMap, keepUpdates);
    expect(keepUpdates).toEqual({});
  });
});
