"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ClipboardList, Sparkles, X } from "lucide-react";
import { maskEmail } from "@/lib/format";
import { ContactStatus, HrContact } from "@/lib/types";

interface PasteReplyModalProps {
  open: boolean;
  onClose: () => void;
  contacts: HrContact[];
  onApplyStatus: (contactId: string, status: ContactStatus, note?: string) => void;
}

const BOUNCE_REGEX =
  /mail delivery subsystem|mailer-daemon|address not found|delivery incomplete|delivery status notification|undeliverable|550\s*5\.1\.1|mailbox unavailable|user unknown|does not exist|bounce|recipient address rejected|message blocked/i;

const INTERVIEW_REGEX =
  /interview|schedule a call|shortlisted|technical round|hr round|hiring manager|google meet|zoom link|teams meeting|calendly|slot|availability for a call/i;

const EDITABLE_STATUSES: ContactStatus[] = [
  "Bounced",
  "Replied",
  "Interview",
  "Sent",
  "Draft",
  "Failed",
];

function detectStatusFromText(text: string): ContactStatus {
  if (BOUNCE_REGEX.test(text)) return "Bounced";
  if (INTERVIEW_REGEX.test(text)) return "Interview";
  return "Replied";
}

function findBestMatchingContact(
  text: string,
  contacts: HrContact[]
): HrContact | null {
  const lower = text.toLowerCase();

  // 1. Exact email match in pasted snippet
  const extractedEmails = lower.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g);
  if (extractedEmails) {
    for (const found of extractedEmails) {
      const exact = contacts.find(
        (c) => c.hrEmail.trim().toLowerCase() === found
      );
      if (exact) return exact;
    }

    // 2. Domain match (excluding generic consumer domains)
    const genericDomains = new Set([
      "gmail.com",
      "googlemail.com",
      "yahoo.com",
      "outlook.com",
      "hotmail.com",
    ]);
    for (const found of extractedEmails) {
      const domain = found.split("@")[1];
      if (!domain || genericDomains.has(domain)) continue;
      const byDomain = contacts.find((c) =>
        c.hrEmail.trim().toLowerCase().endsWith(`@${domain}`)
      );
      if (byDomain) return byDomain;
    }
  }

  // 3. Company name mention match
  const sortedByLen = [...contacts].sort(
    (a, b) => b.companyName.length - a.companyName.length
  );
  for (const c of sortedByLen) {
    const name = c.companyName.trim().toLowerCase();
    if (name.length >= 3 && lower.includes(name)) {
      return c;
    }
  }

  return null;
}

export default function PasteReplyModal({
  open,
  onClose,
  contacts,
  onApplyStatus,
}: PasteReplyModalProps) {
  const [snippet, setSnippet] = useState("");
  const [manualContactId, setManualContactId] = useState<string>("");
  const [manualStatus, setManualStatus] = useState<ContactStatus | "">("");
  const [appliedMsg, setAppliedMsg] = useState<string | null>(null);

  const detected = useMemo(() => {
    if (!snippet.trim()) {
      return { contact: null as HrContact | null, status: "Replied" as ContactStatus };
    }
    return {
      contact: findBestMatchingContact(snippet, contacts),
      status: detectStatusFromText(snippet),
    };
  }, [snippet, contacts]);

  if (!open) return null;

  const resolvedContactId = manualContactId || detected.contact?.id || "";
  const resolvedStatus: ContactStatus = manualStatus || detected.status;
  const resolvedContact =
    contacts.find((c) => c.id === resolvedContactId) ?? null;

  function handleApply() {
    if (!resolvedContact) return;
    onApplyStatus(
      resolvedContact.id,
      resolvedStatus,
      resolvedStatus === "Bounced" ? "Marked bounced from pasted notice" : ""
    );
    setAppliedMsg(
      `Updated ${resolvedContact.companyName} (${maskEmail(
        resolvedContact.hrEmail
      )}) to ${resolvedStatus}.`
    );
    setSnippet("");
    setManualContactId("");
    setManualStatus("");
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="paste-reply-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-emerald-400">
              <ClipboardList className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2
                id="paste-reply-title"
                className="text-sm font-bold text-slate-950"
              >
                Mark Status / Paste Reply or Bounce
              </h2>
              <p className="text-xs text-slate-500">
                Paste a Gmail bounce notice or recruiter reply to auto-tag the
                matching row without needing inbox read permission.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="paste-reply-snippet"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Paste Bounce Notice or Reply Snippet
            </label>
            <textarea
              id="paste-reply-snippet"
              rows={5}
              value={snippet}
              onChange={(e) => {
                setSnippet(e.target.value);
                setAppliedMsg(null);
              }}
              placeholder="e.g., 'Address not found — Your message wasn't delivered to ...' or 'Hi, we would like to schedule an interview call...'"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
            />
          </div>

          {snippet.trim() && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs text-indigo-950">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
              <span>
                Auto-detected:{" "}
                <strong>{detected.status}</strong>
                {detected.contact
                  ? ` · Matched ${detected.contact.companyName} (${maskEmail(
                      detected.contact.hrEmail
                    )})`
                  : " · Select the contact below"}
              </span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Contact Row
              </label>
              <select
                value={resolvedContactId}
                onChange={(e) => setManualContactId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value="">Select contact...</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    #{c.sNo} · {c.companyName} ({maskEmail(c.hrEmail)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                New Status
              </label>
              <select
                value={resolvedStatus}
                onChange={(e) =>
                  setManualStatus(e.target.value as ContactStatus)
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {EDITABLE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {appliedMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{appliedMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="button"
              disabled={!resolvedContact}
              onClick={handleApply}
              className="rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Update Contact Status
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
