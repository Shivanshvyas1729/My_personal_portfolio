import fs from "fs";
import path from "path";
import yaml from "yaml";
import { execSync } from "child_process";

export interface BackendConfig {
  owner: string;
  repo: string;
  branch: string;
  githubToken: string | undefined;
  adminPassword: string | undefined;
  adminPasswordHash: string | undefined;
  adminUsername: string | undefined;
  authSecret: string | undefined;
  isProduction: boolean;
  isLocalMode: boolean;
}

/**
 * Manually parses the .env file directly from disk.
 * This completely bypasses Vite, Node process.env, and operating system caching layers,
 * guaranteeing the absolute freshest credentials are read in local development at runtime.
 */
function readDotEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  try {
    const dotenvPath = path.resolve(process.cwd(), ".env");
    if (fs.existsSync(dotenvPath)) {
      const content = fs.readFileSync(dotenvPath, "utf-8");
      const lines = content.split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        // Skip empty lines and comment lines
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx > 0) {
          const key = trimmed.substring(0, eqIdx).trim();
          let val = trimmed.substring(eqIdx + 1).trim();
          // Remove wrapping quotes if present
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.substring(1, val.length - 1);
          }
          env[key] = val;
        }
      }
    }
  } catch (e: any) {
    console.warn("[Config Service] Failed to read .env dynamically from disk:", e.message);
  }
  return env;
}

/**
 * Centered Runtime Configuration Loader (Dynamic Getters)
 * Ensures changes in environment variables reflect immediately without server restart.
 */
export function getRuntimeConfig(): BackendConfig {
  const isProduction = process.env.NODE_ENV === "production" || !!process.env.VERCEL || !!process.env.NETLIFY;

  // Load fresh .env values directly from disk in development to bypass memory caching
  const localEnv = !isProduction ? readDotEnv() : {};

  // Priority 1: Read from local env file or process.env
  let owner = localEnv.GITHUB_OWNER || localEnv.CMS_REPO_OWNER || localEnv.VITE_GITHUB_OWNER || process.env.GITHUB_OWNER || process.env.CMS_REPO_OWNER || process.env.VITE_GITHUB_OWNER;
  let repo = localEnv.GITHUB_REPO || localEnv.CMS_REPO_NAME || localEnv.VITE_GITHUB_REPO || process.env.GITHUB_REPO || process.env.CMS_REPO_NAME || process.env.VITE_GITHUB_REPO;
  let branch = localEnv.GITHUB_BRANCH || localEnv.VITE_GITHUB_BRANCH || process.env.GITHUB_BRANCH || process.env.VITE_GITHUB_BRANCH;

  // Priority 2: Read from deployment platform variables (auto-detects forked repo on Vercel/Netlify/CI)
  if (!owner || !repo) {
    // Vercel
    if (process.env.VERCEL_GIT_REPO_OWNER && process.env.VERCEL_GIT_REPO_SLUG) {
      owner = owner || process.env.VERCEL_GIT_REPO_OWNER;
      repo = repo || process.env.VERCEL_GIT_REPO_SLUG;
    }
    // GitHub Actions
    if (process.env.GITHUB_REPOSITORY) {
      const [ghOwner, ghRepo] = process.env.GITHUB_REPOSITORY.split("/");
      owner = owner || ghOwner;
      repo = repo || ghRepo;
    }
    // Netlify
    if (process.env.REPOSITORY_URL) {
      const match = process.env.REPOSITORY_URL.match(/github\.com\/([^\/]+)\/([^\/.]+)/);
      if (match) {
        owner = owner || match[1];
        repo = repo || match[2];
      }
    }
  }
  branch = branch || process.env.VERCEL_GIT_COMMIT_REF || process.env.HEAD || process.env.BRANCH;

  // Priority 3: Auto-detect from local git remote (auto-detects local forks without editing config.yaml)
  if (!owner || !repo || !branch) {
    try {
      if (!owner || !repo) {
        const remoteUrl = execSync("git remote get-url origin", { encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }).trim();
        const match = remoteUrl.match(/github\.com[\/:][^\/]+\/([^\/.]+)(?:\.git)?/);
        const ownerMatch = remoteUrl.match(/github\.com[\/:]([^\/]+)/);
        if (ownerMatch && match) {
          owner = owner || ownerMatch[1];
          repo = repo || match[1].replace(/\.git$/, "");
        }
      }
      if (!branch) {
        branch = execSync("git rev-parse --abbrev-ref HEAD", { encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }).trim();
      }
    } catch (e) {
      // ignore
    }
  }

  // Priority 4: Read from project YAML configuration files (fallback template config)
  if (!owner || !repo || !branch) {
    const configFiles = ["config.yaml", "app.yaml", "site.yaml", "cms.yaml", "deployment.yaml", "github.yaml"];
    for (const file of configFiles) {
      const filePath = path.resolve(process.cwd(), file);
      if (fs.existsSync(filePath)) {
        try {
          const raw = fs.readFileSync(filePath, "utf-8");
          const parsed = yaml.parse(raw);
          if (parsed && typeof parsed === "object") {
            owner = owner || parsed.github_owner || parsed.owner || parsed.github?.owner || parsed.cms?.owner;
            repo = repo || parsed.github_repo || parsed.repo || parsed.github?.repo || parsed.cms?.repo;
            branch = branch || parsed.github_branch || parsed.branch || parsed.github?.branch || parsed.cms?.branch;
          }
        } catch (e) {
          // ignore
        }
      }
    }
  }

  // Final static fallback
  owner = owner || "Shivanshvyas1729";
  repo = repo || "My_personal_portfolio";
  branch = branch || "main";

  const githubToken = (localEnv.GITHUB_TOKEN || process.env.GITHUB_TOKEN)?.trim();
  const adminPassword = (localEnv.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD)?.trim();
  const adminPasswordHash = (localEnv.ADMIN_PASSWORD_HASH || process.env.ADMIN_PASSWORD_HASH)?.trim();
  const adminUsername = (localEnv.ADMIN_USERNAME || process.env.ADMIN_USERNAME)?.trim();
  const authSecret = (localEnv.AUTH_SECRET || process.env.AUTH_SECRET)?.trim();
  const cmsMode = localEnv.CMS_MODE || process.env.CMS_MODE;
  const isLocalMode = !isProduction && (cmsMode === "local" || !githubToken);

  return {
    owner,
    repo,
    branch,
    githubToken,
    adminPassword,
    adminPasswordHash,
    adminUsername,
    authSecret,
    isProduction,
    isLocalMode,
  };
}

