"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { SUPPORT_EMAIL } from "@/lib/types";

interface PinGateProps {
  pinConfigured: boolean;
}

export default function PinGate({ pinConfigured }: PinGateProps) {
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!pin.trim() || loading) return;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });

      const data = (await res.json()) as {
        authenticated?: boolean;
        error?: string;
      };

      if (!res.ok || !data.authenticated) {
        setError(data.error || "Invalid PIN. Please try again.");
        setLoading(false);
        return;
      }

      window.location.reload();
    } catch {
      setError("Network error while verifying PIN. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-between bg-slate-50 px-4 py-10">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-7 shadow-sm sm:p-8">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-950 text-white shadow-xs">
              <Mail className="h-5 w-5 text-emerald-400" />
            </span>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-950">
                HR Outreach Workspace
              </h1>
              <p className="text-xs text-slate-500">
                Protected workspace · PIN authentication required
              </p>
            </div>
          </div>

          {!pinConfigured && (
            <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">Server PIN not configured</p>
                <p className="mt-0.5 text-amber-800">
                  Set{" "}
                  <code className="font-mono font-semibold">
                    ADMIN_ACCESS_PIN
                  </code>{" "}
                  in Vercel / <code className="font-mono">.env.local</code> to
                  unlock access.
                </p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="workspace-pin"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Access PIN
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                  <Lock className="h-4 w-4" />
                </span>
                <input
                  id="workspace-pin"
                  type={showPin ? "text" : "password"}
                  autoComplete="current-password"
                  autoFocus
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Enter access PIN"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-10 font-mono text-sm text-slate-950 placeholder:font-sans placeholder:text-slate-400 focus:border-slate-950 focus:outline-none focus:ring-2 focus:ring-slate-950/10"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((prev) => !prev)}
                  aria-label={showPin ? "Hide PIN" : "Show PIN"}
                  className="absolute inset-y-0 right-2.5 flex items-center px-1 text-slate-400 hover:text-slate-700"
                >
                  {showPin ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !pin.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Verifying PIN...
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  Unlock Workspace
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      <footer className="mt-8 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-500">
        <span>
          Support:{" "}
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="font-mono font-medium text-slate-700 hover:text-slate-950 hover:underline"
          >
            {SUPPORT_EMAIL}
          </a>
        </span>
        <span>·</span>
        <Link
          href="/privacy"
          className="font-medium text-slate-700 hover:text-slate-950 hover:underline"
        >
          Privacy Policy
        </Link>
        <span>·</span>
        <Link
          href="/terms"
          className="font-medium text-slate-700 hover:text-slate-950 hover:underline"
        >
          Terms
        </Link>
        <span>·</span>
        <Link
          href="/refunds"
          className="font-medium text-slate-700 hover:text-slate-950 hover:underline"
        >
          Refund Policy
        </Link>
        <span>·</span>
        <Link
          href="/contact"
          className="font-medium text-slate-700 hover:text-slate-950 hover:underline"
        >
          Contact
        </Link>
      </footer>
    </div>
  );
}
