"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Coins,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  CREDIT_PACKS,
  CreditPack,
  CreditPackId,
  EMAIL_CREDIT_COST,
} from "@/lib/credits";

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
  };
  theme?: {
    color?: string;
  };
  handler: (response: RazorpaySuccessResponse) => void | Promise<void>;
  modal?: {
    ondismiss?: () => void;
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (
    event: string,
    cb: (response: { error?: { description?: string } }) => void
  ) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => RazorpayInstance;
  }
}

const RAZORPAY_SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_SCRIPT_SRC}"]`
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)), {
        once: true,
      });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = RAZORPAY_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

interface BuyCreditsModalProps {
  open: boolean;
  onClose: () => void;
  currentCredits: number;
  userEmail: string | null;
  userName: string;
  onCreditsAdded: (creditsAdded: number) => Promise<void>;
}

export default function BuyCreditsModal({
  open,
  onClose,
  currentCredits,
  userEmail,
  userName,
  onCreditsAdded,
}: BuyCreditsModalProps) {
  const [processingPackId, setProcessingPackId] =
    useState<CreditPackId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!open) return null;

  async function handlePurchase(pack: CreditPack) {
    if (processingPackId) return;
    setProcessingPackId(pack.id);
    setError(null);
    setSuccessMsg(null);

    try {
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded || !window.Razorpay) {
        setError(
          "Could not load Razorpay Checkout script. Please check your internet connection and try again."
        );
        setProcessingPackId(null);
        return;
      }

      const orderRes = await fetch("/api/razorpay/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packId: pack.id }),
      });

      const orderData = (await orderRes.json()) as {
        orderId?: string;
        amount?: number;
        currency?: string;
        keyId?: string;
        credits?: number;
        error?: string;
      };

      if (
        !orderRes.ok ||
        !orderData.orderId ||
        !orderData.amount ||
        !orderData.keyId
      ) {
        setError(orderData.error || "Unable to create Razorpay order.");
        setProcessingPackId(null);
        return;
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        name: "HR Outreach Workspace",
        description: `${pack.credits} Credits (${pack.emails} Emails)`,
        order_id: orderData.orderId,
        prefill: {
          name: userName || undefined,
          email: userEmail || undefined,
        },
        theme: {
          color: "#0f172a",
        },
        modal: {
          ondismiss: () => {
            setProcessingPackId(null);
          },
        },
        handler: async (response: RazorpaySuccessResponse) => {
          try {
            const verifyRes = await fetch("/api/razorpay/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                packId: pack.id,
              }),
            });

            const verifyData = (await verifyRes.json()) as {
              verified?: boolean;
              creditsToAdd?: number;
              error?: string;
            };

            if (!verifyRes.ok || !verifyData.verified || !verifyData.creditsToAdd) {
              setError(
                verifyData.error ||
                  "Payment verification failed. Contact support if money was debited."
              );
            } else {
              await onCreditsAdded(verifyData.creditsToAdd);
              setSuccessMsg(
                `Payment verified! Added ${verifyData.creditsToAdd} credits (${Math.floor(
                  verifyData.creditsToAdd / EMAIL_CREDIT_COST
                )} emails) to your wallet.`
              );
            }
          } catch {
            setError("Network error while verifying Razorpay payment.");
          } finally {
            setProcessingPackId(null);
          }
        },
      });

      rzp.on("payment.failed", (resp) => {
        setError(
          resp?.error?.description || "Razorpay payment failed or was cancelled."
        );
        setProcessingPackId(null);
      });

      rzp.open();
    } catch {
      setError("Unexpected error starting Razorpay checkout.");
      setProcessingPackId(null);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="buy-credits-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950 text-amber-400">
              <Coins className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="buy-credits-title"
                className="text-base font-bold text-slate-950"
              >
                Buy Prepaid Credits
              </h2>
              <p className="text-xs text-slate-500">
                1 Email = {EMAIL_CREDIT_COST} Credits · Current Balance:{" "}
                <strong className="font-mono text-slate-900">
                  {currentCredits} credits
                </strong>{" "}
                ({Math.floor(currentCredits / EMAIL_CREDIT_COST)} emails)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Buy Credits modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 4 Recharge Packs */}
        <div className="mt-5 grid gap-3.5 sm:grid-cols-2">
          {CREDIT_PACKS.map((pack) => {
            const isBusy = processingPackId === pack.id;
            const isPopular = pack.id === "200" || pack.id === "1000";
            return (
              <div
                key={pack.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                  isPopular
                    ? "border-slate-900 bg-slate-50/70 shadow-xs"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {pack.name}
                    </span>
                    {pack.badge ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        <Sparkles className="h-2.5 w-2.5" />
                        {pack.badge}
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        Standard
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 flex items-baseline gap-2">
                    <span className="font-mono text-2xl font-bold text-slate-950 tabular-nums">
                      ₹{pack.finalInr}
                    </span>
                    {pack.discountPct > 0 && (
                      <span className="font-mono text-xs text-slate-400 line-through">
                        ₹{pack.baseInr}
                      </span>
                    )}
                  </div>

                  <p className="mt-1 text-xs font-semibold text-slate-800">
                    {pack.credits.toLocaleString("en-IN")} Credits ·{" "}
                    {pack.emails} Emails
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    ₹{(pack.finalInr / pack.emails).toFixed(2)} per email sent
                  </p>
                </div>

                <button
                  type="button"
                  disabled={processingPackId !== null}
                  onClick={() => handlePurchase(pack)}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isBusy ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Opening Razorpay...
                    </>
                  ) : (
                    <>Pay ₹{pack.finalInr} via Razorpay</>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Secured by Razorpay · Credits scoped to{" "}
            <strong className="font-mono text-slate-700">
              {userEmail || "your browser profile"}
            </strong>
          </span>
          <span>Deducted only on successful email send</span>
        </div>
      </div>
    </div>
  );
}
