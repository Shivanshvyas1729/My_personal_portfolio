#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { stdin as input, stdout as output } from "node:process";

const ENV_PATH = path.resolve(process.cwd(), ".env");

function maskSecret(val) {
  if (!val) return "not set";
  if (val.length <= 8) return "********";
  return `${val.slice(0, 4)}...${val.slice(-4)}`;
}

function inferProviderLabel(apiKey, baseUrl) {
  if (baseUrl) {
    if (baseUrl.includes("groq.com")) return "Groq (custom Base URL)";
    if (baseUrl.includes("openrouter.ai")) return "OpenRouter (custom Base URL)";
    if (baseUrl.includes("generativelanguage.googleapis.com")) return "Google Gemini (custom Base URL)";
    if (baseUrl.includes("api.x.ai")) return "xAI Grok (custom Base URL)";
    return `Custom endpoint (${baseUrl})`;
  }
  if (!apiKey) return "Auto-detected from key prefix";
  if (apiKey.startsWith("gsk_")) return "Groq (auto-detected: api.groq.com/openai/v1)";
  if (apiKey.startsWith("sk-or-")) return "OpenRouter (auto-detected: openrouter.ai/api/v1)";
  if (apiKey.startsWith("AIza")) return "Google Gemini (auto-detected: generativelanguage.googleapis.com)";
  if (apiKey.startsWith("xai-")) return "xAI Grok (auto-detected: api.x.ai/v1)";
  return "OpenAI-compatible (auto-detected: api.openai.com/v1)";
}

function defaultModelForKey(apiKey, baseUrl) {
  if (baseUrl?.includes("groq.com") || apiKey?.startsWith("gsk_")) return "llama-3.1-8b-instant";
  if (baseUrl?.includes("openrouter.ai") || apiKey?.startsWith("sk-or-")) return "openai/gpt-4.1-nano";
  if (baseUrl?.includes("generativelanguage.googleapis.com") || apiKey?.startsWith("AIza")) return "gemini-2.5-flash";
  if (baseUrl?.includes("api.x.ai") || apiKey?.startsWith("xai-")) return "grok-3-mini";
  return "gpt-4o-mini";
}

export function hashPasswordScrypt(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function parseEnvFile(content) {
  const map = new Map();
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = rawLine.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = rawLine.slice(0, eqIndex).trim();
    let val = rawLine.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
    }
    map.set(key, val);
  }
  return map;
}

export function formatEnvValue(val) {
  if (/[\s#"'\\$]/.test(val)) {
    return JSON.stringify(val);
  }
  return val;
}

export function buildUpdatedEnvContent(existingContent, updates, keysToRemove = []) {
  const removeSet = new Set(keysToRemove);
  const pending = new Map(Object.entries(updates).filter(([, v]) => v !== undefined));
  const lines = existingContent ? existingContent.split(/\r?\n/) : [];
  const nextLines = [];

  for (const line of lines) {
    const trimmed = line.trim();
    const eqIndex = line.indexOf("=");
    if (trimmed && !trimmed.startsWith("#") && eqIndex > 0) {
      const key = line.slice(0, eqIndex).trim();
      if (removeSet.has(key)) {
        continue;
      }
      if (pending.has(key)) {
        const val = pending.get(key);
        pending.delete(key);
        if (val !== "") {
          nextLines.push(`${key}=${formatEnvValue(val)}`);
        }
        continue;
      }
    }
    nextLines.push(line);
  }

  if (pending.size > 0) {
    if (nextLines.length > 0 && nextLines[nextLines.length - 1].trim() !== "") {
      nextLines.push("");
    }
    for (const [key, val] of pending.entries()) {
      if (val !== "") {
        nextLines.push(`${key}=${formatEnvValue(val)}`);
      }
    }
  }

  return `${nextLines.join("\n").replace(/\n+$/, "")}\n`;
}

function parseCliArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg.startsWith("--")) {
      const [rawKey, inlineVal] = arg.slice(2).split("=", 2);
      const val = inlineVal !== undefined ? inlineVal : argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "";
      opts[rawKey] = val;
    }
  }
  return opts;
}

