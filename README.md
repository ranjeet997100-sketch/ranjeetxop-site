# HR Outreach Workspace (`ranjeetxop.in`)

A private, PIN-protected Next.js (App Router) + TypeScript + Tailwind CSS web application for managing HR outreach spreadsheets, tailoring resumes with Gemini (`@google/genai`), generating tailored HR emails, and sending applications with PDF attachments via Gmail SMTP on Vercel Hobby.

## Key Features

- **PIN Passcode Gate (`/`)**: Protects both the workspace UI and all `/api/*` endpoints using an HTTP-only HMAC-signed session cookie verified against `ADMIN_ACCESS_PIN`.
- **Excel Contact Manager**: Imports `sent_job_applications_hr_contacts.xlsx` (Sheet 1: `Sent HR Contacts` with `S.No.`, `Company Name`, `HR Email`, `Corporate Office Location`; Sheet 2: `Summary` metrics), detects duplicate emails case-insensitively, supports search, location/category/status filter chips, inline `Role` and `Category` editing, and exports updated `.xlsx` trackers in the exact same 2-sheet schema.
- **Gemini Resume Tailoring (`/api/tailor-resume`)**: Accepts pasted or `.txt`/`.docx` resume text plus a JD snippet and generates ATS-friendly headline tweaks, prioritized skills, fact-preserving rewritten bullets, and a keyword gap checklist without fabricating experience.
- **Gemini HR Email Generator (`/api/generate-email`)**: Drafts `Formal`, `Concise`, or `Follow-up` HR emails using selected contact details and tailored resume notes with live Subject + Body editing.
- **Gmail SMTP Sender (`/api/send-email`)**: Sends emails with optional per-company PDF resume attachments (up to 4 MB) via `nodemailer` and updates live status (`Draft`, `Sending`, `Sent`, `Failed`) with timestamps.

## Environment Variables

Copy `.env.example` to `.env.local` for local development and set the same variables in Vercel Project Settings → Environment Variables:

```env
GEMINI_API_KEY=
GMAIL_USER=ranjeet997100@gmail.com
GMAIL_APP_PASSWORD=
ADMIN_ACCESS_PIN=
```

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npx tsc --noEmit
npm run build
```

## Vercel Hobby Deployment

1. Push this repository to GitHub (`.env*` and `*.xlsx` are excluded by `.gitignore`).
2. Import the repository into Vercel (do **not** enable static export; Next.js server API routes are required).
3. Configure `GEMINI_API_KEY`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, and `ADMIN_ACCESS_PIN` in Vercel Environment Variables.
4. Attach `ranjeetxop.in` under Project Settings → Domains.
