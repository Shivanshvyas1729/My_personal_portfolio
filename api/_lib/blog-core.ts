/**
 * blog-core.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Shared business logic for blog CMS operations.
 * Used by BOTH Vercel (/api/) and Netlify (netlify/functions/) adapters.
 * Never import platform-specific types here.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { Octokit } from "@octokit/rest";
import yaml from "js-yaml";
import fs from "fs";
import path from "path";
import { getOwner, getRepo, getBranch, getGithubToken, getIsLocalMode } from "./config.js";
import { verifyAdminRequest } from "./security.js";

export const FILE_PATH = "src/data/blog.yaml";
export const RATE_LIMIT_SECONDS = 30;

// ─── Shared response shape ────────────────────────────────────────────────────
export interface ApiResult {
  status:  number;
  body:    Record<string, unknown>;
  headers?: Record<string, string>;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getOctokit() {
  return new Octokit({ auth: getGithubToken() });
}

async function fetchYaml(octokit: Octokit | null): Promise<{ sha: string; content: string }> {
  if (getIsLocalMode()) {
    const absolutePath = path.resolve(process.cwd(), FILE_PATH);
    const content = fs.readFileSync(absolutePath, "utf-8");
    return { sha: "", content };
  } else {
    if (!octokit) throw new Error("Octokit is required in cloud mode");
    const response = await octokit.repos.getContent({
      owner: getOwner(), repo: getRepo(), path: FILE_PATH, ref: getBranch(),
    });
    const fileData = response.data as any;
    if (fileData.type !== "file") throw new Error("Target path is not a file");
    return {
      sha:     fileData.sha,
      content: Buffer.from(fileData.content, "base64").toString("utf-8"),
    };
  }
}

function parseYaml(rawContent: string): any {
  let parsed = yaml.load(rawContent);
  if (!parsed || typeof parsed !== "object") parsed = { blog: [] };
  if (!Array.isArray((parsed as any).blog))  (parsed as any).blog = [];
  return parsed;
}

async function commitYaml(
  octokit: Octokit | null,
  sha: string,
  data: any,
  message: string,
): Promise<void> {
  const updated = yaml.dump(data, { indent: 2, lineWidth: -1 });
  if (getIsLocalMode()) {
    const absolutePath = path.resolve(process.cwd(), FILE_PATH);
    const bakPath = `${absolutePath}.bak`;
    const tmpPath = `${absolutePath}.tmp`;
    try {
      if (fs.existsSync(absolutePath)) {
        fs.copyFileSync(absolutePath, bakPath);
      }
      fs.writeFileSync(tmpPath, updated);
      fs.renameSync(tmpPath, absolutePath);
      if (fs.existsSync(bakPath)) {
        fs.unlinkSync(bakPath);
      }
    } catch (e: any) {
      if (fs.existsSync(bakPath)) {
        fs.renameSync(bakPath, absolutePath);
      }
      throw e;
    }
  } else {
    if (!octokit) throw new Error("Octokit is required in cloud mode");
    const encoded = Buffer.from(updated, "utf-8").toString("base64");
    await octokit.repos.createOrUpdateFileContents({
      owner: getOwner(), repo: getRepo(), path: FILE_PATH,
      message, content: encoded, sha, branch: getBranch(),
    });
  }
}

// ─── 1. Auth check ────────────────────────────────────────────────────────────
export function checkAuth(
  passwordOrReq: string | { password?: string; token?: string; headers?: Record<string, any> } | undefined
): ApiResult | null {
  const authInput =
    typeof passwordOrReq === "string"
      ? { password: passwordOrReq }
      : passwordOrReq || {};

  const { ok } = verifyAdminRequest(authInput.headers, {
    password: authInput.password,
    token: authInput.token,
  });

  if (!ok) {
    return { status: 401, body: { error: "Unauthorized: Invalid credentials or session token" } };
  }
  return null; // pass
}

// ─── 2. Save blog post ────────────────────────────────────────────────────────
export async function coreSaveBlog(
  passwordOrAuth: string | { password?: string; token?: string; headers?: Record<string, any> } | undefined,
  blogData: any,
): Promise<ApiResult> {
  // Auth
  const authErr = checkAuth(passwordOrAuth);
  if (authErr) return authErr;

  // Ping-only check (AdminAuth verifies password without blog data)
  if (!blogData?.title || !blogData?.content || !blogData?.category) {
    return { status: 400, body: { error: "Bad Request: Missing required blog fields" } };
  }

  const octokit = !getIsLocalMode() ? getOctokit() : null;

  // Rate limit
  if (!getIsLocalMode() && octokit) {
    try {
      const commits = await octokit.repos.listCommits({
        owner: getOwner(), repo: getRepo(), path: FILE_PATH, per_page: 1,
      });
      if (commits.data.length > 0) {
        const lastDate = commits.data[0].commit.committer?.date;
        if (lastDate) {
          const elapsed = (Date.now() - new Date(lastDate).getTime()) / 1000;
          if (elapsed < RATE_LIMIT_SECONDS) {
            const retryAfter = Math.ceil(RATE_LIMIT_SECONDS - elapsed);
            return {
              status:  429,
              headers: { "Retry-After": String(retryAfter) },
              body:    { error: `Rate limited. Please wait ${retryAfter}s before submitting again.`, retryAfter },
            };
          }
        }
      }
    } catch (e: any) {
      console.warn("Rate-limit check failed (non-fatal):", e.message);
    }
  }

  // Fetch + parse YAML
  let sha: string, rawContent: string;
  try {
    ({ sha, content: rawContent } = await fetchYaml(octokit));
  } catch (e: any) {
    return { status: 500, body: { error: `Failed to access data source. ${e.message}` } };
  }

  let parsed: any;
  try {
    parsed = parseYaml(rawContent);
  } catch {
    return { status: 500, body: { error: "Failed to parse existing YAML data." } };
  }

  // Duplicate check
  const isDuplicate = parsed.blog.some(
    (p: any) =>
      p.title.toLowerCase() === blogData.title.trim().toLowerCase() &&
      p.date === new Date().toISOString().split("T")[0],
  );
  if (isDuplicate) {
    return { status: 409, body: { error: "Duplicate blog entry detected for today." } };
  }

  // Build post object
  const words = blogData.content.trim().split(/\s+/).length;
  const slug  = blogData.title.trim().toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g,  "-")
    .replace(/^-+|-+$/g,  "");
  
  const readingTime = Math.max(1, Math.ceil(words / 200));
  const date = blogData.date || new Date().toISOString().split("T")[0];

  const postPayload = {
    title:       blogData.title.trim(),
    slug:        blogData.slug || slug,
    readingTime: blogData.readingTime || readingTime,
    content:     blogData.content.trim(),
    category:    blogData.category.trim(),
    type:        Array.isArray(blogData.type) ? blogData.type : [],
    link:        blogData.link?.trim() ?? "",
    linkText:    blogData.linkText?.trim() ?? "",
    date:        date,
    featured:    !!blogData.featured,
    draft:       !!blogData.draft,
    ...(Array.isArray(blogData.resources) && blogData.resources.length > 0
      ? { resources: blogData.resources }
      : {}),
  };

  let finalPost: any;
  const existingIndex = blogData.id ? parsed.blog.findIndex((p: any) => p.id === blogData.id) : -1;

  if (existingIndex > -1) {
    // Update existing
    finalPost = { ...parsed.blog[existingIndex], ...postPayload };
    parsed.blog[existingIndex] = finalPost;
  } else {
    // Build new post
    let highestId = 0;
    for (const p of parsed.blog) {
      if (p.id && typeof p.id === "number" && p.id > highestId) highestId = p.id;
    }
    finalPost = { id: highestId + 1, ...postPayload };
    parsed.blog.push(finalPost);
  }

  // Commit
  const action = existingIndex > -1 ? "update" : "add";
  try {
    await commitYaml(octokit, sha, parsed, `chore(blog): ${action} "${finalPost.title}" via CMS [skip ci]`);
  } catch (e: any) {
    return { status: 500, body: { error: "Failed to commit to repository. SHA collision — try again." } };
  }

  return {
    status: 200,
    body:   { message: `Blog post ${action}ed successfully!`, post: { id: finalPost.id, slug: finalPost.slug, title: finalPost.title } },
  };
}

// ─── 3. Delete blog post ──────────────────────────────────────────────────────
export async function coreDeleteBlog(
  passwordOrAuth: string | { password?: string; token?: string; headers?: Record<string, any> } | undefined,
  postId:   number | undefined,
  postSlug: string | undefined,
): Promise<ApiResult> {
  // Auth
  const authErr = checkAuth(passwordOrAuth);
  if (authErr) return authErr;

  if (postId === undefined && !postSlug) {
    return { status: 400, body: { error: "Bad Request: postId or postSlug required" } };
  }

  const octokit = !getIsLocalMode() ? getOctokit() : null;

  // Fetch + parse YAML
  let sha: string, rawContent: string;
  try {
    ({ sha, content: rawContent } = await fetchYaml(octokit));
  } catch (e: any) {
    return { status: 500, body: { error: `Failed to access data source. ${e.message}` } };
  }

  let parsed: any;
  try {
    parsed = parseYaml(rawContent);
  } catch {
    return { status: 500, body: { error: "Failed to parse existing YAML data." } };
  }

  const originalLength = parsed.blog.length;
  parsed.blog = parsed.blog.filter((post: any) => {
    if (postId   !== undefined && post.id   === postId)   return false;
    if (postSlug && post.slug === postSlug)                return false;
    return true;
  });

  if (parsed.blog.length === originalLength) {
    return { status: 404, body: { error: "Post not found in blog.yaml" } };
  }

  // Commit
  const label = postSlug ? `"${postSlug}"` : `#${postId}`;
  try {
    await commitYaml(octokit, sha, parsed, `chore(blog): delete post ${label} via CMS [skip ci]`);
  } catch (e: any) {
    return { status: 500, body: { error: "Failed to commit deletion. SHA collision — try again." } };
  }

  return {
    status: 200,
    body:   { message: `Post ${label} deleted successfully. Deployment skipped (batched).`, deleted: { id: postId, slug: postSlug } },
  };
}
