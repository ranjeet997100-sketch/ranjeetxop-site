import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { SUPPORT_EMAIL } from "@/lib/types";

export const metadata: Metadata = {
  title: "Refund & Cancellation Policy | HR Outreach Workspace",
  description:
    "Refund and Cancellation Policy for prepaid outreach credits purchased on HR Outreach Workspace (ranjeetxop.in).",
};

export default function RefundsPage() {
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-12 text-slate-900">
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-7 shadow-xs sm:p-10">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-emerald-400">
              <RotateCcw className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-950">
                Refund &amp; Cancellation Policy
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
              1. Consumed Prepaid Credits
            </h2>
            <p className="mt-1.5">
              Prepaid outreach credits are digital service units priced at{" "}
              <strong>5 credits per delivered email</strong>. Once credits are
              consumed to successfully dispatch an email through Gmail, those
              consumed credits are <strong>non-refundable</strong>.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-bold text-slate-950">
              2. Zero Deduction on Failed Email Sends
            </h2>
            <p className="mt-1.5">
              Credits are deducted <strong>only</strong> after the email send
              API returns a confirmed success response. If an email fails to
              send due to network interruption, expired OAuth session, or
              validation errors, zero credits are deducted from your balance.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-bold text-slate-950">
              3. Billing Errors, Duplicate Charges &amp; Unused Credit Issues
            </h2>
            <p className="mt-1.5">
              If your Razorpay payment was debited but credits were not
              credited, if you experienced a duplicate charge, or if you have a
              billing issue regarding unused prepaid credits, please report it
              within <strong>7 days of the transaction</strong> by emailing{" "}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="font-mono font-medium text-slate-900 underline"
              >
                {SUPPORT_EMAIL}
              </a>{" "}
              with your Razorpay Payment ID, Order ID, and Gmail address.
              Verified billing issues or eligible unused-credit refunds are
              processed back to the original payment method within 5–7 business
              days.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-bold text-slate-950">
              4. Cancellations
            </h2>
            <p className="mt-1.5">
              HR Outreach Workspace uses one-time prepaid credit recharges with{" "}
              <strong>no recurring subscriptions or auto-debits</strong>. You
              never need to cancel a subscription to stop paying.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
