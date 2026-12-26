import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";
import { SUPPORT_EMAIL } from "@/lib/types";

export const metadata: Metadata = {
  title: "Terms & Conditions | HR Outreach Workspace",
  description:
    "Terms and Conditions for HR Outreach Workspace (ranjeetxop.in), prepaid credit usage, and acceptable outreach standards.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-12 text-slate-900">
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-7 shadow-xs sm:p-10">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-emerald-400">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-950">
                Terms &amp; Conditions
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
              1. Service Description
            </h2>
            <p className="mt-1.5">
              <strong>HR Outreach Workspace</strong> (accessible at{" "}
              <code className="font-mono text-xs text-slate-800">
                ranjeetxop.in
              </code>
              ) is a productivity tool designed to help job applicants organize
              recruitment spreadsheets, prepare renamed resume attachments,
              draft personalized job-application outreach emails, and dispatch
              user-initiated applications directly from their own connected
              Gmail account.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-bold text-slate-950">
              2. Prepaid Credits &amp; Pricing
            </h2>
            <p className="mt-1.5">
              Sending emails through the workspace operates on a prepaid credit
              model where <strong>1 successfully delivered email = 5 credits</strong>.
              Credits are purchased in prepaid packs via Razorpay (50, 200, 400,
              or 1,000 credits) and are scoped to your signed-in Gmail browser
              profile. Credits are deducted only upon confirmed HTTP 200 email
              submission; failed sends do not deduct credits.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-bold text-slate-950">
              3. User Responsibility &amp; Acceptable Use
            </h2>
            <p className="mt-1.5">
              You are solely responsible for the accuracy of your resume, the
              content of every email you review and send, and compliance with
              applicable anti-spam regulations and Google Gmail sending policies.
              You agree not to use this tool for unsolicited commercial spam,
              phishing, harassment, or automated abuse. You retain full control
              to review, pause, or stop any outreach action at any time.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-bold text-slate-950">
              4. Availability &amp; Limitation of Liability
            </h2>
            <p className="mt-1.5">
              The service is provided on an &ldquo;as-is&rdquo; basis. We do not
              guarantee recruiter responses, interview callbacks, or job offers.
              Because contact lists and resumes are stored locally in your
              browser, you are advised to export backups of your tracker
              periodically.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-bold text-slate-950">
              5. Questions &amp; Support
            </h2>
            <p className="mt-1.5">
              For questions regarding these terms, contact{" "}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="font-mono font-medium text-slate-900 underline"
              >
                {SUPPORT_EMAIL}
              </a>
              . You can also review our{" "}
              <Link href="/privacy" className="font-medium text-slate-900 underline">
                Privacy Policy
              </Link>{" "}
              and{" "}
              <Link href="/refunds" className="font-medium text-slate-900 underline">
                Refund Policy
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
