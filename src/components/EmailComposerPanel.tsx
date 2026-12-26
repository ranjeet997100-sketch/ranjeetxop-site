"use client";

import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FileCheck2,
  FileUp,
  KeyRound,
  Loader2,
  Mail,
  Paperclip,
  PlugZap,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { loadTailoredResumeBytes } from "@/lib/resumeStore";
import {
  ContactStatus,
  EmailTone,
  GeneratedEmailResult,
  GmailCredentials,
  HrContact,
  SavedTailoredResumeMeta,
  SUPPORT_EMAIL,
} from "@/lib/types";

export interface GmailVerifyState {
  status: "idle" | "testing" | "connected" | "error";
  email?: string;
  mode?: "user" | "server-fallback";
  message?: string;
}

interface EmailComposerPanelProps {
  selectedContact: HrContact | null;
  contacts: HrContact[];
  onSelectContactId: (id: string) => void;
  tailoredNotes: string;
  setTailoredNotes: (value: string) => void;
  baseResumeText: string;
  tailoredResumes: SavedTailoredResumeMeta[];
  gmailCreds: GmailCredentials;
  setGmailCreds: (creds: GmailCredentials) => void;
  gmailVerify: GmailVerifyState;
  setGmailVerify: (state: GmailVerifyState) => void;
  onUpdateContactStatus: (
    id: string,
    status: ContactStatus,
    sentAt?: string,
    lastError?: string
  ) => void;
}

const TONES: EmailTone[] = ["Formal", "Concise", "Follow-up"];

