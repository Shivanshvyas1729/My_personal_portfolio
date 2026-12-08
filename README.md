# 🚀 Portfolio & AI RAG Assistant — Unified CMS Matrix

A production-grade **React + Vite portfolio** backed by a **Unified Matrix CMS** and **Server-Side RAG Assistant** deployed on **Vercel**. This system features an environment-aware synchronization layer that manages local filesystem edits and GitHub cloud commits with cryptographic HMAC session security and full audit logging.

---

## ⚡ Quick Essentials (`Ctrl + L` & `npm run setup`)

- **🔐 Open Live CRM Matrix (`Ctrl + L` / `/admin`):** Press **`Ctrl + L`** (Windows/Linux) or **`Cmd + L`** (macOS) anywhere on the site — or navigate directly to **`/admin`** (ideal on mobile) — to open the hidden Admin Login dialog and unlock full live editing of Portfolio sections, Projects, Blogs, Resumes RAG indexing, Design Studio themes/animations, and Audit Logs without leaving the page.
- **⚙️ One-Command Environment Setup (`npm run setup`):** Run `npm run setup` to generate and update `.env` interactively (press **Enter** on any prompt for default settings — it auto-detects `GITHUB_OWNER`, `GITHUB_REPO`, and `GITHUB_BRANCH` from your cloned `git remote`, auto-saves `CMS_MODE=local`, `ADMIN_USERNAME=admin`, and `AUTH_SECRET`, and `scrypt`-hashes your admin password). Quick commands: `npm run setup -- list`, `npm run setup -- set password "YourPassword"`, `npm run setup -- github`, `npm run setup -- email`, `npm run setup -- cloudinary`.

---

## 🤖 One-Shot Setup Prompt for Coding Agents (Antigravity / Cursor / Claude / Codex)

> [!TIP]
> Forked or cloned this repository? Copy the prompt below into your AI coding agent — it will set up everything step-by-step from scratch, wipe the original author's personal/blog data first so you start clean, and walk you through configuring `.env` and deploying to Vercel.

