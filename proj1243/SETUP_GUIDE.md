# Student Services System — Setup Guide
### Updated February 2026

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Create a Supabase Project](#2-create-a-supabase-project)
3. [Run the Database Schema](#3-run-the-database-schema)
4. [Configure the Storage Bucket](#4-configure-the-storage-bucket)
5. [Connect the App to Supabase](#5-connect-the-app-to-supabase)
6. [Configure Auth Settings](#6-configure-auth-settings)
7. [Create the First Admin Account](#7-create-the-first-admin-account)
8. [Serve the App Locally](#8-serve-the-app-locally)
9. [Deploy to a Live Host (Optional)](#9-deploy-to-a-live-host-optional)
10. [Project File Reference](#10-project-file-reference)

---

## 1. Prerequisites

You do **not** need Node.js, a build tool, or a backend server. Everything runs in the browser.

| Requirement | Version / Notes |
|---|---|
| Any modern browser | Chrome 120+, Edge 120+, Firefox 121+, Safari 17+ |
| A Supabase account | Free tier is enough — [supabase.com](https://supabase.com) |
| A local static file server **or** any web host | See [Step 8](#8-serve-the-app-locally) |

> **Why a server?** Opening `index.html` directly as a `file://` URL blocks ES Modules (`import`/`export`). You need at least a simple HTTP server.

---

## 2. Create a Supabase Project

1. Go to [https://supabase.com](https://supabase.com) and sign in (or create a free account).
2. Click **New project**.
3. Fill in:
   - **Organization** — your personal org or create a new one
   - **Project name** — e.g., `student-services`
   - **Database password** — pick a strong password and save it somewhere safe
   - **Region** — choose the region closest to your users
4. Click **Create new project** and wait ~2 minutes for provisioning.
5. Once ready, go to **Project Settings → API** (left sidebar).
6. Copy two values — you will need them in Step 5:
   - **Project URL** — looks like `https://abcdefghijkl.supabase.co`
   - **anon / public key** — the long JWT string under "Project API keys"

---

## 3. Run the Database Schema

1. In your Supabase dashboard, click **SQL Editor** in the left sidebar.
2. Click **New query**.
3. Open the file `supabase-schema.sql` from this project folder.
4. Copy the **entire contents** and paste it into the SQL Editor.
5. Click **Run** (or press `Ctrl + Enter` / `Cmd + Enter`).
6. You should see `Success. No rows returned` at the bottom — this is correct.

> **What it creates:**
> - Tables: `user_profiles`, `categories`, `response_templates`, `appointment_slots`, `requests`, `audit_logs`
> - A trigger that auto-creates a `user_profiles` row whenever someone registers
> - A trigger that auto-updates `updated_at` on every request change
> - A trigger that logs status changes to `audit_logs`
> - Row Level Security (RLS) policies for every table
> - Default seed data: 8 categories + 1 starter response template

---

## 4. Configure the Storage Bucket

File attachments are stored in Supabase Storage. You need to create the bucket manually.

1. In your Supabase dashboard, click **Storage** in the left sidebar.
2. Click **New bucket**.
3. Set:
   - **Name:** `request-attachments` *(must be exact)*
   - **Public bucket:** leave **OFF** (files are served via signed URLs)
4. Click **Save**.

### 4a. Add Storage Policies

1. Click on the `request-attachments` bucket.
2. Click the **Policies** tab.
3. Click **New policy → For full customization**.

**Policy 1 — Upload (INSERT):**
```
Policy name:   Authenticated users upload to own folder
Allowed operation: INSERT
Target roles:  authenticated
USING expression: (leave blank)
WITH CHECK expression:
  bucket_id = 'request-attachments'
  AND (storage.foldername(name))[1] = auth.uid()::text
```

**Policy 2 — Download (SELECT):**
```
Policy name:   Users read own files, admins read all
Allowed operation: SELECT
Target roles:  authenticated
USING expression:
  bucket_id = 'request-attachments'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  )
```

4. Save both policies.

---

## 5. Connect the App to Supabase

1. Open the file `js/supabase-config.js` in your code editor.
2. Replace the two placeholder values with your credentials from Step 2:

```js
// BEFORE
const SUPABASE_URL  = 'https://YOUR_PROJECT_ID.supabase.co';
const SUPABASE_ANON_KEY = 'YOUR_ANON_PUBLIC_KEY';

// AFTER (example)
const SUPABASE_URL  = 'https://abcdefghijkl.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...';
```

3. Save the file.

> **Security note:** The `anon` key is safe to expose in browser code. It is intentionally public — Supabase's Row Level Security policies control what each user can actually read or write.

---

## 6. Configure Auth Settings

Supabase Auth needs a small tweak so the password-reset link works.

1. In your dashboard go to **Authentication → URL Configuration**.
2. Under **Site URL**, enter the URL where your app is hosted.
   - Local example: `http://localhost:5500`
   - Live example: `https://yourdomain.com`
3. Under **Redirect URLs**, click **Add URL** and add:
   - `http://localhost:5500/reset-password.html` *(for local dev)*
   - `https://yourdomain.com/reset-password.html` *(for production)*
4. Click **Save**.

### 6a. Disable Email Confirmation (Recommended for quick setup)

This app is built so users are logged in immediately after registering — no email confirmation step.

1. Go to **Authentication → Providers → Email**.
2. Turn **OFF** "Confirm email".
3. Click **Save**.

> You can re-enable this later for a production rollout if you want to verify student email addresses.

---

## 7. Create the First Admin Account

There is no admin self-registration — admin accounts must be promoted manually.

1. Go to your running app and register a new account normally via the landing page.
2. In your Supabase dashboard, go to **Table Editor → user_profiles**.
3. Find the row with your email address.
4. Click the row to edit it.
5. Change the `role` column from `student` to `admin`.
6. Click **Save**.
7. Sign out and sign back in at `admin.html`.

> From this point on, you can promote other admins directly from the **Admin Portal → Settings → Admin Accounts** page — no need to touch the database.

---

## 8. Serve the App Locally

You cannot open `index.html` directly in a browser as a `file://` URL because ES Modules are blocked. Use any of the options below.

### Option A — VS Code Live Server (Recommended)
1. Install the [Live Server extension](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer) in VS Code.
2. Right-click `index.html` in the Explorer panel.
3. Select **Open with Live Server**.
4. The app opens at `http://127.0.0.1:5500`.

### Option B — Python (no install required on macOS/Linux)
```bash
# Python 3
cd path/to/proj1243
python -m http.server 5500
# Open http://localhost:5500
```

### Option C — Node.js `serve`
```bash
npm install -g serve
cd path/to/proj1243
serve .
# Open http://localhost:3000
```

### Option D — Node.js `http-server`
```bash
npm install -g http-server
cd path/to/proj1243
http-server . -p 5500
# Open http://localhost:5500
```

---

## 9. Deploy to a Live Host (Optional)

Since the project is 100% static (HTML + CSS + JS), any static host works.

### Netlify (Free tier — drag and drop)
1. Go to [https://netlify.com](https://netlify.com) and sign in.
2. On the dashboard click **Add new site → Deploy manually**.
3. Drag the entire `proj1243` folder onto the upload area.
4. Netlify gives you a URL like `https://random-name.netlify.app`.
5. Go back to **Supabase → Auth → URL Configuration** and update your Site URL and redirect URL to the Netlify URL.

### GitHub Pages
1. Push the project folder to a GitHub repository.
2. Go to the repo **Settings → Pages**.
3. Under "Build and deployment" select **Deploy from a branch → main → / (root)**.
4. Your site will be live at `https://yourusername.github.io/your-repo-name/`.
5. Update Supabase Auth redirect URLs accordingly.

### Cloudflare Pages (Recommended for demos)

Cloudflare Pages is free, deploys in seconds, and gives you a `*.pages.dev` URL instantly. There are two approaches — pick whichever fits you.

#### Option A — Deploy via Wrangler CLI (no GitHub needed)

1. **Install the Wrangler CLI** (requires Node.js):
   ```bash
   npm install -g wrangler
   ```

2. **Log in** (opens a browser window):
   ```bash
   wrangler login
   ```

3. **Deploy from the project folder:**
   ```bash
   cd path/to/proj1243
   wrangler pages deploy . --project-name student-services
   ```

4. Wrangler uploads the files and prints a URL like:
   `https://student-services.pages.dev`

5. To deploy future changes, run the same command again — it creates a new deployment linked to the same project.

#### Option B — Deploy via GitHub (recommended for ongoing use)

1. Push the project folder to a GitHub repository:
   ```bash
   cd path/to/proj1243
   git init
   git add .
   git commit -m "Initial commit"
   # Create a repo on github.com, then:
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
   git push -u origin main
   ```

2. Go to [https://pages.cloudflare.com](https://pages.cloudflare.com) and sign in (or create a free account).

3. Click **Create a project → Connect to Git**.

4. Authorise Cloudflare to access your GitHub account, then select your repository.

5. On the configuration screen:
   | Setting | Value |
   |---|---|
   | Project name | e.g. `student-services` |
   | Production branch | `main` |
   | Framework preset | None |
   | Build command | *(leave blank)* |
   | Build output directory | `/` |

6. Click **Save and Deploy**. Done — every future `git push` auto-deploys.

#### After deploying — update Supabase

Once you have your Cloudflare URL (e.g. `https://student-services.pages.dev`):

1. Go to your Supabase dashboard → **Authentication → URL Configuration**.
2. Update **Site URL** to your Cloudflare Pages URL:
   `https://student-services.pages.dev`
3. Under **Redirect URLs**, add:
   `https://student-services.pages.dev/reset-password.html`
4. Click **Save**.

> **Note:** A `_headers` file is already included in this project — it adds security headers to every page served by Cloudflare Pages.

---

## 10. Project File Reference

```
proj1243/
│
├── index.html                  Landing page + Login / Register / Forgot Password modals
├── reset-password.html         Password reset page (linked from email)
│
├── dashboard.html              Student — My Requests list
├── create-request.html         Student — Submit new request
├── view-request.html           Student — View / edit / delete a single request
│
├── admin.html                  Admin login page
├── admin-dashboard.html        Admin — Stats, charts, recent requests
├── admin-requests.html         Admin — Full requests inbox with filters & bulk actions
├── admin-request-detail.html   Admin — Handle a single request, add note, audit log
├── admin-settings.html         Admin — Categories, templates, slots, admin accounts
│
├── supabase-schema.sql         Full PostgreSQL schema (run once in Supabase SQL Editor)
├── _headers                    Cloudflare Pages — security headers for every page
│
├── css/
│   ├── styles.css              Global design system (variables, buttons, forms, layout)
│   ├── landing.css             Landing page + auth modal styles
│   └── admin.css               Admin portal specific styles
│
└── js/
    ├── supabase-config.js      ← PUT YOUR CREDENTIALS HERE
    ├── utils.js                Shared utilities (formatDate, statusBadge, showToast…)
    ├── auth.js                 Login / Register / Forgot Password logic
    ├── landing.js              Landing page wiring
    ├── reset-password.js       Password reset token handler
    ├── dashboard.js            Student dashboard data + pagination
    ├── create-request.js       Create / draft request + file upload
    ├── view-request.js         View / edit / soft-delete request
    ├── admin-login.js          Admin auth + role verification
    ├── admin-dashboard.js      Admin stats + Chart.js charts
    ├── admin-requests.js       Admin inbox filter / sort / bulk update / CSV export
    ├── admin-request-detail.js Admin handle request + audit log + delete
    └── admin-settings.js       Categories / templates / slots / admin accounts CRUD
```

---

## Quick Checklist

- [ ] Supabase project created
- [ ] `supabase-schema.sql` executed successfully in SQL Editor
- [ ] `request-attachments` storage bucket created with upload + download policies
- [ ] `js/supabase-config.js` updated with real URL and anon key
- [ ] Auth → Email confirmation disabled (optional but recommended)
- [ ] Auth → Site URL and redirect URL set to your domain
- [ ] First admin account promoted in `user_profiles` table
- [ ] App served via HTTP server (not `file://`) **or** deployed to Cloudflare Pages
- [ ] *(If deployed)* Supabase Site URL and redirect URL updated to Cloudflare Pages URL

---

*Student Services System — Built with Vanilla HTML/CSS/JS + Supabase*
