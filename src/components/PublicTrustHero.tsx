"use client";

import Link from "next/link";
import {
  ArrowRight,
  Coins,
  FileCheck2,
  ShieldCheck,
  X,
} from "lucide-react";

interface PublicTrustHeroProps {
  onConnectGoogle: () => void;
  onDismiss?: () => void;
  compact?: boolean;
}

export default function PublicTrustHero({
  onConnectGoogle,
  onDismiss,
  compact = false,
}: PublicTrustHeroProps) {
  return (
    <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 px-5 py-7 text-white shadow-lg sm:px-8 sm:py-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-emerald-500/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-10 h-56 w-56 rounded-full bg-indigo-500/15 blur-3xl"
      />

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Hide welcome hero"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      )}

      <div className="relative">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          HR Outreach Workspace · ranjeetxop.in
        </div>

        <h2
          className={`mt-3 font-bold tracking-tight text-white ${
            compact ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl"
          }`}
        >
          Send Personalized HR Applications Directly From Your Gmail
        </h2>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-slate-300 sm:text-sm">
          Upload your resume once, pick target companies from your Excel
          tracker, generate crisp plain-text outreach emails, and send directly
          from your own Gmail with smart throttling and deliverability
          guardrails.
        </p>

        {/* 3 Key Value Props */}
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
            <FileCheck2 className="h-4 w-4 text-emerald-400" />
            <p className="mt-2 text-xs font-bold text-white">
              Zero-Modification Resume Renaming
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              Original PDF/DOCX bytes stay 100% untouched — automatically
              renamed as{" "}
              <code className="font-mono text-emerald-300">
                firstname_lastname_companyname_resume.pdf
              </code>
              .
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
            <ShieldCheck className="h-4 w-4 text-sky-400" />
            <p className="mt-2 text-xs font-bold text-white">
              One-Click Gmail OAuth (gmail.send Only)
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              Requests strictly{" "}
              <code className="font-mono text-sky-300">gmail.send</code>{" "}
              permission — never reads, scans, or stores your inbox messages.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
            <Coins className="h-4 w-4 text-amber-400" />
            <p className="mt-2 text-xs font-bold text-white">
              Transparent Pay-As-You-Go Credits
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              Starts at <strong className="text-white">₹50 for 10 emails</strong>{" "}
              (5 credits/email), up to{" "}
              <strong className="text-emerald-300">15% off</strong> on larger
              packs. Zero charge on failed sends.
            </p>
          </div>
        </div>

        {/* CTA + Public Trust Links */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/90 pt-4">
          <button
            type="button"
            onClick={onConnectGoogle}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-sm transition-colors hover:bg-emerald-400"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#0f172a"
                d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.2 14.7 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12S6.6 21.8 12 21.8c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.3H12z"
              />
            </svg>
            Connect Gmail &amp; Start
            <ArrowRight className="h-3.5 w-3.5" />
          </button>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
            <Link href="/privacy" className="hover:text-white hover:underline">
              Privacy Policy
            </Link>
            <span>·</span>
            <Link href="/terms" className="hover:text-white hover:underline">
              Terms
            </Link>
            <span>·</span>
            <Link href="/refunds" className="hover:text-white hover:underline">
              Refund Policy
            </Link>
            <span>·</span>
            <Link href="/contact" className="hover:text-white hover:underline">
              Contact
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