export function getAdminPassword(): string | undefined {
  return getRuntimeConfig().adminPassword;
}

export function getAdminPasswordHash(): string | undefined {
  return getRuntimeConfig().adminPasswordHash;
}

export function getAuthSecret(): string | undefined {
  return getRuntimeConfig().authSecret;
}

export function getAdminUsername(): string | undefined {
  return getRuntimeConfig().adminUsername;
}

export function getOwner(): string {
  return getRuntimeConfig().owner;
}

export function getRepo(): string {
  return getRuntimeConfig().repo;
}

export function getBranch(): string {
  return getRuntimeConfig().branch;
}

export function getGithubToken(): string | undefined {
  return getRuntimeConfig().githubToken;
}

export interface ResolvedLlmProvider {
  apiKey: string | undefined;
  baseUrl: string;
  model: string;
  provider: string;
}

function inferProviderFromKey(apiKey: string | undefined): {
  provider: string;
  baseUrl: string;
  defaultModel: string;
} {
  const key = (apiKey || "").trim();
  if (key.startsWith("gsk_")) {
    return {
      provider: "groq",
      baseUrl: "https://api.groq.com/openai/v1",
      defaultModel: "llama-3.1-8b-instant",
    };
  }
  if (key.startsWith("sk-or-")) {
    return {
      provider: "openrouter",
      baseUrl: "https://openrouter.ai/api/v1",
      defaultModel: "openai/gpt-4.1-nano",
    };
  }
  if (key.startsWith("AIza")) {
    return {
      provider: "gemini",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      defaultModel: "gemini-2.5-flash",
    };
  }
  if (key.startsWith("xai-")) {
    return {
      provider: "xai",
      baseUrl: "https://api.x.ai/v1",
      defaultModel: "grok-3-mini",
    };
  }
  return {
    provider: "openai",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4.1-nano",
  };
}

export function getLlmConfig() {
  const isProduction =
    process.env.NODE_ENV === "production" || !!process.env.VERCEL || !!process.env.NETLIFY;
  const localEnv = !isProduction ? readDotEnv() : {};

  const readVar = (...names: string[]): string | undefined => {
    for (const n of names) {
      const v = (localEnv[n] || process.env[n])?.trim();
      if (v) return v;
    }
    return undefined;
  };

  return {
    aiApiKey: readVar("AI_API_KEY", "LLM_API_KEY"),
    aiBaseUrl: readVar("AI_BASE_URL", "LLM_BASE_URL"),
    aiModel: readVar("AI_MODEL", "LLM_MODEL"),
    groqApiKey: readVar("GROQ_API_KEY"),
    groqModel: readVar("GROQ_MODEL"),
    openaiApiKey: readVar("OPENAI_API_KEY", "VITE_OPENAI_API_KEY"),
    openaiBaseUrl: readVar("OPENAI_BASE_URL", "VITE_OPENAI_BASE_URL"),
    openaiModel: readVar("OPENAI_MODEL", "VITE_OPENAI_MODEL"),
    llmProvider: (readVar("LLM_PROVIDER", "AI_PROVIDER") || "").toLowerCase(),
  };
}