function printHelp() {
  console.log(`
Portfolio .env Terminal Setup
============================

Interactive mode:
  npm run setup

Non-interactive flags (mix & match as needed):
  --ai-key <key>            Universal AI API key (AI_API_KEY)
  --ai-model <model>        Chat model ID (AI_MODEL, e.g. llama-3.1-8b-instant)
  --ai-base-url <url>       Optional custom Base URL (AI_BASE_URL; leave empty for auto-detect)
  --admin-user <username>   CMS Admin username (ADMIN_USERNAME)
  --admin-password <pass>   Admin password (auto-hashed into ADMIN_PASSWORD_HASH=scrypt:...)
  --cms-mode <github|local> CMS write target (default: github)
  --github-owner <owner>    GitHub repository owner
  --github-repo <repo>      GitHub repository name
  --github-branch <branch>  GitHub branch (default: main)
  --github-token <pat>      GitHub Personal Access Token
  --clear-base-url          Remove AI_BASE_URL so provider is inferred purely from AI_API_KEY
`);
}

async function run() {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  const existingContent = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, "utf8") : "";
  const current = parseEnvFile(existingContent);

  const hasNonInteractiveFlags = Object.keys(args).some((k) =>
    [
      "ai-key",
      "ai-model",
      "ai-base-url",
      "clear-base-url",
      "admin-user",
      "admin-password",
      "cms-mode",
      "github-owner",
      "github-repo",
      "github-branch",
      "github-token",
    ].includes(k)
  );

  const updates = {};
  const removeKeys = [];

  if (hasNonInteractiveFlags) {
    if ("ai-key" in args && args["ai-key"]) updates.AI_API_KEY = args["ai-key"].trim();
    if ("ai-model" in args && args["ai-model"]) updates.AI_MODEL = args["ai-model"].trim();
    if ("clear-base-url" in args) {
      removeKeys.push("AI_BASE_URL");
    } else if ("ai-base-url" in args) {
      const trimmedUrl = args["ai-base-url"].trim();
      if (trimmedUrl) updates.AI_BASE_URL = trimmedUrl;
      else removeKeys.push("AI_BASE_URL");
    }
    if ("admin-user" in args && args["admin-user"]) updates.ADMIN_USERNAME = args["admin-user"].trim();
    if ("admin-password" in args && args["admin-password"]) {
      updates.ADMIN_PASSWORD_HASH = hashPasswordScrypt(args["admin-password"]);
      removeKeys.push("ADMIN_PASSWORD");
    }
    if ("cms-mode" in args && args["cms-mode"]) updates.CMS_MODE = args["cms-mode"].trim();
    if ("github-owner" in args && args["github-owner"]) updates.GITHUB_OWNER = args["github-owner"].trim();
    if ("github-repo" in args && args["github-repo"]) updates.GITHUB_REPO = args["github-repo"].trim();
    if ("github-branch" in args && args["github-branch"]) updates.GITHUB_BRANCH = args["github-branch"].trim();
    if ("github-token" in args && args["github-token"]) updates.GITHUB_TOKEN = args["github-token"].trim();

    if (!current.get("AUTH_SECRET")) {
      updates.AUTH_SECRET = crypto.randomBytes(32).toString("hex");
    }
  } else {
    const rl = readline.createInterface({ input, output });
    try {
      console.log("\n=== Portfolio Environment (.env) Terminal Setup ===");
      console.log("Press Enter on any prompt to keep the existing value or skip optional fields.\n");

      const currentAiKey = current.get("AI_API_KEY") || current.get("GROQ_API_KEY") || current.get("OPENAI_API_KEY") || "";
      const aiKeyPrompt = `1. AI API Key [current: ${maskSecret(currentAiKey)}] (gsk_..., AIza..., sk-or-..., sk-...): `;
      const enteredKey = (await rl.question(aiKeyPrompt)).trim();
      const effectiveKey = enteredKey || currentAiKey;
      if (enteredKey) updates.AI_API_KEY = enteredKey;

      const currentBaseUrl = current.get("AI_BASE_URL") || "";
      const baseUrlPrompt = `2. Custom Base URL (OPTIONAL — press Enter to auto-detect; type "clear" to remove) [${currentBaseUrl || "auto-detect"}]: `;
      const enteredBaseUrl = (await rl.question(baseUrlPrompt)).trim();
      let effectiveBaseUrl = currentBaseUrl;
      if (enteredBaseUrl.toLowerCase() === "clear") {
        removeKeys.push("AI_BASE_URL");
        effectiveBaseUrl = "";
      } else if (enteredBaseUrl) {
        updates.AI_BASE_URL = enteredBaseUrl;
        effectiveBaseUrl = enteredBaseUrl;
      }

      const suggestedModel = current.get("AI_MODEL") || defaultModelForKey(effectiveKey, effectiveBaseUrl);
      const modelPrompt = `3. AI Model [${suggestedModel}]: `;
      const enteredModel = (await rl.question(modelPrompt)).trim();
      if (enteredModel) updates.AI_MODEL = enteredModel;
      else if (!current.get("AI_MODEL") && effectiveKey) updates.AI_MODEL = suggestedModel;

      console.log(`   -> Provider resolved as: ${inferProviderLabel(effectiveKey, effectiveBaseUrl)}\n`);

      const currentUser = current.get("ADMIN_USERNAME") || "admin";
      const enteredAdminUser = (await rl.question(`4. Admin Username [${currentUser}]: `)).trim();
      if (enteredAdminUser) updates.ADMIN_USERNAME = enteredAdminUser;
      else if (!current.get("ADMIN_USERNAME")) updates.ADMIN_USERNAME = currentUser;

      const hasAdminHash = Boolean(current.get("ADMIN_PASSWORD_HASH"));
      const adminPassPrompt = `5. Admin Password (stored as scrypt hash) [${hasAdminHash ? "already set — Enter to keep" : "leave blank to keep existing/default"}]: `;
      const enteredAdminPass = await rl.question(adminPassPrompt);
      if (enteredAdminPass.trim()) {
        updates.ADMIN_PASSWORD_HASH = hashPasswordScrypt(enteredAdminPass.trim());
        removeKeys.push("ADMIN_PASSWORD");
      }

      if (!current.get("AUTH_SECRET")) {
        updates.AUTH_SECRET = crypto.randomBytes(32).toString("hex");
      }

      const configureGithub = (await rl.question("\nConfigure GitHub CMS & Token now? (y/N): ")).trim().toLowerCase();
      if (configureGithub === "y" || configureGithub === "yes") {
        const owner = (await rl.question(`   GITHUB_OWNER [${current.get("GITHUB_OWNER") || ""}]: `)).trim();
        const repo = (await rl.question(`   GITHUB_REPO [${current.get("GITHUB_REPO") || ""}]: `)).trim();
        const branch = (await rl.question(`   GITHUB_BRANCH [${current.get("GITHUB_BRANCH") || "main"}]: `)).trim();
        const token = (await rl.question(`   GITHUB_TOKEN [${maskSecret(current.get("GITHUB_TOKEN"))}]: `)).trim();
        const mode = (await rl.question(`   CMS_MODE (github/local) [${current.get("CMS_MODE") || "github"}]: `)).trim();
        if (owner) updates.GITHUB_OWNER = owner;
        if (repo) updates.GITHUB_REPO = repo;
        if (branch) updates.GITHUB_BRANCH = branch;
        else if (!current.get("GITHUB_BRANCH")) updates.GITHUB_BRANCH = "main";
        if (token) updates.GITHUB_TOKEN = token;
        if (mode) updates.CMS_MODE = mode;
      }
    } finally {
      rl.close();
    }
  }

  const nextContent = buildUpdatedEnvContent(existingContent, updates, removeKeys);
  fs.writeFileSync(ENV_PATH, nextContent, "utf8");

  console.log(`\nSaved ${path.basename(ENV_PATH)} successfully.`);
  if (updates.AI_API_KEY || updates.AI_MODEL || updates.AI_BASE_URL || removeKeys.includes("AI_BASE_URL")) {
    const merged = parseEnvFile(nextContent);
    console.log(`- Provider: ${inferProviderLabel(merged.get("AI_API_KEY"), merged.get("AI_BASE_URL"))}`);
    console.log(`- AI_MODEL: ${merged.get("AI_MODEL") || "(default)"}`);
    console.log(`- AI_BASE_URL: ${merged.get("AI_BASE_URL") || "(optional — auto-detected)"}`);
  }
  if (updates.ADMIN_PASSWORD_HASH) {
    console.log("- ADMIN_PASSWORD_HASH: updated (scrypt hash written)");
  }
}

const isDirectExecution =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirectExecution) {
  run().catch((err) => {
    console.error("Setup failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
