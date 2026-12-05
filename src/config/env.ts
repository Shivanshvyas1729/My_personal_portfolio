// Public allowlisted env lookup using static dot-property accesses so Vite
// never serializes the entire import.meta.env object (or any secrets) into JS bundles.
const PUBLIC_ENV: Record<string, string | undefined> = {
  GITHUB_OWNER: import.meta.env.VITE_GITHUB_OWNER,
  GITHUB_REPO: import.meta.env.VITE_GITHUB_REPO,
  GITHUB_BRANCH: import.meta.env.VITE_GITHUB_BRANCH,
  EMAILJS_SERVICE_ID: import.meta.env.VITE_EMAILJS_SERVICE_ID,
  EMAILJS_TEMPLATE_ID: import.meta.env.VITE_EMAILJS_TEMPLATE_ID,
  EMAIL_API_KEY: import.meta.env.VITE_EMAIL_API_KEY,
  CLOUDINARY_CLOUD_NAME: import.meta.env.VITE_CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_UPLOAD_PRESET: import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET,
  CMS_MODE: import.meta.env.VITE_CMS_MODE,
  NODE_ENV: import.meta.env.PROD ? "production" : "development",
};

export function getRawEnvVar(key: string): string | undefined {
  return PUBLIC_ENV[key]?.trim();
}

// Public browser-safe configuration (no server secrets/passwords/tokens)
export interface Config {
  owner: string;
  repo: string;
  branch: string;
  emailjsServiceId: string | undefined;
  emailjsTemplateId: string | undefined;
  emailApiKey: string | undefined;
  cloudinaryCloudName: string | undefined;
  cloudinaryUploadPreset: string | undefined;
  isProduction: boolean;
  isLocalMode: boolean;
}

export function resolveConfig(): Config {
  const isProduction = getRawEnvVar("NODE_ENV") === "production" || !!getRawEnvVar("VERCEL");

  const owner = getRawEnvVar("GITHUB_OWNER") || getRawEnvVar("CMS_REPO_OWNER") || "Shivanshvyas1729";
  const repo = getRawEnvVar("GITHUB_REPO") || getRawEnvVar("CMS_REPO_NAME") || "My_personal_portfolio";
  const branch = getRawEnvVar("GITHUB_BRANCH") || "main";

  const emailjsServiceId = getRawEnvVar("EMAILJS_SERVICE_ID");
  const emailjsTemplateId = getRawEnvVar("EMAILJS_TEMPLATE_ID");
  const emailApiKey = getRawEnvVar("EMAIL_API_KEY");

  const cloudinaryCloudName = getRawEnvVar("CLOUDINARY_CLOUD_NAME");
  const cloudinaryUploadPreset = getRawEnvVar("CLOUDINARY_UPLOAD_PRESET");

  const isLocalMode = !isProduction && (getRawEnvVar("CMS_MODE") === "local" || typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"));

  return {
    owner,
    repo,
    branch,
    emailjsServiceId,
    emailjsTemplateId,
    emailApiKey,
    cloudinaryCloudName,
    cloudinaryUploadPreset,
    isProduction,
    isLocalMode,
  };
}

export function validateEnv(): { valid: boolean; errors: string[] } {
  const config = resolveConfig();
  const errors: string[] = [];

  if (!config.owner) errors.push("Missing GITHUB_OWNER");
  if (!config.repo) errors.push("Missing GITHUB_REPO");

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function verifyStartup() {
  const { valid, errors } = validateEnv();
  if (!valid) {
    console.error(`\nMissing required environment configuration:\n${errors.map(e => `  - ${e}`).join("\n")}`);
  }
}
