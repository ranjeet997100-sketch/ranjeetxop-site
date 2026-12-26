# HR Outreach Workspace (`ranjeetxop.in`)

A PIN-protected Next.js (App Router) + TypeScript + Tailwind CSS application for managing HR outreach spreadsheets, auto-generating format-preserving company-specific tailored resumes with Gemini (`@google/genai`), drafting HR emails, and sending directly via Google OAuth (`gmail.send`) on Vercel Hobby.

## Key Features

- **PIN Gate & Privacy**: Protected behind `ADMIN_ACCESS_PIN` using an HMAC-SHA256 HTTP-only cookie (`src/lib/auth.ts`). All HR emails are masked across the entire UI (`h***h@companyname.com`), while `/privacy` stays publicly accessible for Google OAuth verification.
- **Pre-Loaded Excel Contact Manager**: Auto-loads `public/data/sent_job_applications_hr_contacts.xlsx` (`Sent HR Contacts` + `Summary` metrics) with search, filter chips, duplicate detection, inline `Role`/`Category` editing, multi-row selection, custom upload/append, and Excel export.
- **Instant-Save Format-Preserving Resume Tailor**: Parses `.pdf` (`unpdf`), `.docx` (`mammoth`), and `.txt` resumes; pulls target companies directly from selected Contact Manager rows; saves each generated `<CompanyName>_Resume.pdf`/`.docx` immediately to IndexedDB with per-company timeout + retry handling and `.zip` batch export (`jszip`).
- **One-Click Google OAuth (`next-auth`)**: Connects each user's Gmail with `https://www.googleapis.com/auth/gmail.send`, auto-refreshes expired tokens in the encrypted JWT, and sends RFC 2822 MIME emails with base64-encoded `.pdf`/`.docx` attachments via the Gmail API (`nodemailer` SMTP env vars kept strictly as fallback).

## Environment Variables

See `.env.example`:

```env
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
NEXTAUTH_SECRET=
ADMIN_ACCESS_PIN=
GEMINI_API_KEY=
GMAIL_USER=ranjeet997100@gmail.com
GMAIL_APP_PASSWORD=
```

Add `https://ranjeetxop.in/api/auth/callback/google` (and `http://localhost:3000/api/auth/callback/google` for local dev) as Authorized Redirect URIs in Google Cloud Console, and point the Privacy Policy URL to `https://ranjeetxop.in/privacy`.

## Verification

```bash
npx tsc --noEmit
npm run build
```
