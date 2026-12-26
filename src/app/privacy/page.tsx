import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { SUPPORT_EMAIL } from "@/lib/types";

export const metadata: Metadata = {
  title: "Privacy Policy | HR Outreach Workspace",
  description:
    "Privacy Policy for HR Outreach Workspace (ranjeetxop.in) regarding Google OAuth and Gmail API usage.",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-12 text-slate-900">
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-7 shadow-xs sm:p-10">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-950">
                Privacy Policy
              </h1>
              <p className="font-mono text-xs text-slate-500">
                HR Outreach Workspace · ranjeetxop.in
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Workspace
          </Link>
        </div>

        <div className="mt-6 space-y-5 text-sm leading-relaxed text-slate-600">
          <section>
            <h2 className="text-sm font-bold text-slate-950">
              1. Google OAuth &amp; Gmail Scope Usage
            </h2>
            <p className="mt-1.5">
              HR Outreach Workspace requests only the{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
                https://www.googleapis.com/auth/gmail.send
              </code>{" "}
              scope alongside basic profile identity (<code>openid email profile</code>).
              This permission is used solely to send user-initiated outreach
              emails and optional resume attachments directly from your own
              connected Gmail account when you click Send.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-bold text-slate-950">
              2. No Inbox Reading or Server Storage
            </h2>
            <p className="mt-1.5">
              This application does <strong>not</strong> request read access to
              your Gmail inbox, does not scan, index, or archive your messages,
              and does not store your emails, contacts, or resumes in a shared
              server database. OAuth tokens are kept exclusively inside your
              encrypted HTTP-only session JWT and are cleared immediately when
              you click Disconnect.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-bold text-slate-950">
              3. Local Browser Storage
            </h2>
            <p className="mt-1.5">
              Uploaded base resumes, company-tailored resumes, and tracker edits
              are stored locally in your browser (IndexedDB / localStorage) so
              they stay on your own device.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-bold text-slate-950">
              4. Revoking Access &amp; Contact
            </h2>
            <p className="mt-1.5">
              You may disconnect your Google account inside the app at any time
              or revoke access via your Google Account security settings. For
              questions, contact{" "}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="font-mono font-medium text-slate-900 underline"
              >
                {SUPPORT_EMAIL}
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
