import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execSync } from "node:child_process";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { stdin as input, stdout as output } from "node:process";

const ENV_PATH = path.resolve(process.cwd(), ".env");

export function parseGitRemoteUrl(remoteUrl) {
  const cleaned = String(remoteUrl || "").trim();
  const match = cleaned.match(/github\.com[/:]([^/]+)\/([^/\s]+?)(?:\.git)?$/i);
  if (!match) return null;
  return { owner: match[1], repo: match[2] };
}

export function detectGitOriginInfo() {
  let owner = "Shivanshvyas1729";
  let repo = "My_personal_portfolio";
  let branch = "main";
  try {
    const remoteUrl = execSync("git remote get-url origin", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    const parsed = parseGitRemoteUrl(remoteUrl);
    if (parsed) {
      owner = parsed.owner;
      repo = parsed.repo;
    }
  } catch {
    // fallback to template defaults
  }
  try {
    const currentBranch = execSync("git rev-parse --abbrev-ref HEAD", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (currentBranch && currentBranch !== "HEAD") {
      branch = currentBranch;
    }
  } catch {
    // fallback to main
  }
  return { owner, repo, branch };
}

const KEY_ALIASES = {
  "ai-key": "AI_API_KEY",
  ai_api_key: "AI_API_KEY",
  "ai-model": "AI_MODEL",
  ai_model: "AI_MODEL",
  "ai-base-url": "AI_BASE_URL",
  ai_base_url: "AI_BASE_URL",
  "base-url": "AI_BASE_URL",
  username: "ADMIN_USERNAME",
  "admin-user": "ADMIN_USERNAME",
  "admin-username": "ADMIN_USERNAME",
  admin_username: "ADMIN_USERNAME",
  password: "ADMIN_PASSWORD_HASH",
  pass: "ADMIN_PASSWORD_HASH",
  "admin-password": "ADMIN_PASSWORD_HASH",
  admin_password: "ADMIN_PASSWORD_HASH",
  admin_password_hash: "ADMIN_PASSWORD_HASH",
  "cms-mode": "CMS_MODE",
  cms_mode: "CMS_MODE",
  "github-owner": "GITHUB_OWNER",
  github_owner: "GITHUB_OWNER",
  "github-repo": "GITHUB_REPO",
  github_repo: "GITHUB_REPO",
  "github-branch": "GITHUB_BRANCH",
  github_branch: "GITHUB_BRANCH",
  "github-token": "GITHUB_TOKEN",
  github_token: "GITHUB_TOKEN",
  "emailjs-service": "EMAILJS_SERVICE_ID",
  emailjs_service_id: "EMAILJS_SERVICE_ID",
  "emailjs-template": "EMAILJS_TEMPLATE_ID",
  emailjs_template_id: "EMAILJS_TEMPLATE_ID",
  "emailjs-key": "EMAIL_API_KEY",
  email_api_key: "EMAIL_API_KEY",
  "cloudinary-cloud": "VITE_CLOUDINARY_CLOUD_NAME",
  "cloudinary-name": "VITE_CLOUDINARY_CLOUD_NAME",
  vite_cloudinary_cloud_name: "VITE_CLOUDINARY_CLOUD_NAME",
  "cloudinary-preset": "VITE_CLOUDINARY_UPLOAD_PRESET",
  vite_cloudinary_upload_preset: "VITE_CLOUDINARY_UPLOAD_PRESET",
};

const SECRET_KEYS = new Set([
  "AI_API_KEY",
  "GITHUB_TOKEN",
  "AUTH_SECRET",
  "ADMIN_PASSWORD",
  "ADMIN_PASSWORD_HASH",
  "EMAIL_API_KEY",
]);

function maskSecret(val) {
  if (!val) return "None";
  if (val.startsWith("scrypt:") || val.startsWith("sha256:")) {
    return `${val.slice(0, 14)}... (hashed)`;
  }
  if (val.length <= 8) return "********";
  return `****${val.slice(-4)}`;
}

function isPlaceholder(val) {
  if (!val) return true;
  const t = val.trim();
  if (!t) return true;
  return (
    (t.includes("<") && t.includes(">")) ||
    t === "your_random_64_char_hex_secret" ||
    t === "YourGitHubUsername" ||
    t === "YourRepoName" ||
    t === "gsk_..." ||
    t === "github_pat_..."
  );
}

function inferProviderLabel(apiKey, baseUrl) {
  if (baseUrl) {
    if (baseUrl.includes("groq.com")) return "Groq (custom Base URL)";
    if (baseUrl.includes("openrouter.ai")) return "OpenRouter (custom Base URL)";
    if (baseUrl.includes("generativelanguage.googleapis.com")) return "Google Gemini (custom Base URL)";
    if (baseUrl.includes("api.x.ai")) return "xAI Grok (custom Base URL)";
    return `Custom endpoint (${baseUrl})`;
  }
  if (!apiKey || isPlaceholder(apiKey)) return "Auto-detected from AI_API_KEY";
  if (apiKey.startsWith("gsk_")) return "Groq (api.groq.com/openai/v1)";
  if (apiKey.startsWith("sk-or-")) return "OpenRouter (openrouter.ai/api/v1)";
  if (apiKey.startsWith("AIza")) return "Google Gemini (generativelanguage.googleapis.com)";
  if (apiKey.startsWith("xai-")) return "xAI Grok (api.x.ai/v1)";
  return "OpenAI-compatible (api.openai.com/v1)";
}

function defaultModelForKey(apiKey, baseUrl) {
  if (baseUrl?.includes("groq.com") || apiKey?.startsWith("gsk_")) return "llama-3.1-8b-instant";
  if (baseUrl?.includes("openrouter.ai") || apiKey?.startsWith("sk-or-")) return "openai/gpt-4.1-nano";
  if (baseUrl?.includes("generativelanguage.googleapis.com") || apiKey?.startsWith("AIza")) return "gemini-2.5-flash";
  if (baseUrl?.includes("api.x.ai") || apiKey?.startsWith("xai-")) return "grok-3-mini";
  return "llama-3.1-8b-instant";
}

export function hashPasswordScrypt(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

function isPreHashed(value) {
  return (
    typeof value === "string" &&
    (value.startsWith("scrypt:") || value.startsWith("sha256:")) &&
    !isPlaceholder(value)
  );
}

export function normalizeCanonicalEnvKey(rawKey) {
  const cleaned = rawKey.trim();
  const alias = KEY_ALIASES[cleaned.toLowerCase()];
  return alias || cleaned.toUpperCase();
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

/**
 * Resolves updates and removals for a `set <key> <value>` command, automatically
 * hashing plaintext admin passwords with scrypt and clearing conflicting keys.
 */
export function resolveSetCommand(currentMap, rawKey, rawValue) {
  const canonicalKey = normalizeCanonicalEnvKey(rawKey);
  const trimmedVal = String(rawValue ?? "").trim();
  const updates = {};
  const removeKeys = [];

  if (canonicalKey === "ADMIN_PASSWORD_HASH") {
    if (!trimmedVal) {
      throw new Error("Password value cannot be empty.");
    }
    updates.ADMIN_PASSWORD_HASH = isPreHashed(trimmedVal)
      ? trimmedVal
      : hashPasswordScrypt(trimmedVal);
    removeKeys.push("ADMIN_PASSWORD");
  } else if (canonicalKey === "AI_BASE_URL" && (!trimmedVal || trimmedVal.toLowerCase() === "clear")) {
    removeKeys.push("AI_BASE_URL");
  } else if (!trimmedVal || trimmedVal.toLowerCase() === "clear") {
    removeKeys.push(canonicalKey);
  } else {
    updates[canonicalKey] = trimmedVal;
  }

  const currentSecret = currentMap.get("AUTH_SECRET");
  if (!currentSecret || isPlaceholder(currentSecret)) {
    updates.AUTH_SECRET = crypto.randomBytes(32).toString("hex");
  }

  return { canonicalKey, updates, removeKeys };
}

/**
 * Automatically converts plaintext `ADMIN_PASSWORD` in `.env` into a salted
 * `ADMIN_PASSWORD_HASH` and removes plaintext `ADMIN_PASSWORD`.
 */
export function autoHashPlaintextPassword(currentMap, updates, removeKeys) {
  const plainPass = currentMap.get("ADMIN_PASSWORD");
  if (plainPass && !isPlaceholder(plainPass) && !updates.ADMIN_PASSWORD_HASH) {
    updates.ADMIN_PASSWORD_HASH = hashPasswordScrypt(plainPass);
    removeKeys.push("ADMIN_PASSWORD");
    return true;
  }
  return false;
}

function parseCliArgs(argv) {
  const positionals = [];
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg.startsWith("--")) {
      const [rawKey, inlineVal] = arg.slice(2).split("=", 2);
      const val =
        inlineVal !== undefined
          ? inlineVal
          : argv[i + 1] && !argv[i + 1].startsWith("--")
            ? argv[++i]
            : "";
      opts[rawKey] = val;
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, opts };
}

function printHelp() {
  console.log(`
Portfolio CLI Setup (AWS CLI-style)
===================================

Interactive wizard (full or single section):
  npm run setup                   # Full wizard (AI, Admin + optional GitHub, EmailJS, Cloudinary)
  npm run setup -- configure      # Same as full wizard
  npm run setup -- ai             # Configure AI provider only
  npm run setup -- admin          # Configure admin username/password only
  npm run setup -- github         # Configure GitHub CMS & PAT only
  npm run setup -- email          # Configure EmailJS contact form only
  npm run setup -- cloudinary     # Configure Cloudinary uploads only

Inspect current configuration (like "aws configure list"):
  npm run setup -- list

Set individual values (like "aws configure set <key> <value>"):
  npm run setup -- set password mansi          # Auto-hashes with scrypt -> ADMIN_PASSWORD_HASH
  npm run setup -- set username admin
  npm run setup -- set ai-key gsk_...
  npm run setup -- set ai-model llama-3.1-8b-instant
  npm run setup -- set ai-base-url clear       # Optional; clear to auto-detect
  npm run setup -- set github-owner YourUser
  npm run setup -- set github-repo YourRepo
  npm run setup -- set github-token github_pat_...
  npm run setup -- set emailjs-service service_...
  npm run setup -- set emailjs-template template_...
  npm run setup -- set emailjs-key your_public_key
  npm run setup -- set cloudinary-name your_cloud_name
  npm run setup -- set cloudinary-preset your_unsigned_preset

Auto-hash plaintext ADMIN_PASSWORD already in .env:
  npm run setup -- hash

Get a single value:
  npm run setup -- get <key>

Flags also supported:
  --ai-key, --ai-model, --ai-base-url, --clear-base-url,
  --admin-user, --admin-password, --cms-mode,
  --github-owner, --github-repo, --github-branch, --github-token,
  --emailjs-service, --emailjs-template, --emailjs-key,
  --cloudinary-name, --cloudinary-preset
`);
}

function printConfigList(current) {
  const gitInfo = detectGitOriginInfo();
  const rows = [
    ["AI_API_KEY", maskSecret(current.get("AI_API_KEY"))],
    ["AI_MODEL", current.get("AI_MODEL") || "(provider default)"],
    ["AI_BASE_URL", current.get("AI_BASE_URL") || "(optional — auto-detect)"],
    ["ADMIN_USERNAME", current.get("ADMIN_USERNAME") || "admin"],
    [
      "ADMIN_PASSWORD_HASH",
      current.get("ADMIN_PASSWORD_HASH")
        ? maskSecret(current.get("ADMIN_PASSWORD_HASH"))
        : current.get("ADMIN_PASSWORD")
          ? "(plaintext ADMIN_PASSWORD set — run `npm run setup -- hash` to encrypt)"
          : "None",
    ],
    ["AUTH_SECRET", current.get("AUTH_SECRET") ? maskSecret(current.get("AUTH_SECRET")) : "(auto-derived / optional)"],
    ["GITHUB_OWNER", current.get("GITHUB_OWNER") || `${gitInfo.owner} (auto-detected)`],
    ["GITHUB_REPO", current.get("GITHUB_REPO") || `${gitInfo.repo} (auto-detected)`],
    ["GITHUB_BRANCH", current.get("GITHUB_BRANCH") || gitInfo.branch],
    ["GITHUB_TOKEN", maskSecret(current.get("GITHUB_TOKEN"))],
    ["CMS_MODE", current.get("CMS_MODE") || "local"],
    ["EMAILJS_SERVICE_ID", current.get("EMAILJS_SERVICE_ID") || "(optional)"],
    ["EMAILJS_TEMPLATE_ID", current.get("EMAILJS_TEMPLATE_ID") || "(optional)"],
    ["EMAIL_API_KEY", maskSecret(current.get("EMAIL_API_KEY"))],
    ["VITE_CLOUDINARY_CLOUD_NAME", current.get("VITE_CLOUDINARY_CLOUD_NAME") || "(optional)"],
    ["VITE_CLOUDINARY_UPLOAD_PRESET", current.get("VITE_CLOUDINARY_UPLOAD_PRESET") || "(optional)"],
  ];

  console.log("\n  Key                             Value");
  console.log("  ---                             -----");
  for (const [k, v] of rows) {
    console.log(`  ${k.padEnd(31)} ${v}`);
  }
  console.log("");
}

export function applyUnchangingDefaults(current, updates) {
  const gitInfo = detectGitOriginInfo();
  if (!current.get("GITHUB_OWNER") || isPlaceholder(current.get("GITHUB_OWNER"))) {
    updates.GITHUB_OWNER = gitInfo.owner;
  }
  if (!current.get("GITHUB_REPO") || isPlaceholder(current.get("GITHUB_REPO"))) {
    updates.GITHUB_REPO = gitInfo.repo;
  }
  if (!current.get("GITHUB_BRANCH")) {
    updates.GITHUB_BRANCH = gitInfo.branch;
  }
  if (!current.get("CMS_MODE")) {
    updates.CMS_MODE = "local";
  }
  if (!current.get("ADMIN_USERNAME")) {
    updates.ADMIN_USERNAME = "admin";
  }
  if (!current.get("AUTH_SECRET") || isPlaceholder(current.get("AUTH_SECRET"))) {
    updates.AUTH_SECRET = crypto.randomBytes(32).toString("hex");
  }
  return gitInfo;
}

async function promptAiSection(rl, current, updates, removeKeys) {
  console.log("── 1. AI Assistant (/api/chat) ───────────────────────────────────────────");
  console.log("   Get a key from Groq (console.groq.com -> gsk_...), Gemini (aistudio.google.com -> AIza...),");
  console.log("   OpenRouter (openrouter.ai -> sk-or-...), or OpenAI (platform.openai.com -> sk-...).");
  console.log("   Base URL is optional — auto-detected from your key prefix when left blank.\n");

  const currentAiKey =
    current.get("AI_API_KEY") || current.get("GROQ_API_KEY") || current.get("OPENAI_API_KEY") || "";
  const enteredKey = (await rl.question(`AI API Key [${maskSecret(currentAiKey)}]: `)).trim();
  const effectiveKey = enteredKey || currentAiKey;
  if (enteredKey) updates.AI_API_KEY = enteredKey;

  const currentBaseUrl = current.get("AI_BASE_URL") || "";
  const enteredBaseUrl = (
    await rl.question(`AI Base URL (optional, "clear" to auto-detect) [${currentBaseUrl || "auto-detect"}]: `)
  ).trim();
  let effectiveBaseUrl = currentBaseUrl;
  if (enteredBaseUrl.toLowerCase() === "clear") {
    removeKeys.push("AI_BASE_URL");
    effectiveBaseUrl = "";
  } else if (enteredBaseUrl) {
    updates.AI_BASE_URL = enteredBaseUrl;
    effectiveBaseUrl = enteredBaseUrl;
  }

  const suggestedModel = current.get("AI_MODEL") || defaultModelForKey(effectiveKey, effectiveBaseUrl);
  const enteredModel = (await rl.question(`AI Model [${suggestedModel}]: `)).trim();
  if (enteredModel) updates.AI_MODEL = enteredModel;
  else if (!current.get("AI_MODEL") && effectiveKey && !isPlaceholder(effectiveKey)) updates.AI_MODEL = suggestedModel;

  console.log(`  -> Provider: ${inferProviderLabel(effectiveKey, effectiveBaseUrl)}\n`);
}

async function promptAdminSection(rl, current, updates, removeKeys, askUsername) {
  console.log("── 2. Admin Credentials (/admin) ─────────────────────────────────────────");
  console.log("   Plaintext passwords are automatically hashed into ADMIN_PASSWORD_HASH (scrypt).");

  const currentUser = current.get("ADMIN_USERNAME") || "admin";
  if (askUsername) {
    const enteredAdminUser = (await rl.question(`Admin Username [${currentUser} — Enter for default]: `)).trim();
    if (enteredAdminUser) updates.ADMIN_USERNAME = enteredAdminUser;
    else if (!current.get("ADMIN_USERNAME")) updates.ADMIN_USERNAME = currentUser;
  } else {
    if (!current.get("ADMIN_USERNAME")) updates.ADMIN_USERNAME = currentUser;
    console.log(`   Admin Username auto-saved: ${currentUser} (change anytime via: npm run setup -- set username <name>)\n`);
  }

  const hasHash = Boolean(current.get("ADMIN_PASSWORD_HASH") && !isPlaceholder(current.get("ADMIN_PASSWORD_HASH")));
  const hasPlain = Boolean(current.get("ADMIN_PASSWORD") && !isPlaceholder(current.get("ADMIN_PASSWORD")));
  const passLabel = hasHash
    ? "hashed — Enter to keep default"
    : hasPlain
      ? "plaintext detected — Enter to auto-hash existing"
      : "type password to auto-hash, or Enter to skip";
  const enteredAdminPass = (await rl.question(`Admin Password [${passLabel}]: `)).trim();
  let autoHashedExisting = false;
  if (enteredAdminPass) {
    updates.ADMIN_PASSWORD_HASH = isPreHashed(enteredAdminPass)
      ? enteredAdminPass
      : hashPasswordScrypt(enteredAdminPass);
    removeKeys.push("ADMIN_PASSWORD");
  } else {
    autoHashedExisting = autoHashPlaintextPassword(current, updates, removeKeys);
  }
  console.log("");
  return autoHashedExisting;
}

async function promptGithubSection(rl, current, updates, askConfirm, gitInfo) {
  console.log(`   Auto-detected Repo & Local Mode: ${gitInfo.owner}/${gitInfo.repo} (${gitInfo.branch}), CMS_MODE=${current.get("CMS_MODE") || "local"}`);
  if (askConfirm) {
    const answer = (
      await rl.question("── 3. GitHub Token (Optional — press Enter to skip / keep default) ── Add/update GITHUB_TOKEN now? (y/N): ")
    )
      .trim()
      .toLowerCase();
    if (answer !== "y" && answer !== "yes") {
      console.log("");
      return;
    }
  } else {
    console.log("── GitHub Fine-Grained Token (Optional) ──────────────────────────────────");
  }
  console.log("   How to create a GitHub Fine-Grained Personal Access Token:");
  console.log("     1. GitHub -> Profile menu -> Settings -> Developer settings");
  console.log("     2. Personal access tokens -> Fine-grained tokens -> Generate new token");
  console.log("     3. Set Expiration: No expiration");
  console.log("     4. Repository access -> Only select repositories -> pick your portfolio repo");
  console.log("     5. Permissions -> Add permissions -> Contents -> Read and write");
  console.log("     6. Generate token and copy/save it safely for .env and Vercel.\n");

  const enteredToken = (await rl.question(`GitHub Token [${maskSecret(current.get("GITHUB_TOKEN"))} — Enter to skip]: `)).trim();
  if (enteredToken) updates.GITHUB_TOKEN = enteredToken;
  console.log("");
}

async function promptEmailSection(rl, current, updates, askConfirm) {
  if (askConfirm) {
    const answer = (
      await rl.question("── 4. EmailJS Contact Form (Optional — press Enter to skip) ──── Configure now? (y/N): ")
    )
      .trim()
      .toLowerCase();
    if (answer !== "y" && answer !== "yes") {
      console.log("");
      return;
    }
  } else {
    console.log("── EmailJS Contact Form (Optional) ───────────────────────────────────────");
  }
  console.log("   How to get EmailJS keys (emailjs.com):");
  console.log("     1. EMAILJS_SERVICE_ID  -> Email Services -> connect Gmail/provider -> copy Service ID");
  console.log("     2. EMAILJS_TEMPLATE_ID -> Email Templates -> Create Template (vars: {{name}}, {{email}}, {{time}}, {{message}})");
  console.log("     3. EMAIL_API_KEY       -> Account -> API Keys -> copy Public Key\n");

  const curService = current.get("EMAILJS_SERVICE_ID") || "";
  const service = (await rl.question(`EMAILJS_SERVICE_ID [${curService || "Enter to skip"}]: `)).trim();
  if (service) updates.EMAILJS_SERVICE_ID = service;

  const curTemplate = current.get("EMAILJS_TEMPLATE_ID") || "";
  const template = (await rl.question(`EMAILJS_TEMPLATE_ID [${curTemplate || "Enter to skip"}]: `)).trim();
  if (template) updates.EMAILJS_TEMPLATE_ID = template;

  const key = (await rl.question(`EMAIL_API_KEY [${maskSecret(current.get("EMAIL_API_KEY"))}]: `)).trim();
  if (key) updates.EMAIL_API_KEY = key;
  console.log("");
}

async function promptCloudinarySection(rl, current, updates, askConfirm) {
  if (askConfirm) {
    const answer = (
      await rl.question("── 5. Cloudinary Media Uploads (Optional — press Enter to skip) ── Configure now? (y/N): ")
    )
      .trim()
      .toLowerCase();
    if (answer !== "y" && answer !== "yes") {
      console.log("");
      return;
    }
  } else {
    console.log("── Cloudinary Media Uploads (Optional) ───────────────────────────────────");
  }
  console.log("   How to get Cloudinary keys (cloudinary.com -> Free Plan):");
  console.log("     1. VITE_CLOUDINARY_CLOUD_NAME    -> Dashboard -> Programmable Media -> copy Cloud Name");
  console.log("     2. VITE_CLOUDINARY_UPLOAD_PRESET -> Settings (gear) -> Upload -> Upload presets -> Add preset");
  console.log("                                         Set Signing Mode to *Unsigned*, save, and copy the Preset Name.\n");

  const curCloud = current.get("VITE_CLOUDINARY_CLOUD_NAME") || "";
  const cloud = (await rl.question(`VITE_CLOUDINARY_CLOUD_NAME [${curCloud || "Enter to skip"}]: `)).trim();
  if (cloud) updates.VITE_CLOUDINARY_CLOUD_NAME = cloud;

  const curPreset = current.get("VITE_CLOUDINARY_UPLOAD_PRESET") || "";
  const preset = (await rl.question(`VITE_CLOUDINARY_UPLOAD_PRESET [${curPreset || "Enter to skip"}]: `)).trim();
  if (preset) updates.VITE_CLOUDINARY_UPLOAD_PRESET = preset;
  console.log("");
}

async function run() {
  const { positionals, opts } = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const existingContent = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, "utf8") : "";
  const current = parseEnvFile(existingContent);
  const subcommand = positionals[0]?.toLowerCase();

  if (subcommand === "list") {
    printConfigList(current);
    return;
  }

  if (subcommand === "get") {
    const rawKey = positionals[1];
    if (!rawKey) {
      throw new Error("Usage: npm run setup -- get <key>");
    }
    const key = normalizeCanonicalEnvKey(rawKey);
    const val = current.get(key);
    console.log(SECRET_KEYS.has(key) ? maskSecret(val) : val || "(not set)");
    return;
  }

  const updates = {};
  const removeKeys = [];
  let autoHashedExisting = false;

  if (subcommand === "set") {
    const [, rawKey, ...rest] = positionals;
    if (!rawKey || rest.length === 0) {
      throw new Error('Usage: npm run setup -- set <key> <value>  (e.g. set password "mansi")');
    }
    const res = resolveSetCommand(current, rawKey, rest.join(" "));
    Object.assign(updates, res.updates);
    removeKeys.push(...res.removeKeys);
    autoHashedExisting = autoHashPlaintextPassword(current, updates, removeKeys);
  } else if (subcommand === "hash") {
    autoHashedExisting = autoHashPlaintextPassword(current, updates, removeKeys);
    if (!current.get("AUTH_SECRET") || isPlaceholder(current.get("AUTH_SECRET"))) {
      updates.AUTH_SECRET = crypto.randomBytes(32).toString("hex");
    }
    if (!autoHashedExisting && !updates.AUTH_SECRET) {
      console.log("No plaintext ADMIN_PASSWORD found in .env (already hashed or unset).");
      return;
    }
  } else if (Object.keys(opts).length > 0) {
    if ("ai-key" in opts && opts["ai-key"]) updates.AI_API_KEY = opts["ai-key"].trim();
    if ("ai-model" in opts && opts["ai-model"]) updates.AI_MODEL = opts["ai-model"].trim();
    if ("clear-base-url" in opts) {
      removeKeys.push("AI_BASE_URL");
    } else if ("ai-base-url" in opts) {
      const trimmedUrl = opts["ai-base-url"].trim();
      if (trimmedUrl && trimmedUrl.toLowerCase() !== "clear") updates.AI_BASE_URL = trimmedUrl;
      else removeKeys.push("AI_BASE_URL");
    }
    if ("admin-user" in opts && opts["admin-user"]) updates.ADMIN_USERNAME = opts["admin-user"].trim();
    if ("admin-password" in opts && opts["admin-password"]) {
      updates.ADMIN_PASSWORD_HASH = hashPasswordScrypt(opts["admin-password"]);
      removeKeys.push("ADMIN_PASSWORD");
    }
    if ("cms-mode" in opts && opts["cms-mode"]) updates.CMS_MODE = opts["cms-mode"].trim();
    if ("github-owner" in opts && opts["github-owner"]) updates.GITHUB_OWNER = opts["github-owner"].trim();
    if ("github-repo" in opts && opts["github-repo"]) updates.GITHUB_REPO = opts["github-repo"].trim();
    if ("github-branch" in opts && opts["github-branch"]) updates.GITHUB_BRANCH = opts["github-branch"].trim();
    if ("github-token" in opts && opts["github-token"]) updates.GITHUB_TOKEN = opts["github-token"].trim();
    if ("emailjs-service" in opts && opts["emailjs-service"]) updates.EMAILJS_SERVICE_ID = opts["emailjs-service"].trim();
    if ("emailjs-template" in opts && opts["emailjs-template"]) updates.EMAILJS_TEMPLATE_ID = opts["emailjs-template"].trim();
    if ("emailjs-key" in opts && opts["emailjs-key"]) updates.EMAIL_API_KEY = opts["emailjs-key"].trim();
    if ("cloudinary-name" in opts && opts["cloudinary-name"]) updates.VITE_CLOUDINARY_CLOUD_NAME = opts["cloudinary-name"].trim();
    if ("cloudinary-preset" in opts && opts["cloudinary-preset"]) updates.VITE_CLOUDINARY_UPLOAD_PRESET = opts["cloudinary-preset"].trim();

    if (!current.get("AUTH_SECRET") || isPlaceholder(current.get("AUTH_SECRET"))) {
      updates.AUTH_SECRET = crypto.randomBytes(32).toString("hex");
    }
    autoHashedExisting = autoHashPlaintextPassword(current, updates, removeKeys);
  } else {
    // Interactive "aws configure"-style wizard (full or targeted section: ai/admin/github/email/cloudinary)
    const section =
      subcommand && ["ai", "admin", "github", "email", "emailjs", "cloudinary"].includes(subcommand)
        ? subcommand
        : "all";

    const rl = readline.createInterface({ input, output });
    try {
      console.log("\n=== Portfolio CLI Configure (Press Enter on any prompt for default settings) ===\n");
      const gitInfo = applyUnchangingDefaults(current, updates);

      if (section === "all" || section === "ai") {
        await promptAiSection(rl, current, updates, removeKeys);
      }
      if (section === "all" || section === "admin") {
        autoHashedExisting = await promptAdminSection(rl, current, updates, removeKeys, section === "admin");
      }
      if (section === "all" || section === "github") {
        await promptGithubSection(rl, current, updates, section === "all", gitInfo);
      }
      if (section === "all" || section === "email" || section === "emailjs") {
        await promptEmailSection(rl, current, updates, section === "all");
      }
      if (section === "all" || section === "cloudinary") {
        await promptCloudinarySection(rl, current, updates, section === "all");
      }
    } finally {
      rl.close();
    }
  }

  if (Object.keys(updates).length === 0 && removeKeys.length === 0) {
    console.log(`\nNo changes entered — existing ${path.basename(ENV_PATH)} kept as-is.`);
    return;
  }

  const nextContent = buildUpdatedEnvContent(existingContent, updates, removeKeys);
  fs.writeFileSync(ENV_PATH, nextContent, "utf8");

  console.log(`\nSaved ${path.basename(ENV_PATH)}.`);
  if (autoHashedExisting) {
    console.log("- Auto-hashed plaintext ADMIN_PASSWORD -> ADMIN_PASSWORD_HASH (scrypt) and removed plaintext entry.");
  } else if (updates.ADMIN_PASSWORD_HASH) {
    console.log("- ADMIN_PASSWORD_HASH updated (scrypt hashed; plaintext ADMIN_PASSWORD cleared).");
  }
  if (updates.AI_API_KEY || updates.AI_MODEL || updates.AI_BASE_URL || removeKeys.includes("AI_BASE_URL")) {
    const merged = parseEnvFile(nextContent);
    console.log(`- Provider: ${inferProviderLabel(merged.get("AI_API_KEY"), merged.get("AI_BASE_URL"))}`);
    console.log(`- AI_MODEL: ${merged.get("AI_MODEL") || "(default)"}`);
    console.log(`- AI_BASE_URL: ${merged.get("AI_BASE_URL") || "(optional — auto-detected)"}`);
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