```text
Set up this portfolio repository for me from scratch. Follow these steps strictly in order, wait for my input whenever you ask for credentials or personal details, and never skip a step or commit `.env`:

1. Clone, Verify Environment & Install:
   - Ask for my forked GitHub repository URL if we are not already inside it, clone it (`git clone <repo-url>`), `cd` into the project folder, verify `node -v` (v18+ / v22 LTS recommended) and `git remote -v`, and run `npm install`.
   - Confirm `.gitignore` excludes `.env` so secrets are never pushed to GitHub.

2. Delete All Original Author Data & Push Clean Repo to GitHub First (Mandatory):
   - Before configuring services, launching, or deploying, remove ALL existing personal data, blogs, projects, and resumes belonging to the original author so I start with a clean slate and can add my own details later using the website / CRM Matrix (`/admin`):
     - Clear `src/data/blog.yaml` -> set `blog: []` (deletes all existing blog posts).
     - Clear `src/data/projects.yaml` -> set `projects: []` (deletes all sample projects).
     - Clear `src/data/knowledge/resumes_index.json` -> set `[]` (deletes all indexed resume chunks).
     - Reset `src/data/portfolio.yaml` -> replace `personal` (`name`, `title`, `email`, `location`, `github`, `linkedin`, `profileImage: ""`), `hero` (`headline`, `description`, `ctas`), `stats` (`projectsCount: 0`, `experienceCount: 0`), `about` (`description`, `certifications: []`), `education: []`, `experience: []`, `resume` (`url: ""`, `categories: []`), `settings.heroSecondaryImage: ""`, and `settings.introTagline` with neutral placeholders (or ask me for my Name, Role, Headline, Email, GitHub URL, and LinkedIn URL first).
     - Update `index.html` (`<title>`, `<meta name="description">`, `<meta name="author">`, `og:*`, `twitter:*`) with my name/title or clean placeholders.
     - Update `config.yaml` (`github_owner`, `github_repo`, `github_branch`, `cms.owner`, `cms.repo`, `cms.branch`) to match my forked GitHub username and repo.
   - Immediately stage, commit, and push these wiped files to my GitHub repository (`git push origin main`) FIRST — verifying `.env` is NOT staged — so my remote repo and live CMS history start 100% clean before continuing.

3. Guided `.env` Setup (`npm run setup` — auto-fills unchanging defaults; press **Enter** for default settings):
   - Explain clearly to the user: **`GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_BRANCH`** (auto-detected from the cloned `git remote` URL, defaulting to `Shivanshvyas1729` / `My_personal_portfolio` / `main`), **`CMS_MODE=local`**, **`ADMIN_USERNAME=admin`**, and internal **`AUTH_SECRET`** are auto-saved automatically so the setup does NOT ask unchanging settings. Only provide the credentials you want to set (or press **Enter** / type `skip` for optional defaults):
     - A. AI Assistant (`/api/chat`): Only `AI_API_KEY` and `AI_MODEL` are required (`OPENAI_*` and `GROQ_*` are NOT needed). `AI_BASE_URL` is optional and auto-detected from key prefixes (`gsk_` = Groq from console.groq.com, `AIza` = Gemini from aistudio.google.com, `sk-or-` = OpenRouter, `sk-` = OpenAI, or custom endpoint). Ask for my API key and preferred model (suggest `llama-3.1-8b-instant` for Groq or `gemini-2.5-flash` for Gemini) and apply with `npm run setup -- set ai-key ...` and `npm run setup -- set ai-model ...`.
     - B. Admin Login (`/admin` & CRM Matrix): `ADMIN_USERNAME` (`admin`) and internal `AUTH_SECRET` are auto-saved automatically. Ask only for my chosen admin password (if I want to set or change it), then run `npm run setup -- set password <pass>` which hashes it properly with `scrypt:` into `ADMIN_PASSWORD_HASH` (plaintext `ADMIN_PASSWORD` is also supported only if `ADMIN_PASSWORD_HASH` is unset).
     - C. GitHub Live CMS Sync (Optional locally; needed to save edits from the live deployed Vercel site): Keep `CMS_MODE=local` in `.env` by default. Whenever guiding me through creating a GitHub token (or if I ask how to create tokens), ALWAYS show me the 5 visual guide screenshots in `public/assets/github-token-guide/` alongside the steps (embed/render them directly in chat or inspect and display them using `![Step](public/assets/github-token-guide/<file>)` / file links):
       1. GitHub -> click profile avatar -> **Settings** (`public/assets/github-token-guide/01-open-settings.png`)
       2. Left sidebar bottom -> **Developer settings** (`public/assets/github-token-guide/02-developer-settings.png`)
       3. **Personal access tokens** -> **Fine-grained tokens** -> **Generate new token** (`public/assets/github-token-guide/03-fine-grained-tokens.png`)
       4. Set **Expiration** -> **No expiration**, then under **Repository access** -> **Only select repositories** -> select the forked portfolio repo (`public/assets/github-token-guide/04-expiration-and-repo-access.png`)
       5. Under **Permissions** -> **Add permissions** -> **Contents** -> set **Access: Read and write** *(Metadata: Read-only is selected automatically)* -> click **Generate token** (`public/assets/github-token-guide/05-contents-permissions-generate.png`)
       6. **Save the token in Notepad / a safe note** right away so it can be pasted into `.env` (`GITHUB_TOKEN`) and Vercel Environment Variables, then apply with `npm run setup -- set github-token <token>` (or `npm run setup -- github`).
     - D. EmailJS Contact Form (`/api/contact`, Optional): Explain where to get keys on `emailjs.com` (`Email Services` -> `EMAILJS_SERVICE_ID`, `Email Templates` using `{{name}}`, `{{email}}`, `{{time}}`, `{{message}}` + Auto-Reply tab -> `EMAILJS_TEMPLATE_ID`, `Account -> API Keys` Public Key -> `EMAIL_API_KEY` — see templates in README), and run `npm run setup -- email` if desired (if omitted, `/api/contact` cleanly returns HTTP `503`).
     - E. Cloudinary Media Uploads (Optional — direct image/resume uploads in CMS): Explain how to get keys on `cloudinary.com` (`Dashboard -> Programmable Media -> Cloud Name` -> `VITE_CLOUDINARY_CLOUD_NAME`; `Settings -> Upload -> Upload presets -> Add upload preset` with Signing Mode = `Unsigned` -> `VITE_CLOUDINARY_UPLOAD_PRESET`), and run `npm run setup -- cloudinary` if desired.
   - Run `npm run setup -- list` to verify masked configuration safely without printing raw secrets.

4. Verify Checks, Run Locally & Add My Portfolio Details:
   - Run all checks and confirm 0 errors:
     - `npx tsc -p tsconfig.app.json --noEmit`
     - `npx tsc -p api/tsconfig.json --noEmit`
     - `npm test`
     - `npm run build`
   - Start `npm run dev` (http://localhost:8080) and guide me to open `/admin` (or press `Ctrl + L`), sign in, and add my own profile photo, bio, skills, projects, blog posts, Design Studio theme, and upload my resume PDF in the **Resumes** tab (auto-chunked for `/api/chat` RAG).

5. Vercel Production Deployment Guide:
   - Remind me to commit & push any YAML/resume edits made locally in `/admin` (`git push origin main`).
   - Guide me to import my forked repo in Vercel (`Framework: Vite`, `Build Command: npm run build`, `Output Directory: dist`).
   - List the exact variable names from `.env` (without exposing secret values) to copy into **Vercel -> Project Settings -> Environment Variables**:
     - Core: `AI_API_KEY`, `AI_MODEL`, optional `AI_BASE_URL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` (or `ADMIN_PASSWORD`), `AUTH_SECRET`, `GITHUB_TOKEN`, `CMS_MODE=github`
     - Optional: `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAIL_API_KEY`, `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET`
   - Note: Keep `api/*.ts` serverless functions `<= 12` if deploying on Vercel's free Hobby plan (already 11 by default). Deploy and guide me to smoke-test `/`, `/blog`, `/admin`, `/api/chat`, and `/api/contact`.
```

---

## ✨ Installed Frontend & UI Skills

Configured in [`.agent/skills/`](./.agent/skills/) (plus the **Modern Web Guidance** Antigravity plugin):

- `ui-ux-pro-max` — UI/UX design intelligence (styles, palettes, font pairings, charts, and stack patterns)
- `ui-skills-root` — UI Skills CLI router (`npx ui-skills`)
- `frontend-design` — Distinctive, production-grade frontend design
- `baseline-ui` — UI spacing, hierarchy, typography, and layout polish
- `web-design-guidelines` — Web Interface Guidelines design and UX audits
- `vercel-react-best-practices` — React performance, rendering, and bundle optimization
- `vercel-composition-patterns` — Scalable React component composition patterns
- `shadcn` — Project-aware shadcn/ui component management and styling
- `threejs-react-three-fiber` — React Three Fiber and drei 3D scenes and performance
- `fixing-accessibility` — ARIA, keyboard navigation, focus, contrast, and forms
- `fixing-motion-performance` — Compositor-friendly animations and scroll motion performance
- `fix-layout-shift` — Layout shift (CLS) auditing and fixes
- `fixing-metadata` — SEO metadata, Open Graph, Twitter cards, and JSON-LD
- `modern-web-guidance` — Up-to-date modern web platform best practices *(Antigravity plugin)*

---

> [!IMPORTANT]
> ### 🌌 Powered by Antigravity AI
> This repository is optimized for **Antigravity**, your powerful agentic AI coding assistant. Antigravity isn't just a helper—it's a core part of the development lifecycle of this portfolio.
>
> **What Antigravity can do for you:**
> - 🛠 **Automated Debugging**: Simply describe an error, and Antigravity will trace, diagnose, and patch it across the stack.
> - ⚡ **Command Orchestration**: Need to run a build, sync data, or setup a new environment? Antigravity handles the terminal for you.
> - 🎨 **UI/UX Refinement**: Ask Antigravity to "make it look premium," and it will implement modern aesthetics, smooth animations, and responsive layouts.
> - 📖 **Architectural Guidance**: Understand complex CMS logic or 3D rendering pipelines by asking Antigravity for a walkthrough.

---


---

## 🛠 Technology Stack

| Layer | Technologies | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 18, Vite, TypeScript | Core UI framework and build tool |
| **Styling** | Tailwind CSS, Framer Motion | Design system and micro-animations |
| **3D Engine** | Three.js, React Three Fiber | Tech Ecosystem & Synapse Hub visualizations |
| **CMS** | Unified Matrix (Custom) | Platform-agnostic content management |
| **Backend** | Vercel Serverless Functions | Serverless API routes for RAG, Resumes, Git sync & Auth |
| **Database** | YAML (Local FS / GitHub) | Version-controlled, human-readable data |
| **Forms** | React Hook Form, Zod | Validation and dynamic schema management |

---

## 🚀 Project Setup & Developer Onboarding


Welcome to the project! This guide will help any developer set up their local environment, run the app, and understand the workflow.

### 1️⃣ System Requirements & Prerequisites

Below are the core requirements needed to run and maintain the Shivansh Portfolio project:

| Requirement | Specification | Description |
| :--- | :--- | :--- |
| **Node.js** | `v18.0.0`+ | Core runtime environment (LTS recommended) |
| **npm / Bun** | `v9.0.0`+ / `v1.0`+ | Package managers for dependency handling |
| **GitHub PAT** | Classic Token | Required for production CMS Git sync (Repo scopes) |
| **EmailJS** | Service Config | Authentication keys for contact form logic |
| **Modern Browser** | Chrome/Edge/Safari | Support for Three.js 3D Ecosystem & CSS Gradients |
| **Git** | Latest Version | Version control and repository management |


**Installation Commands:**

*For macOS / Linux:*
```bash
# Install nvm (Node Version Manager)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash

# Install Node.js 18
nvm install 18
nvm use 18

# Install Git
# Ubuntu/Debian
sudo apt-get install git
# macOS (via Homebrew)
brew install git
```

*For Windows:*
```powershell
# Install nvm-windows via winget
winget install -e --id CoreyButler.NVMforWindows

# Open a new terminal and install Node.js 18
nvm install 18.0.0
nvm use 18.0.0

# Install Git via winget
winget install --id Git.Git -e --source winget
```

### 2️⃣ Clone & Setup

Clone your fork (or this repository) and install dependencies:

```bash
# Clone your repository
git clone https://github.com/<your-username>/<your-repo>.git

# Navigate into the project directory
cd <your-repo>

# Install dependencies
npm install
```

### 3️⃣ Environment Variables (`.env`)

This project uses environment variables to handle AI keys, GitHub CMS commits, and hashed admin credentials. **Secrets should NEVER be committed to version control.**

#### Option A: Interactive Terminal Setup *(AWS CLI-style, Recommended)*
Run the built-in CLI (`npm run setup`) to walk through AI & Admin credentials plus **optional** GitHub CMS, EmailJS, and Cloudinary setup (complete with instructions on where to get each key):
```bash
npm run setup                   # Full wizard (press Enter to skip optional sections)
npm run setup -- github         # Configure GitHub CMS & PAT only
npm run setup -- email          # Configure EmailJS Contact Form only
npm run setup -- cloudinary     # Configure Cloudinary Media Uploads only
```
Or inspect / update any individual value in one line (`set password` auto-hashes via `scrypt`):
```bash
npm run setup -- list
npm run setup -- set password "YourPassword"
npm run setup -- set ai-key "gsk_..."
npm run setup -- set ai-model "llama-3.1-8b-instant"
npm run setup -- set ai-base-url clear
npm run setup -- set cloudinary-name "your_cloud_name"
npm run setup -- set cloudinary-preset "your_unsigned_preset"
```
If you typed a plaintext `ADMIN_PASSWORD=...` directly into `.env`, run `npm run setup -- hash` anytime to convert it into `ADMIN_PASSWORD_HASH` automatically.

#### Option B: Manual Setup
1. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```
2. Fill in the variables in `.env`:
   - `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_BRANCH`, `GITHUB_TOKEN`: **Important for forks** — sets your target repository and classic PAT (`repo` scope) for live CMS & resume commits (overrides `config.yaml`).
   - `ADMIN_USERNAME` + `ADMIN_PASSWORD_HASH` (recommended, `scrypt:<salt>:<hex>`) or `ADMIN_PASSWORD`: Master admin login verified server-side via `crypto.timingSafeEqual`.
   - `AUTH_SECRET`: Dedicated 64-char hex secret used to sign & verify HMAC-SHA256 admin session tokens.
   - `AI_API_KEY`, `AI_MODEL`, optional `AI_BASE_URL`: Universal server-only AI credentials for `/api/chat` RAG responses (supports Groq `gsk_`, OpenRouter `sk-or-`, Gemini `AIza`, xAI `xai-`, OpenAI `sk-`, or custom endpoints without `OPENAI_*` / `GROQ_*` vars). Leave `AI_BASE_URL` unset to auto-detect from `AI_API_KEY`.
   - `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAIL_API_KEY`: Server-side keys used by `/api/contact` for contact form delivery.
   - `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET`: Optional public unsigned upload settings for the CMS media uploader.

---

## 🍴 Forking & Reusing This Repository

If someone forks this repository to launch their own portfolio, complete these steps so edits, AI chat, and logins point to **their** account rather than the original repo:

1. **GitHub CMS Auth (Repo auto-detected!)**
   - On Vercel, Netlify, or local `git clone`, your forked repository owner & name are **automatically detected** from platform/git metadata (or set `GITHUB_OWNER` + `GITHUB_REPO` / update [config.yaml](./config.yaml) manually).
   - Generate a GitHub Personal Access Token (Classic, `repo` scope) and set `GITHUB_TOKEN`.
2. **Set your own Admin credentials**
   - Run `npm run setup` (or set `ADMIN_USERNAME` and `ADMIN_PASSWORD_HASH` / `ADMIN_PASSWORD` in Vercel Environment Variables).
3. **Configure your AI Provider for `/api/chat`**
   - Set `AI_API_KEY` (e.g., Groq `gsk_...`, Gemini `AIza...`, OpenRouter `sk-or-...`, OpenAI `sk-...`) and `AI_MODEL` (plus `AI_BASE_URL` only if using a custom endpoint/proxy).
4. **Optional Integrations**
   - **EmailJS** (`/api/contact`): set `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAIL_API_KEY` from your EmailJS dashboard (via `npm run setup -- email`).
   - **Cloudinary Media Uploads**: set `VITE_CLOUDINARY_CLOUD_NAME` and `VITE_CLOUDINARY_UPLOAD_PRESET` (unsigned preset via `npm run setup -- cloudinary`).
5. **Replace Portfolio Data, Resumes & Page Title (`index.html`)**
   - Sign in at **`/admin`** (or **`Ctrl + L`**) to update your profile, projects, blog posts, Design Studio theme, and upload your resume PDFs in the **Resumes** tab (or edit `src/data/portfolio.yaml`, `src/data/projects.yaml`, `src/data/blog.yaml`, and clear/re-index `src/data/knowledge/resumes_index.json`).
   - Update initial `<title>` and social `<meta>` tags in [index.html](./index.html) for social share crawlers (Slack/LinkedIn/WhatsApp).

### 4️⃣ Running the Project

Once dependencies are installed and the `.env` file is configured, you can start the development server.

```bash
# Start development server
npm run dev
```
Open your browser and navigate to **`http://localhost:8080/`** (or the next available port Vite prints if `8080` is busy).

**Production Build:**
If you want to test the production build locally:
```bash
npm run build
npm run preview
```

### 5️⃣ Common Issues & Troubleshooting

> [!TIP]
> **Pro-Tip**: If you encounter any of the issues below, don't waste time manual debugging. Simply copy the error message and ask **Antigravity** to "Fix this error" or "Debug my environment"—it will handle the rest!

- **Node version mismatch:** If you encounter `npm install` errors, ensure you are using Node 18+. Run `node -v` to verify.
- **Port already in use:** Vite uses port `8080` by default. If taken, it will automatically use the next available port (e.g., `8081`).
- **Missing environment variables:** If CMS features or contact forms fail, double-check that your `.env` contains all keys from `.env.example`.
- **Corrupted dependencies:** If the app behaves weirdly or fails to start, try resetting `node_modules`:
  ```bash
  rm -rf node_modules
  npm cache clean --force
  npm install
  ```


### 6️⃣ Git Workflow

We follow a structured branching model.

1. **Create a feature branch:**
   ```bash
   git checkout -b feature/your-feature-name
   ```
2. **Commit your changes:**
   ```bash
   git add .
   git commit -m "feat: added an awesome new feature"
   ```
3. **Push and open a PR:**
   ```bash
   git push origin feature/your-feature-name
   ```

### 7️⃣ Recommended VS Code Extensions

For the best development experience, install these extensions in VS Code:
- 🛠 **ESLint** (`dbaeumer.vscode-eslint`)
- 💅 **Prettier** (`esbenp.prettier-vscode`)
- 🎨 **Tailwind CSS IntelliSense** (`bradlc.vscode-tailwindcss`)

### 8️⃣ Useful Commands Overview

| Command | Description |
|---|---|
| `npm run setup` | Interactive `.env` CLI wizard (`AI_API_KEY`, `AI_MODEL`, hashed `ADMIN_PASSWORD_HASH`, GitHub CMS). |
| `npm run dev` | Starts the Vite development server. |
| `npm run build` | Builds the React app for production to the `dist` folder. |
| `npm run preview` | Locally previews the production build. |
| `npm run lint` | Runs ESLint to check for code quality issues. |
| `npm run test` | Runs the Vitest suite for testing. |

---

## 🔑 GitHub Personal Access Token Setup

This project uses a scoped **Fine-grained Personal Access Token** so the CMS can commit YAML/resume updates directly to your portfolio repository in production.

### Step-by-Step Guide (Fine-Grained Token)

1. Open GitHub and click your profile picture (top-right) → **Settings**.

   ![Step 1 — Open GitHub Settings](./public/assets/github-token-guide/01-open-settings.png)

2. Scroll down the left sidebar and click **Developer settings** (bottom link).

   ![Step 2 — Open Developer settings](./public/assets/github-token-guide/02-developer-settings.png)

3. Expand **Personal access tokens** → select **Fine-grained tokens** → click **Generate new token**.

   ![Step 3 — Select Fine-grained tokens](./public/assets/github-token-guide/03-fine-grained-tokens.png)

4. Give your token a name (e.g., `My portfolio`), set **Expiration** to **No expiration**, and under **Repository access**, select **Only select repositories** → pick **only** your portfolio repository (e.g., `YourUsername/My_personal_portfolio`).

   ![Step 4 — Set No expiration and Only select repositories](./public/assets/github-token-guide/04-expiration-and-repo-access.png)

5. Under **Permissions** → **Repository permissions** → click **+ Add permissions** → choose **Contents** and set **Access: Read and write** *(GitHub automatically adds **Metadata: Read-only** as required)* → click **Generate token**.

   ![Step 5 — Add Contents Read and write permission and Generate token](./public/assets/github-token-guide/05-contents-permissions-generate.png)

6. **Copy the token immediately and save it in Notepad / a safe note** so you can paste it into `.env` and Vercel Environment Variables — GitHub will not display it again.
7. **⚠️ SECURITY WARNING:** Never commit this token to GitHub. Keep it only in `.env` (gitignored) and your Vercel project secrets.

### Adding Token to Environment

Either paste it during `npm run setup` (or save via `npm run setup -- set github-token github_pat_...`), or add it directly to `.env`:

```env
GITHUB_TOKEN=github_pat_...
```

> **Note:** On local development, `.env` defaults `CMS_MODE=local` (writes directly to disk). When deploying on Vercel, set `CMS_MODE=github` and paste the same `GITHUB_TOKEN` into **Vercel → Settings → Environment Variables**.

### Authentication & Usage

- **CMS & Resume Sync:** Powers commits to `src/data/*.yaml` and `src/data/knowledge/resumes_index.json` when `CMS_MODE=github` in production.
- **Revoking/Regenerating:** If your token is ever exposed, open **Developer settings → Fine-grained tokens**, delete or revoke it, generate a new one with `Contents: Read and write`, and update `.env` and Vercel.

---

## 📧 EmailJS Complete Setup Guide

The portfolio sends contact form submissions through the serverless [`/api/contact`](./api/contact.ts) route to EmailJS so your Service ID, Template ID, and key stay server-side.

### 1. Account & Service Setup

1. Go to [EmailJS.com](https://www.emailjs.com/) and create an account.
2. Navigate to **Email Services** and click **Add New Service**.
3. Connect your email provider (e.g., Gmail) and authorize EmailJS to send emails on your behalf.
4. Copy the **Service ID** (this is your `EMAILJS_SERVICE_ID`).

### 2. Environment Variables Setup

Add these three server-side keys to `.env` (and Vercel Environment Variables):

```env
EMAILJS_SERVICE_ID=your_service_id
EMAILJS_TEMPLATE_ID=your_template_id
EMAIL_API_KEY=your_public_key
```
Or set them cleanly from the terminal:
```bash
npm run setup -- set emailjs-service your_service_id
npm run setup -- set emailjs-template your_template_id
npm run setup -- set emailjs-key your_public_key
```
*(Your `EMAIL_API_KEY` is your EmailJS **Public Key** under **Account → API Keys**.)*

### 3. EmailJS Templates

Go to **Email Templates → Create New Template**. Keep the exact variable names sent by `/api/contact`: **`{{name}}`**, **`{{email}}`**, **`{{time}}`**, and **`{{message}}`**.

#### Incoming Contact Email (`Contact Us` — Sent to You)

**Plain Text Version:**
```text
Hello,

You received a new message from {{name}}.

📧 Email: {{email}}
🕒 Time: {{time}}

----------------------------

👤 Name: {{name}}
💬 Message:
{{message}}

----------------------------

Best regards,
Shivansh Vyas
```

**HTML Version (Source Code in EmailJS Editor):**
```html
<div style="font-family: Arial, sans-serif; background: #f6f7fb; padding: 20px;">
  <div style="max-width: 600px; margin: auto; background: #ffffff; padding: 25px; border-radius: 10px;">
    <p>Hello,</p>
    <p>You received a new message from {{name}}.</p>
    <p>📧 Email: {{email}} &nbsp;<br>🕒 Time: {{time}}</p>
    <p>----------------------------</p>
    <p>👤 Name: {{name}} &nbsp;<br>💬 Message:<br>{{message}}</p>
    <p>----------------------------</p>
    <p>Best regards, &nbsp;<br>Shivansh Vyas</p>
  </div>
</div>
```

#### Auto-Reply Template (Sent to the Visitor)

In your EmailJS template editor, open the **Auto-Reply** tab and enable it.

**Plain Text Version:**
```text
Thanks for reaching out 👋
Hi {{name}},

Thank you for contacting us. We've received your message and I will get back to you shortly.

Your message:
{{message}}
We usually respond within 24–72 hours.

Best regards,
Shivansh vyas
```

**HTML Version (Source Code in EmailJS Editor):**
```html
<div style="font-family: Arial, sans-serif; background: #f6f7fb; padding: 20px;">
  <div style="max-width: 600px; margin: auto; background: #ffffff; padding: 25px; border-radius: 10px;">
    <h2 style="color: #4f46e5; margin-bottom: 10px;"><em>Thanks for reaching out </em>👋</h2>
    <p style="font-size: 14px; color: #333;"><em>Hi <strong>{{name}}</strong>,</em></p>
    <p style="font-size: 14px; color: #555;">Thank you for contacting us. We've received your message and I will get back to you shortly.</p>
    <div style="margin-top: 15px; font-size: 14px;">
      <strong>Your message:</strong>
      <div style="background: #f1f5f9; padding: 10px; border-radius: 6px; margin-top: 5px;">{{message}}</div>
    </div>
    <p style="margin-top: 20px; font-size: 14px; color: #555;">We usually respond within <strong>24&ndash;72 hours</strong>.</p>
    <hr style="margin: 20px 0; border: none; border-top: 1px solid #eee;">
    <p style="font-size: 13px; color: #888;">Best regards,<br><strong>Shivansh vyas</strong></p>
  </div>
</div>
```

### 4. Connecting Reply-To & Auto-Reply Routing

1. In your **Contact Us** template settings:
   - Set **To Email** to your own inbox email.
   - Set **Reply To** to `{{email}}` so replying goes straight to the visitor.
2. In your **Auto-Reply** template (linked to the contact template):
   - Set **To Email** to `{{email}}`.
   - Select your connected EmailJS service.
3. Save the template and copy the **Template ID** into `EMAILJS_TEMPLATE_ID`.

### 5. Serverless Delivery (`/api/contact`)
- Contact submissions post from the frontend to `/api/contact`, which forwards requests to the EmailJS REST API using `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, and `EMAIL_API_KEY` from `.env` / Vercel — keeping keys out of browser JS bundles.
- No personal EmailJS credentials are hardcoded; if those env vars are unset, `/api/contact` returns HTTP `503` until configured.

### 6. Security Best Practices

- **Never hardcode API keys** in frontend components — use `.env` and Vercel Environment Variables.
- Under EmailJS **Account → Security**, enable API requests and whitelist your production domain if desired.
- Replace `"Shivansh Vyas"` in the templates with your own name if you forked the portfolio.

### 7. Troubleshooting: `Gmail_API: Invalid grant` (`412` Error)

On the EmailJS free tier (or after a few months / Google password or permission changes), the connected Gmail OAuth grant can expire and cause `/api/contact` (and the CRM Audit Log) to show:

```text
Contact send failed (412): Gmail_API: Invalid grant. Please reconnect your Gmail account
```

**How to fix it:**
1. **Open EmailJS:** Log in to your [EmailJS Dashboard](https://dashboard.emailjs.com/admin) and go to **Email Services**.
2. **Select Gmail:** Click on your connected Gmail service to open its settings.
3. **Reconnect Account:** Click **Disconnect** (if currently linked), then click **Connect Account** and sign back in with your Google account.
4. **Grant Send Permissions:** On the Google permissions popup screen, make sure to check the box for **"Send email on your behalf"**.
5. **Save and Test:** Click **Update Service** (or **Create Service**), and trigger a test email from your app's contact form to confirm the `412` error is gone.

---

## ✨ Advanced Features

| Feature | Description |
|---|---|
| 🗂 **Unified Matrix CMS** | A single, powerful dashboard to manage Portfolio sections and Project entries from a central interface. |
| 🛡️ **Audit Logging System** | Real-time tracking of every action (Fetch, Save, Delete) with a dedicated "Logs" tab for performance and security monitoring. |
| 🏠 **Local-First Sync / GitHub Mode** | Auto-detects local environments to edit local files, or forces direct GitHub Cloud sync in local mode via `CMS_MODE=github`. |
| ☁️ **Cloud Commit Layer** | Production edits are committed directly to GitHub via the Octokit pipeline with SHA-collision protection. |
| 📐 **Dynamic Workspace** | Fully resizable and maximizable dashboard with persistent layouts stored in your local session. |
| 🚦 **Environment Awareness** | Automatically switches between Local and Cloud modes based on hostname detection, with a manual override toggle. |
| ↩️ **Dual-Layered Undo System** | Features `CRM Undo` (session edit restoration) and `Git Revert Commit` (one-click Git rollback to previous commit). |
| ⚡ **60 FPS Memoized Sidebar** | Isolated sidebar rendering via `React.memo` that prevents re-render lag on keystrokes and defaults all accordions to closed to prevent overlapping. |
| 🧶 **Edge Rope Lights** | Premium viewport-framing animated lighting effect with theme-aware color shifting and glow. |

### ↩️ Dual-Layered Undo System
To ensure bulletproof editing protection, the CMS includes two separate, highly accessible Undo mechanisms:
1. **`CRM Undo` (Real-Time Editor Session Reversal)**: Reverses the last action or field deletion performed inside the active session instantly without needing a reload.
2. **`Git Revert Commit` (Commit History Rollback)**: Restores the preview/live state back to the previous stable Git commit in history. Commits are fetched in the background dynamically matching the active tab.

### ⚡ Left Sidebar Memoization & 60 FPS Rendering
The CMS Left Sidebar Navigation has been architected for extreme responsiveness:
* **Render Isolation**: Utilizing React memoized functional components (`ModuleNavigation`, `SectionGroupAccordion`, and `MobileSectionSelector`) to completely prevent sidebar rendering cycles on character inputs inside the editor workspace.
* **Layout Optimization**: Accordion items default to collapsed (closed) on mount to minimize active DOM size. Closed sections are completely unmounted rather than hidden, eliminating browser layout overlaps and transition lag.

### 🛡️ Cryptographic Password Verification & HMAC Session Auth
Authentication inside [auth.ts](file:///c:/Users/DELL/Desktop/my_portfolio/shivansh-ai-forge/api/auth.ts) and [security.ts](file:///c:/Users/DELL/Desktop/my_portfolio/shivansh-ai-forge/api/_lib/security.ts) keeps credentials strictly server-side:
- **Hashed Verification (`crypto.timingSafeEqual`):** Supports `ADMIN_PASSWORD_HASH` (`scrypt:<salt>:<hex>` or `sha256:<hex>`) and hashes `ADMIN_PASSWORD` via `SHA-256` before constant-time comparison. Passwords are never bundled into browser JS or stored in `sessionStorage`.
- **Signed Session Tokens:** Returns an `HMAC-SHA256` signed token (`base64url(payload).hex(sig)`) signed with `AUTH_SECRET`, stored as `adminAuthToken` in `sessionStorage` and verified via `Authorization: Bearer <token>` on `/api/cms-save`, `/api/resumes`, `/api/save-blog`, and `/api/delete-blog`.
- **Optional Admin Username Validation & Trimming:** Password-only login remains compatible when `ADMIN_USERNAME` is configured, with automatic whitespace/CRLF trimming across env vars.

### 🛡️ Real-Time Code Validation & Advanced Audit Logging
To facilitate quick debugging and ensure data integrity:
- **Immediate Paste/Edit Analysis:** The project raw JSON code editor automatically validates input on-the-fly during pasting or when clicking out of the field (blur).
- **Zod Validation Failure Highlighting:** Logs validation failures with details of the specific fields that failed validation (e.g. missing required fields or formatting mismatches), displaying them in an interactive validation panel.
- **Syntax Error Code Snippet Viewer:** If a JSON syntax error occurs, the Audit Logs panel highlights the exact syntax error message alongside a scrollable formatted view of the corrupted JSON code snippet for quick correction.

### 📸 Direct Cloudinary Media Pipeline
The drag-and-drop media framework inside the dashboard uses a seamless, zero-backend integration directly with Cloudinary:
- **Direct Cloud Uploads:** Media is uploaded straight from the browser to your Cloudinary database, avoiding the 100MB GitHub repository limit and keeping your Git history clean.
- **Interactive Cropper:** Features a built-in React Easy Crop integration, allowing admins to instantly crop profile pictures and thumbnails before uploading.
- **Dynamic Field Management:** Uploading automatically generates and populates the `Secure URL`, `Public ID`, and `Resource Type` within the CMS, completely abstracting URL management from the user.

---

## 📁 Project Structure

```
📦 shivansh-ai-forge
┣ 📂 api/                          # Vercel serverless API routes & core helpers
┃ ┣ 📂 _lib/                       → security.ts (scrypt/HMAC), config.ts, cms-core.ts, blog-core.ts
┃ ┣ 📜 auth.ts                     → Hashed password login & HMAC session issuance
┃ ┣ 📜 chat.ts                     → Server-side RAG assistant (/api/chat)
┃ ┣ 📜 resumes.ts                  → Automated resume chunking, embeddings & deletion
┃ ┣ 📜 cms-load.ts / cms-save.ts   → YAML read/write (Local FS or GitHub commit)
┃ ┗ 📜 cms-history.ts              → Git commit history lookup
┣ 📂 src/
┃ ┣ 📂 components/cms/             → Unified Admin Dashboard, ResumesRagAdmin & Schema forms
┃ ┣ 📂 data/                       → portfolio.yaml, projects.yaml, blog.yaml, knowledge/resumes_index.json
┃ ┣ 📂 context/CMSContext.tsx      → Central state, preview buffer, undo/redo & Audit Logs
┃ ┗ 📂 config/env.ts               → Strictly allowlisted public frontend env lookup
┣ 📂 docs/                         → system-behavior.md architecture reference
┗ 📂 scripts/                      → setup-env.mjs (.env wizard), should-deploy.sh & seed-matrix.cjs
```

---

## 🎨 Design Studio, Theme Presets & Animation System

Every visual preset, section layout, WebGL shader, cursor trail, and intro animation can be switched live inside **CRM Matrix (`Ctrl + L` / `/admin`) → Settings → Design Studio** or configured via `src/data/portfolio.yaml` (`settings`):

### 1. Nine Theme Presets & Live Auto-Swap Rotation
Switch manually or enable **Auto-Swap All Themes** (`themeAutoSwapEnabled`, `themeAutoSwapDays`, `themeAutoSwapAnchor`) to automatically rotate the live website across all **9 themes** without rebuilding (`1`–`365` days; quick presets `1d`, `3d`, `7d`, `14d`, `30d`), with live 1-second remaining countdown, `Started / Last Swap` and `Next Exact Swap` timestamps, cycle progress bar, **Reset Timer**, and **Next Theme Now**:

| Preset ID | Name | Palette & Signature Style | Typography |
|---|---|---|---|
| `editorial` | **Clean Craft** | Balanced neutral ink (`#0B0C0E` / `#FBFBF9`) + Emerald (`#10B981`) | `Plus Jakarta Sans · Inter` |
| `hand-drawn` | **Hand-Drawn Sketchbook** | Warm dotted paper (`#FDFBF7`), Marker Red (`#FF4D4D`), wobbly hand-inked borders & subtle hover tilt | `Kalam · Patrick Hand` |
| `print-editorial` | **Warm Print Editorial** | Bone (`#E7E2D8`) / Espresso (`#241A12`) + Crimson (`#EF463C`) 0px Swiss grid | `Anton · Martian Mono` |
| `observatory` | **Observatory & Sand** | Deep Navy (`#0B2030`) / Warm Sand (`#EFDFC5`) + Coral (`#C64A32`) | `Archivo · IBM Plex Mono` |
| `kilnwave` | **Kilnwave Void** | Near-black (`#0A0A0A`), 0px hairlines & Indigo (`#6366F1`) | `Inter 300 · JetBrains Mono` |
| `neobrutal` | **Neo-Brutalist Yellow** | Yellow (`#FFE17C`), Sage (`#B7C6C2`), 2px ink borders & hard press shadows | `Space Grotesk` |
| `softly` | **Softly Analog Wellness** | Alabaster (`#FDFCF8`), Sage & Peach Coral (`#FFB7B2`) rounded pills | `Outfit · Reenie Beanie` |
| `obsidian-lime` | **Obsidian & Lime Glass** | Obsidian (`#0C0C0C`) grid canvas, 16px glass blur & Neon Lime (`#CCFF00`) | `Space Grotesk · JetBrains Mono` |
| `super-editorial` | **Luxury Geometric Press** | Ivory (`#FDF8F3`), Charcoal (`#262626`), Dusty Rose (`#E4A4BD`), desktop hover color reveal (always color on mobile) | `League Spartan` |

### 2. Intro Curtain Greeting (`IntroTransition`)
* Plays once per session before sliding upward cleanly to reveal the Hero (`introEnabled`, `introDuration` `1.2s–2.4s`).
* Supports customizable greeting (`introPrimaryText`, `introSubtitle`, `introTagline`) and schema styles (`namaste`, `pulse`, `academic`, `terminal`, `minimal`, `creative`), with a **Play Preview** button inside CRM Matrix and automatic `prefers-reduced-motion` simplification.

### 3. Section Layout & Interactive Motion Modes
* **Hero Layout (`heroLayout`):**
  * `editorial` — Type-first asymmetric split
  * `blob-reveal` — Organic cubic-Bezier cursor-masked dual-portrait reveal (`BlobPortraitHero`, customizable `heroSecondaryImage`)
  * `poster-parallax` — Framed scroll-depth portrait poster
* **Projects Showcase (`projectsLayout`):**
  * `grid` — Structured 2-column showcase
  * `stacking-cards` — Sticky layered card deck on desktop
  * `horizontal-rail` — Lateral scroll strip
* **About Section (`aboutLayout`):**
  * `editorial` — Split narrative & proof points
  * `clip-manifesto` — Scroll-triggered clip-path statement reveal
* **Experience & Education Timeline (`timelineLayout`):**
  * `rows` — Chronological ledger rows
  * `dock-magnifier` — macOS-style interactive magnifying dock (`DockTimeline`)
  * `observatory-starfield` — Orbital milestone canvas (`PhyllotaxisStarCanvas`)
* **3D Interactive Tech Sphere (`TechSphere`):** React Three Fiber / Three.js interactive sphere whose colors adapt live to the active Design Studio preset and dark/light surface.

### 4. WebGL Shaders, Cursor FX & Micro-Interactions (`EffectsStage`)
* **Hero Background FX (`heroBackgroundEffect`):** `none`, `liquid-ether` (fluid WebGL shader), `lightning` (plasma electric arc), `tubes` (3D neon splines), `contour` (2D wave isolines), or `kilnwave-ribbons` (additive sine shader bands).
* **Cursor Trail (`cursorEffect`):** `none` (native cursor) or `ribbons` (trailing ink ribbon stroke).
* **Film Grain & Intensity (`filmGrainEnabled`, `effectIntensity` `0.15–1.0`):** Subtle fractal noise film grain, global shader intensity slider, and Lenis smooth scrolling (`smoothScrollEnabled`), all guarded by error boundaries and `prefers-reduced-motion` safety.
* **Text Hover Interaction:** `textHoverColors`, `textTransitionSpeed`, `textAnimationSpeed`, and `textGlowIntensity` for animated multi-color hover glows.
* **Edge Rope Lights:** `ropeLightColors*`, `sharpLightColors*`, speed, thickness, and glow intensity for dark/light viewport frame lighting.

---

## ⚙️ Setup & Configuration

This project features a centralized, robust configuration architecture that manages the repository connection, deployment pipelines, communications, and uploader media settings under a strict fallback priority.

### 1️⃣ Environment Variables

Create a `.env` file in the project root (never commit it). Below are all required and optional parameters:

| Variable | Description | Requirement | Example |
| :--- | :--- | :--- | :--- |
| **`ADMIN_USERNAME`** | Admin login username | Optional (Default: `admin`) | `admin` |
| **`ADMIN_PASSWORD_HASH`** | Salted `scrypt:<salt>:<hex>` (or `sha256:<hex>`) admin password hash | **Recommended** (Local & Prod) | `scrypt:<salt>:<hex>` |
| **`ADMIN_PASSWORD`** | Plaintext fallback password (used only when `ADMIN_PASSWORD_HASH` is unset) | **Required** if no hash | `your_secure_password` |
| **`AUTH_SECRET`** | Random secret (64-char hex) for signing HMAC-SHA256 admin session tokens | **Required** (Production) | `<64-char-hex>` |
| **`AI_API_KEY`** | Universal server-only AI API key for `/api/chat` RAG (Groq, OpenRouter, Gemini, xAI, OpenAI, etc.) | **Required** (AI Chat/RAG) | `gsk_...` |
| **`AI_MODEL`** | Default chat model used by `/api/chat` | **Recommended** | `llama-3.1-8b-instant` |
| **`AI_BASE_URL`** | Optional OpenAI-compatible provider base URL *(auto-detected from key prefix when omitted)* | Optional | `https://api.groq.com/openai/v1` |
| **`GITHUB_TOKEN`** | Fine-grained GitHub PAT (`Contents: Read and write` on portfolio repo) for live CMS commits | **Required** (Production) | `github_pat_...` |
| **`CMS_MODE`** | `local` writes YAML/JSON on disk (default in `.env`); `github` commits via GitHub API | **Auto-default (`local`)** | `local` / `github` |
| **`GITHUB_OWNER`** | Auto-filled from cloned `git remote` by `npm run setup` | **Auto-detected** | `Shivanshvyas1729` |
| **`GITHUB_REPO`** | Auto-filled from cloned `git remote` by `npm run setup` | **Auto-detected** | `My_personal_portfolio` |
| **`GITHUB_BRANCH`** | Auto-filled active git branch by `npm run setup` | Optional (Default: `main`) | `main` |
| **`EMAILJS_SERVICE_ID`** | Service ID used by `/api/contact` | Optional (Contact Form) | `service_...` |
| **`EMAILJS_TEMPLATE_ID`** | Template ID used by `/api/contact` | Optional (Contact Form) | `template_...` |
| **`EMAIL_API_KEY`** | Public Key used by `/api/contact` | Optional (Contact Form) | `your_public_key` |
| **`VITE_CLOUDINARY_CLOUD_NAME`** | Cloudinary Cloud Name for frontend media uploads | Optional (Media Uploads) | `your_cloud_name` |
| **`VITE_CLOUDINARY_UPLOAD_PRESET`** | Unsigned Upload Preset for frontend media uploads | Optional (Media Uploads) | `your_preset` |

Generate `.env` automatically with:
```bash
npm run setup
```
Or generate `ADMIN_PASSWORD_HASH` and `AUTH_SECRET` manually with Node.js:
```bash
# Generate salted scrypt password hash:
node -e "const c=require('crypto'),s=c.randomBytes(16).toString('hex');console.log('scrypt:'+s+':'+c.scryptSync('YOUR_PASSWORD',s,64).toString('hex'))"

# Generate 64-char hex AUTH_SECRET:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

### 2️⃣ Centralized YAML Configuration

As an alternative to environment variables, you can place a YAML file in the root directory to store repository metadata. The configuration service automatically searches for and parses the following files in priority order:
- `config.yaml`
- `app.yaml`
- `site.yaml`
- `cms.yaml`
- `deployment.yaml`
- `github.yaml`

**YAML Configuration Example (`config.yaml`):**
```yaml
github:
  owner: "your_github_username"
  repo: "your_repository_name"
  branch: "main"
```

---

### 3️⃣ Priority Hierarchy

To eliminate hardcoded values and failure points, repository resolution uses a 4-tier hierarchy:
1. **Tier 1 (.env / Env Vars)**: Reads `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_BRANCH` directly from `.env` or Vercel Env Vars.
2. **Tier 2 (Platform Git Variables)**: Automatically reads `VERCEL_GIT_REPO_OWNER` / `VERCEL_GIT_REPO_SLUG` (or Netlify/GitHub Actions vars) when deployed from a fork.
3. **Tier 3 (Local Git Metadata)**: Automatically detects `git remote get-url origin` and active branch locally.
4. **Tier 4 (Project YAML files)**: Falls back to `config.yaml` when no env or git metadata is present.

---

### 4️⃣ Local Development Setup

To start developing locally:

1. Clone your repository:
   ```bash
   git clone https://github.com/your_username/your_repository.git
   cd shivansh-ai-forge
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure `.env` in one step with the terminal wizard:
   ```bash
   npm run setup
   ```
   *(Or copy `.env.example` to `.env` manually.)*
4. Spin up the local development server:
   ```bash
   npm run dev
   ```
   *The CMS automatically runs in Local Filesystem mode, saving changes directly to your local YAML data files.*

---

### 5️⃣ Vercel Production Deployment
1. Import your forked repository into **Vercel**.
2. Under **Project Settings** ➜ **Environment Variables**, configure:
   - `GITHUB_OWNER` & `GITHUB_REPO` (plus optional `GITHUB_BRANCH=main`) — **Required for forks** so live CMS saves commit to your repository instead of `config.yaml` defaults.
   - `GITHUB_TOKEN` — **Required** for live CMS/resume commits (classic PAT with `repo` scope).
   - `ADMIN_USERNAME` + `ADMIN_PASSWORD_HASH` (or `ADMIN_PASSWORD`) — **Required** for `/admin` access.
   - `AUTH_SECRET` — **Required** (64-char random hex).
   - `AI_API_KEY` + `AI_MODEL` (plus optional `AI_BASE_URL` if not auto-detected) — **Required** for `/api/chat` RAG.
   - `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAIL_API_KEY` — Optional contact form delivery.
   - `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET` — Optional media uploads.
   - *Make sure no secrets use a `VITE_` prefix (only `VITE_CLOUDINARY_*` belongs in client bundles).*
3. Set the **Build Command** to `npm run build` and **Output Directory** to `dist`.
4. Deploy!

---

### 6️⃣ CMS Setup & Verification

Once deployed, you can verify your configuration:
1. Visit your live site (e.g. `https://yourdomain.com`).
2. Navigate to **`/admin`** or press **`Ctrl + L`** to open the login modal.
3. Enter your admin password (verified server-side against `ADMIN_PASSWORD_HASH` / `ADMIN_PASSWORD`).
4. The dashboard will mount and display your dynamic sync status (e.g. `☁️ GitHub Cloud`) and repository details at the top right, proving the dynamic resolution works!

---

## 🛠 Troubleshooting

### "Update Section" Not Persisting
- **Check Audit Logs**: Open the "Logs" tab in the CMS. It will show the exact failure (e.g., "Conflict Detected" or "Path Access Denied").
- **Local Mode**: Ensure you are running on `localhost:8080` (or your configured port). Writing to the local filesystem only works when the development server is active.
- **GitHub Mode**: Verify your `GITHUB_TOKEN` has `Contents: Read/Write` permissions for the repository.

### Hydration Mismatch Warnings
- The CMS uses a hydration-safe initialization pattern in `CMSContext.tsx`. If you see warnings, ensure you haven't manually modified state initialization outside of `useEffect`.

---

## 🔒 Security Posture
- **Path Isolation**: The CMS is strictly locked to `src/data/`. Any attempt to write outside this directory is blocked by the backend core.
- **Atomic Writes**: Local saves use a `.tmp` and `.bak` rotation logic to prevent data corruption during power loss or server resets.
- **SHA Verification**: Every GitHub commit verifies the latest SHA to prevent overwriting changes made by other team members.
