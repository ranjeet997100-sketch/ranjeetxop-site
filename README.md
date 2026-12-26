# HR Outreach Workspace (`ranjeetxop.in`)

A public-ready Next.js (App Router) + TypeScript + Tailwind CSS web application for managing HR outreach spreadsheets, auto-generating format-preserving company-specific tailored resumes with Gemini (`@google/genai`), drafting HR outreach emails, and sending directly from each user's own Gmail account on Vercel Hobby.

## Key Features

- **Open Public Workspace (`/`)**: Immediately opens the HR Outreach Workspace with pre-loaded HR contacts from `public/data/sent_job_applications_hr_contacts.xlsx` (Sheet 1: `Sent HR Contacts`; Sheet 2: `Summary` metrics). Users can also upload custom `.xlsx`/`.csv` lists (replace or append) and export updated spreadsheets.
- **PDF, DOCX & TXT Resume Parsing (`/api/parse-resume`)**: Extracts text server-side from `.pdf` (via `unpdf`), `.docx` (via `mammoth`), and `.txt` files.
- **Auto-Generate Format-Preserving Company Resumes (`/api/tailor-resume`)**: Automatically pulls target `Company Name`, `Role`, and `Category` from selected contact row(s) or all filtered contacts, highlights only safe transferable skills without fabricating experience or changing dates/degrees, saves `<CompanyName>_Resume.docx` / `<CompanyName>_Resume.pdf` in browser IndexedDB (with individual download and `.zip` batch export via `jszip`), and auto-attaches matching company resumes in the Email Composer.
- **Per-User Gmail Connection (`/api/verify-gmail` & `/api/send-email`)**: Each user can connect their own Gmail address and 16-character Google App Password (stored strictly in browser `sessionStorage` and sent over HTTPS—never stored in a shared database or logged), verify via `nodemailer` `transporter.verify()`, and send emails with auto-attached tailored resumes. Server env vars (`GMAIL_USER`, `GMAIL_APP_PASSWORD`) act strictly as an optional fallback.

## Environment Variables

Copy `.env.example` to `.env.local` and configure in Vercel Project Settings → Environment Variables:

```env
GEMINI_API_KEY=
GMAIL_USER=ranjeet997100@gmail.com
GMAIL_APP_PASSWORD=
ADMIN_ACCESS_PIN=
```

## Local Development & Verification

```bash
npm install
npx tsc --noEmit
npm run build
npm run dev
```

## Vercel Hobby Deployment

1. Push to GitHub (`public/data/sent_job_applications_hr_contacts.xlsx` is tracked via `.gitignore` exception while other `*.xlsx` files and `.env*` remain ignored).
2. Import into Vercel (do **not** set `output: 'export'`; server API routes are required).
3. Set `GEMINI_API_KEY` (and optional fallback `GMAIL_USER` / `GMAIL_APP_PASSWORD`) in Vercel Environment Variables.
4. Attach `ranjeetxop.in` under Project Settings → Domains.