/**
 * Resolves universal (`AI_API_KEY` / `AI_MODEL` / `AI_BASE_URL`) and provider-specific
 * (`GROQ_*` / `OPENAI_*`) environment variables cleanly with optional CMS overrides.
 */
export function resolveLlmProvider(
  customBaseUrl?: unknown,
  customModel?: unknown
): ResolvedLlmProvider {
  const cfg = getLlmConfig();
  const uiUrl = typeof customBaseUrl === "string" ? customBaseUrl.trim() : "";
  const uiModel = typeof customModel === "string" ? customModel.trim() : "";

  const legacyBaseUrl =
    !cfg.aiApiKey || cfg.aiApiKey === cfg.openaiApiKey ? cfg.openaiBaseUrl : "";

  const explicitUrl =
    (uiUrl && uiUrl !== "https://api.openai.com/v1" ? uiUrl : "") ||
    cfg.aiBaseUrl ||
    legacyBaseUrl ||
    "";

  const candidateKey =
    cfg.aiApiKey ||
    (cfg.llmProvider === "groq" || explicitUrl.includes("groq.com")
      ? cfg.groqApiKey || cfg.openaiApiKey
      : cfg.openaiApiKey || cfg.groqApiKey);

  const inferred = inferProviderFromKey(candidateKey);
  const cleanUrl = (explicitUrl || (cfg.llmProvider === "groq" ? "https://api.groq.com/openai/v1" : inferred.baseUrl)).replace(
    /\/$/,
    ""
  );

  const isGroq = cleanUrl.includes("groq.com");
  const isGemini = cleanUrl.includes("generativelanguage.googleapis.com");
  const isOpenRouter = cleanUrl.includes("openrouter.ai");
  const isXai = cleanUrl.includes("api.x.ai");

  const finalKey = isGroq
    ? cfg.groqApiKey || cfg.aiApiKey || cfg.openaiApiKey
    : cfg.aiApiKey || cfg.openaiApiKey || cfg.groqApiKey;

  const provider = isGroq
    ? "groq"
    : isGemini
    ? "gemini"
    : isOpenRouter
    ? "openrouter"
    : isXai
    ? "xai"
    : inferred.provider;

  const fallbackModel = isGroq
    ? "llama-3.1-8b-instant"
    : isGemini
    ? "gemini-2.5-flash"
    : isOpenRouter
    ? "openai/gpt-4.1-nano"
    : isXai
    ? "grok-3-mini"
    : inferred.defaultModel;

  const legacyModel =
    !cfg.aiApiKey || cfg.aiApiKey === cfg.openaiApiKey || provider === "openai"
      ? cfg.openaiModel
      : undefined;

  let model =
    (uiModel && uiModel !== "gpt-4o-mini" ? uiModel : "") ||
    cfg.aiModel ||
    (isGroq ? cfg.groqModel : undefined) ||
    legacyModel ||
    fallbackModel;

  if (isGroq && /^(gpt-|o1|o3)/i.test(model)) {
    model = cfg.aiModel || cfg.groqModel || "llama-3.1-8b-instant";
  }

  return {
    apiKey: finalKey,
    baseUrl: cleanUrl,
    model,
    provider,
  };
}

export function getEmailJsConfig() {
  const isProduction =
    process.env.NODE_ENV === "production" || !!process.env.VERCEL || !!process.env.NETLIFY;
  const localEnv = !isProduction ? readDotEnv() : {};

  return {
    serviceId: (localEnv.EMAILJS_SERVICE_ID || process.env.EMAILJS_SERVICE_ID)?.trim(),
    templateId: (localEnv.EMAILJS_TEMPLATE_ID || process.env.EMAILJS_TEMPLATE_ID)?.trim(),
    apiKey: (localEnv.EMAIL_API_KEY || process.env.EMAIL_API_KEY)?.trim(),
    privateKey: (localEnv.EMAILJS_PRIVATE_KEY || process.env.EMAILJS_PRIVATE_KEY)?.trim(),
  };
}

export function getIsLocalMode(): boolean {
  return getRuntimeConfig().isLocalMode;
}