export default function EmailComposerPanel({
  selectedContact,
  contacts,
  onSelectContactId,
  tailoredNotes,
  setTailoredNotes,
  baseResumeText,
  tailoredResumes,
  gmailCreds,
  setGmailCreds,
  gmailVerify,
  setGmailVerify,
  onUpdateContactStatus,
}: EmailComposerPanelProps) {
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);

  const [showAppPassword, setShowAppPassword] = useState(false);

  const [recipientEmail, setRecipientEmail] = useState(
    selectedContact?.hrEmail ?? ""
  );
  const [companyName, setCompanyName] = useState(
    selectedContact?.companyName ?? ""
  );
  const [location, setLocation] = useState(
    selectedContact?.corporateOfficeLocation ?? ""
  );
  const [role, setRole] = useState(selectedContact?.role ?? "");
  const [category, setCategory] = useState(selectedContact?.category ?? "");
  const [senderName, setSenderName] = useState("");
  const [tone, setTone] = useState<EmailTone>("Formal");

  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [isAutoAttached, setIsAutoAttached] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sendSuccess, setSendSuccess] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Locate matching saved tailored resume for the active company
  const matchingTailoredResume = useMemo(() => {
    const normCo = companyName.trim().toLowerCase();
    if (!normCo && !selectedContact) return null;
    return (
      tailoredResumes.find(
        (r) =>
          (selectedContact && r.contactId === selectedContact.id) ||
          (normCo && r.companyName.trim().toLowerCase() === normCo)
      ) ?? null
    );
  }, [tailoredResumes, selectedContact, companyName]);

  // Sync composer fields when selectedContact changes
  useEffect(() => {
    if (!selectedContact) return;
    setRecipientEmail(selectedContact.hrEmail);
    setCompanyName(selectedContact.companyName);
    setLocation(selectedContact.corporateOfficeLocation);
    setRole(selectedContact.role);
    setCategory(selectedContact.category);
    setError(null);
    setSendSuccess(null);
  }, [selectedContact]);

  // Auto-attach matching company tailored resume (from IndexedDB) whenever contact/saved resume updates
  useEffect(() => {
    let cancelled = false;

    async function loadAutoAttachment() {
      if (!matchingTailoredResume) {
        if (isAutoAttached) {
          setAttachedFile(null);
          setIsAutoAttached(false);
        }
        return;
      }

      const bytes = await loadTailoredResumeBytes(matchingTailoredResume.id);
      if (cancelled || !bytes) return;

      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const file = new File([copy.buffer], matchingTailoredResume.fileName, {
        type: matchingTailoredResume.mimeType,
      });
      setAttachedFile(file);
      setIsAutoAttached(true);
    }

    loadAutoAttachment();
    return () => {
      cancelled = true;
    };
  }, [matchingTailoredResume, isAutoAttached]);

  async function handleTestGmailConnection() {
    setGmailVerify({ status: "testing" });
    try {
      const res = await fetch("/api/verify-gmail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: gmailCreds.email,
          appPassword: gmailCreds.appPassword,
        }),
      });
      const data = (await res.json()) as {
        connected?: boolean;
        email?: string;
        mode?: "user" | "server-fallback";
        error?: string;
      };

      if (!res.ok || !data.connected) {
        setGmailVerify({
          status: "error",
          message: data.error || "Failed to connect to Gmail SMTP.",
        });
      } else {
        setGmailVerify({
          status: "connected",
          email: data.email,
          mode: data.mode,
          message:
            data.mode === "user"
              ? `Connected as ${data.email}`
              : `Connected via server fallback (${data.email})`,
        });
      }
    } catch {
      setGmailVerify({
        status: "error",
        message: "Network error while verifying Gmail SMTP credentials.",
      });
    }
  }

  async function handleGenerateEmail() {
    if (!companyName.trim() && !recipientEmail.trim()) {
      setError("Please select a contact or enter a Company Name / HR Email.");
      return;
    }

    setGenerating(true);
    setError(null);
    setSendSuccess(null);

    const effectiveNotes =
      tailoredNotes.trim() ||
      (matchingTailoredResume
        ? [
            matchingTailoredResume.result.outreachHighlights,
            `Safe aligned skills: ${matchingTailoredResume.result.safeSkillsToAdd.join(
              ", "
            )}`,
          ].join("\n")
        : "");

    try {
      const res = await fetch("/api/generate-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName,
          hrEmail: recipientEmail,
          corporateOfficeLocation: location,
          role,
          category,
          tone,
          tailoredNotes: effectiveNotes,
          resumeSummary: baseResumeText.slice(0, 4000),
          senderName,
        }),
      });

      const data = (await res.json()) as {
        result?: GeneratedEmailResult;
        error?: string;
      };

      if (!res.ok || !data.result) {
        setError(data.error || "Failed to generate outreach email.");
      } else {
        setSubject(data.result.subject);
        setBody(data.result.body);
      }
    } catch {
      setError("Network error while generating outreach email.");
    } finally {
      setGenerating(false);
    }
  }

  function handleManualAttachment(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".pdf") && !lower.endsWith(".docx")) {
      setError("Please attach a .pdf or .docx resume file.");
      e.target.value = "";
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError("Attachment must be 4 MB or smaller for Vercel serverless upload.");
      e.target.value = "";
      return;
    }

    setError(null);
    setAttachedFile(file);
    setIsAutoAttached(false);
    e.target.value = "";
  }

  async function handleSendEmail() {
    if (!recipientEmail.trim() || !subject.trim() || !body.trim()) {
      setError("Recipient HR email, subject, and body are all required to send.");
      return;
    }

    setSending(true);
    setError(null);
    setSendSuccess(null);

    if (selectedContact) {
      onUpdateContactStatus(
        selectedContact.id,
        "Sending",
        selectedContact.sentAt,
        ""
      );
    }

    try {
      const formData = new FormData();
      formData.append("to", recipientEmail.trim());
      formData.append("subject", subject.trim());
      formData.append("body", body.trim());
      if (senderName.trim()) {
        formData.append("senderName", senderName.trim());
      }
      if (gmailCreds.email.trim()) {
        formData.append("senderGmail", gmailCreds.email.trim());
      }
      if (gmailCreds.appPassword.trim()) {
        formData.append("senderAppPassword", gmailCreds.appPassword.trim());
      }
      if (attachedFile) {
        formData.append("attachment", attachedFile);
      }

      const res = await fetch("/api/send-email", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        success?: boolean;
        sentAt?: string;
        from?: string;
        error?: string;
        attachmentName?: string | null;
      };

      if (!res.ok || !data.success) {
        const errMsg = data.error || "Failed to send email via Gmail SMTP.";
        setError(errMsg);
        if (selectedContact) {
          onUpdateContactStatus(
            selectedContact.id,
            "Failed",
            selectedContact.sentAt,
            errMsg
          );
        }
      } else {
        const sentAt = data.sentAt || new Date().toISOString();
        setSendSuccess(
          `Sent from ${data.from || gmailCreds.email || SUPPORT_EMAIL} to ${recipientEmail.trim()} at ${new Date(
            sentAt
          ).toLocaleTimeString()}${
            data.attachmentName ? ` with "${data.attachmentName}"` : ""
          }.`
        );
        if (selectedContact) {
          onUpdateContactStatus(selectedContact.id, "Sent", sentAt, "");
        }
      }
    } catch {
      const errMsg = "Network error while sending email.";
      setError(errMsg);
      if (selectedContact) {
        onUpdateContactStatus(
          selectedContact.id,
          "Failed",
          selectedContact.sentAt,
          errMsg
        );
      }
    } finally {
      setSending(false);
    }
  }

  async function handleCopyDraft() {
    if (!subject && !body) return;
    try {
      await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  const wordCount = body.trim() ? body.trim().split(/\s+/).length : 0;
  const activeSenderDisplay = gmailCreds.email.trim()
    ? `${gmailCreds.email.trim()} (Your Gmail)`
    : `${SUPPORT_EMAIL} (Server Fallback)`;

  return (
    <div className="space-y-6">
      {/* Connect Your Gmail Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950 text-emerald-400">
              <PlugZap className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-950">
                Connect Your Gmail
              </h2>
              <p className="text-[11px] text-slate-500">
                Send from your own Gmail using a 16-character Google App
                Password. Stored only in your browser session — never saved on
                our server.
              </p>
            </div>
          </div>

          {/* Connection Status Pill */}
          <div>
            {gmailVerify.status === "connected" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Connected{gmailVerify.email ? ` · ${gmailVerify.email}` : ""}
              </span>
            ) : gmailVerify.status === "error" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-800">
                <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                Connection Error
              </span>
            ) : gmailCreds.email && gmailCreds.appPassword ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                Not Verified Yet
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600">
                Server Fallback Ready
              </span>
            )}
          </div>
        </div>

        <div className="mt-4 grid gap-3.5 md:grid-cols-12 md:items-end">
          <div className="md:col-span-4">
            <label
              htmlFor="gmail-sender-email"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Sender Email (Gmail)
            </label>
            <input
              id="gmail-sender-email"
              type="email"
              autoComplete="email"
              value={gmailCreds.email}
              onChange={(e) => {
                setGmailCreds({ ...gmailCreds, email: e.target.value });
                if (gmailVerify.status !== "idle")
                  setGmailVerify({ status: "idle" });
              }}
              placeholder="yourname@gmail.com"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="md:col-span-5">
            <label
              htmlFor="gmail-app-password"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              16-Character Gmail App Password
            </label>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                <KeyRound className="h-3.5 w-3.5" />
              </span>
              <input
                id="gmail-app-password"
                type={showAppPassword ? "text" : "password"}
                autoComplete="off"
                value={gmailCreds.appPassword}
                onChange={(e) => {
                  setGmailCreds({ ...gmailCreds, appPassword: e.target.value });
                  if (gmailVerify.status !== "idle")
                    setGmailVerify({ status: "idle" });
                }}
                placeholder="xxxx xxxx xxxx xxxx"
                className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-9 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowAppPassword((prev) => !prev)}
                aria-label={showAppPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-2.5 flex items-center text-slate-400 hover:text-slate-700"
              >
                {showAppPassword ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 md:col-span-3">
            <button
              type="button"
              disabled={gmailVerify.status === "testing"}
              onClick={handleTestGmailConnection}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {gmailVerify.status === "testing" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Testing...
                </>
              ) : (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  Test Gmail Connection
                </>
              )}
            </button>

            {(gmailCreds.email || gmailCreds.appPassword) && (
              <button
                type="button"
                onClick={() => {
                  setGmailCreds({ email: "", appPassword: "" });
                  setGmailVerify({ status: "idle" });
                }}
                title="Clear session Gmail credentials"
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {gmailVerify.message && (
          <div
            className={`mt-3 flex items-start gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium ${
              gmailVerify.status === "connected"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {gmailVerify.status === "connected" ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
            )}
            <span>{gmailVerify.message}</span>
          </div>
        )}
      </div>

      {/* Main Composer Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Contact Context & Generator Controls */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-950">
                  Target Contact &amp; Tone
                </h2>
              </div>
              {selectedContact && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    selectedContact.status === "Sent"
                      ? "bg-emerald-100 text-emerald-800"
                      : selectedContact.status === "Failed"
                        ? "bg-rose-100 text-rose-800"
                        : selectedContact.status === "Sending"
                          ? "bg-indigo-100 text-indigo-800"
                          : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {selectedContact.status}
                </span>
              )}
            </div>

            {contacts.length > 0 && (
              <div className="mt-3.5">
                <label
                  htmlFor="composer-contact-picker"
                  className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                >
                  Select Contact Row
                </label>
                <select
                  id="composer-contact-picker"
                  value={selectedContact?.id ?? ""}
                  onChange={(e) => onSelectContactId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value="" disabled>
                    Choose a contact row...
                  </option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      #{c.sNo} · {c.companyName} ({c.hrEmail}) — {c.status}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Company Name
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Company Name"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  HR Email
                </label>
                <input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="hr@company.com"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Location
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Mumbai / Bengaluru / Gurugram"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Target Role
                </label>
                <input
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="e.g., Analyst / FinTech Ops"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Category
                </label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="e.g., FinTech, Banking Ops"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Sender Name (Optional)
                </label>
                <input
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Sign-off display name"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            {/* Tone selector */}
            <div className="mt-4">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Email Tone
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {TONES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTone(t)}
                    className={`rounded-xl border py-2 text-xs font-semibold transition-colors ${
                      tone === t
                        ? "border-slate-950 bg-slate-950 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Tailored Resume Notes */}
            <div className="mt-4">
              <label
                htmlFor="composer-tailored-notes"
                className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Tailored Resume Highlights
              </label>
              <textarea
                id="composer-tailored-notes"
                rows={4}
                value={tailoredNotes}
                onChange={(e) => setTailoredNotes(e.target.value)}
                placeholder="Auto-filled from your tailored resume for this company, or add notes manually..."
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50/70 p-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateEmail}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-slate-800 disabled:opacity-50"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Drafting Email with Gemini...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-emerald-400" />
                  Generate Email Draft
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right: Editable Preview, Auto-Attached Resume & Gmail Send */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
              <div>
                <h2 className="text-sm font-bold text-slate-950">
                  Editable Email Preview &amp; Send
                </h2>
                <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                  Sending as: {activeSenderDisplay}
                </p>
              </div>

              <button
                type="button"
                onClick={handleCopyDraft}
                disabled={!subject && !body}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Draft
                  </>
                )}
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="email-subject"
                  className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                >
                  Subject Line
                </label>
                <input
                  id="email-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Application for [Role] — [Company Name]"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-medium text-slate-950 placeholder:font-normal placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="email-body"
                    className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Email Body
                  </label>
                  <span className="font-mono text-[11px] text-slate-400">
                    {wordCount} words
                  </span>
                </div>
                <textarea
                  id="email-body"
                  rows={11}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Generate an email draft with Gemini or write directly here..."
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50/50 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
                />
              </div>

              {/* Tailored Resume Attachment (Auto-Attached or Manual) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Paperclip className="h-4 w-4 text-slate-500" />
                    <div>
                      <p className="text-xs font-semibold text-slate-900">
                        Resume Attachment (.pdf or .docx)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {matchingTailoredResume
                          ? `Matching tailored resume found for ${companyName}`
                          : "Auto-attaches when a tailored resume is saved for this company, or upload manually"}
                      </p>
                    </div>
                  </div>

                  <div>
                    <input
                      ref={attachmentInputRef}
                      type="file"
                      accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      onChange={handleManualAttachment}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => attachmentInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      <FileUp className="h-3.5 w-3.5" />
                      {attachedFile ? "Replace File" : "Attach File"}
                    </button>
                  </div>
                </div>

                {attachedFile && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                    <div className="flex items-center gap-2 truncate">
                      <FileCheck2 className="h-4 w-4 shrink-0 text-emerald-700" />
                      <span className="truncate font-mono font-semibold">
                        {attachedFile.name} (
                        {(attachedFile.size / 1024).toFixed(1)} KB)
                      </span>
                      {isAutoAttached && (
                        <span className="shrink-0 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          Auto-Attached
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachedFile(null);
                        setIsAutoAttached(false);
                      }}
                      aria-label="Remove attachment"
                      className="text-emerald-700 hover:text-emerald-950"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Error / Success Feedback */}
              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{error}</span>
                </div>
              )}

              {sendSuccess && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{sendSuccess}</span>
                </div>
              )}

              {/* Send Button */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-slate-500">
                  Sending updates the contact&apos;s live status &amp; timestamp
                  for Excel export.
                </p>
                <button
                  type="button"
                  disabled={
                    sending ||
                    !recipientEmail.trim() ||
                    !subject.trim() ||
                    !body.trim()
                  }
                  onClick={handleSendEmail}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {sending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Sending via Gmail...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Send Email via Gmail
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
