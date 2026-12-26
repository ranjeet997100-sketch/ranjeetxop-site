import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Clock, Globe, Mail, User } from "lucide-react";
import { SUPPORT_EMAIL } from "@/lib/types";

export const metadata: Metadata = {
  title: "Contact Us | HR Outreach Workspace",
  description:
    "Contact support for HR Outreach Workspace (ranjeetxop.in) regarding billing, Razorpay credits, or technical assistance.",
};

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-12 text-slate-900">
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-7 shadow-xs sm:p-10">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-emerald-400">
              <Mail className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-950">
                Contact Us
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

        <p className="mt-5 text-sm leading-relaxed text-slate-600">
          Need help with prepaid credits, Razorpay payment verification, Google
          OAuth connection, or technical issues? Reach out using the details
          below.
        </p>

        <div className="mt-6 grid gap-3.5 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Mail className="h-3.5 w-3.5 text-emerald-600" />
              Support Email
            </div>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="mt-1.5 block font-mono text-sm font-bold text-slate-950 hover:underline"
            >
              {SUPPORT_EMAIL}
            </a>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <User className="h-3.5 w-3.5 text-emerald-600" />
              Operator
            </div>
            <p className="mt-1.5 text-sm font-bold text-slate-950">
              Ranjeet Sharma
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Globe className="h-3.5 w-3.5 text-emerald-600" />
              Platform
            </div>
            <p className="mt-1.5 font-mono text-sm font-bold text-slate-950">
              https://ranjeetxop.in
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Clock className="h-3.5 w-3.5 text-emerald-600" />
              Response Window
            </div>
            <p className="mt-1.5 text-sm font-bold text-slate-950">
              24–48 business hours
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-5 text-xs text-slate-500">
          <Link href="/privacy" className="font-medium text-slate-700 hover:underline">
            Privacy Policy
          </Link>
          <span>·</span>
          <Link href="/terms" className="font-medium text-slate-700 hover:underline">
            Terms &amp; Conditions
          </Link>
          <span>·</span>
          <Link href="/refunds" className="font-medium text-slate-700 hover:underline">
            Refund Policy
          </Link>
        </div>
      </div>
    </div>
  );
}
