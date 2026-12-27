"use client";

import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { signIn, signOut, useSession } from "next-auth/react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Copy,
  FileCheck2,
  FileUp,
  Loader2,
  LogOut,
  Mail,
  Paperclip,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import { EMAIL_CREDIT_COST } from "@/lib/credits";
import { extractHrFirstName, maskEmail } from "@/lib/format";
import { loadTailoredResumeBytes } from "@/lib/resumeStore";
import {
  ContactStatus,
  EmailTone,
  GeneratedEmailResult,
  HrContact,
  JdMatchResult,
  SavedTailoredResumeMeta,
  SubjectLineOption,
  SUPPORT_EMAIL,
  UserResumeProfile,
} from "@/lib/types";

export interface FollowUpContext {
  contactId: string;
  previousSentDate: string;
  previousRole: string;
}

interface EmailComposerPanelProps {
  selectedContact: HrContact | null;
  contacts: HrContact[];
  onSelectContactId: (id: string) => void;
  tailoredNotes: string;
  setTailoredNotes: (value: string) => void;
  userProfile: UserResumeProfile | null;
  baseResumeText: string;
  tailoredResumes: SavedTailoredResumeMeta[];
  credits: number;
  followUpContext: FollowUpContext | null;
  onClearFollowUpContext: () => void;
  onRecordSentEmail: () => Promise<void>;
  onDeductCredits: (cost: number) => Promise<void>;
  onOpenBuyCredits: () => void;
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
  userProfile,
  baseResumeText,
  tailoredResumes,
  credits,
  followUpContext,
  onClearFollowUpContext,
  onRecordSentEmail,
  onDeductCredits,
  onOpenBuyCredits,
  onUpdateContactStatus,
}: EmailComposerPanelProps) {
  const { data: session, status: sessionStatus } = useSession();
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);

  // Keep selected contact's real HR email strictly read-only in memory; customEmail always starts empty
  const [useCustomEmail, setUseCustomEmail] = useState(false);
  const [customEmail, setCustomEmail] = useState("");
  const [companyName, setCompanyName] = useState(
    selectedContact?.companyName ?? ""
  );
  const [location, setLocation] = useState(
    selectedContact?.corporateOfficeLocation ?? ""
  );
  const [role, setRole] = useState(
    selectedContact?.role || userProfile?.defaultRole || ""
  );
  const [category, setCategory] = useState(selectedContact?.category ?? "");
  const [senderName, setSenderName] = useState(
    userProfile?.fullName || session?.user?.name || ""
  );
  const [tone, setTone] = useState<EmailTone>("Formal");

  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [isAutoAttached, setIsAutoAttached] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [subjectOptions, setSubjectOptions] = useState<SubjectLineOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sendSuccess, setSendSuccess] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Collapsible JD Fit Score (ATS Resume-to-JD Match)
  const [jdCardOpen, setJdCardOpen] = useState(false);
  const [jdSnippet, setJdSnippet] = useState("");
  const [jdLoading, setJdLoading] = useState(false);
  const [jdError, setJdError] = useState<string | null>(null);
  const [jdResult, setJdResult] = useState<JdMatchResult | null>(null);

  const googleConnected = Boolean(
    session?.user?.email && session?.accessToken && !session?.error
  );

  // Real destination email used strictly in memory when posting to /api/send-email
  const effectiveRecipientEmail = useCustomEmail
    ? customEmail.trim()
    : selectedContact?.hrEmail?.trim() ?? "";

  function handleConnectGoogle() {
    void signIn(
      "google",
      { callbackUrl: window.location.href },
      { prompt: "select_account consent" }
    );
  }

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

  // Auto-prefill Sender Name & Default Role from the user's saved Gmail-scoped profile
  useEffect(() => {
    const autoName = userProfile?.fullName || session?.user?.name || "";
    if (autoName) {
      setSenderName(autoName);
    }
    if (!selectedContact?.role && userProfile?.defaultRole) {
      setRole(userProfile.defaultRole);
    }
  }, [userProfile, session?.user?.name, selectedContact?.role]);

  // Apply Follow-up tone automatically when opened via Follow-up action
  useEffect(() => {
    if (
      followUpContext &&
      selectedContact &&
      followUpContext.contactId === selectedContact.id
    ) {
      setTone("Follow-up");
      if (followUpContext.previousRole) {
        setRole(followUpContext.previousRole);
      }
    }
  }, [followUpContext, selectedContact]);

  // Sync composer fields when selectedContact changes
  useEffect(() => {
    if (!selectedContact) return;
    setUseCustomEmail(false);
    setCustomEmail("");
    setCompanyName(selectedContact.companyName);
    setLocation(selectedContact.corporateOfficeLocation);
    setRole(selectedContact.role || userProfile?.defaultRole || "");
    setCategory(selectedContact.category);
    setError(null);
    setSendSuccess(null);
    setSubjectOptions([]);
    setJdResult(null);
    setJdError(null);
    if (followUpContext && followUpContext.contactId !== selectedContact.id) {
      onClearFollowUpContext();
    }
  }, [selectedContact, userProfile?.defaultRole, followUpContext, onClearFollowUpContext]);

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

  async function handleGenerateEmail() {
    if (!companyName.trim() && !effectiveRecipientEmail) {
      setError("Please select a contact or enter a Company Name.");
      return;
    }

    setGenerating(true);
    setError(null);
    setSendSuccess(null);

    const effectiveNotes =
      tailoredNotes.trim() ||
      matchingTailoredResume?.result?.outreachHighlights ||
      userProfile?.summary ||
      "";

    const activeFollowUp =
      tone === "Follow-up" &&
      followUpContext &&
      selectedContact &&
      followUpContext.contactId === selectedContact.id
        ? followUpContext
        : tone === "Follow-up" && selectedContact?.sentAt
          ? {
              contactId: selectedContact.id,
              previousSentDate: new Date(
                selectedContact.sentAt
              ).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              }),
              previousRole:
                role || selectedContact.role || userProfile?.defaultRole || "",
            }
          : null;

    try {
      const res = await fetch("/api/generate-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName,
          hrFirstName: extractHrFirstName(effectiveRecipientEmail),
          corporateOfficeLocation: location,
          role: role || userProfile?.defaultRole || "",
          category,
          tone,
          tailoredNotes: effectiveNotes,
          resumeSummary: userProfile?.summary || "",
          resumeText: baseResumeText,
          defaultRole: userProfile?.defaultRole || "",
          skills: userProfile?.skills ?? [],
          previousSentDate: activeFollowUp?.previousSentDate || "",
          previousRole: activeFollowUp?.previousRole || "",
          senderName:
            senderName || userProfile?.fullName || session?.user?.name || "",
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
    if (
      !lower.endsWith(".pdf") &&
      !lower.endsWith(".docx") &&
      !lower.endsWith(".txt")
    ) {
      setError("Please attach a .pdf, .docx, or .txt resume file.");
      e.target.value = "";
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError(
        "Attachment must be 4 MB or smaller for Vercel serverless upload."
      );
      e.target.value = "";
      return;
    }

    setError(null);
    setAttachedFile(file);
    setIsAutoAttached(false);
    e.target.value = "";
  }

  async function handleSendEmail() {
    if (credits < EMAIL_CREDIT_COST) {
      setError(
        `Insufficient credits (${credits} available). Sending an email requires ${EMAIL_CREDIT_COST} credits.`
      );
      onOpenBuyCredits();
      return;
    }

    if (!effectiveRecipientEmail || !subject.trim() || !body.trim()) {
      setError(
        "Recipient HR email, subject, and body are all required to send."
      );
      return;
    }

    setSending(true);
    setError(null);
    setSendSuccess(null);

    if (selectedContact && !useCustomEmail) {
      onUpdateContactStatus(
        selectedContact.id,
        "Sending",
        selectedContact.sentAt,
        ""
      );
    }

    try {
      const formData = new FormData();
      // Pass real unmasked email strictly in the server API request
      formData.append("to", effectiveRecipientEmail);
      formData.append("subject", subject.trim());
      formData.append("body", body.trim());
      if (senderName.trim()) {
        formData.append("senderName", senderName.trim());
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
        mode?: "google-oauth" | "smtp-fallback";
        error?: string;
        attachmentName?: string | null;
      };

      if (!res.ok || !data.success) {
        const errMsg = data.error || "Failed to send email.";
        setError(errMsg);
        if (selectedContact && !useCustomEmail) {
          onUpdateContactStatus(
            selectedContact.id,
            "Failed",
            selectedContact.sentAt,
            errMsg
          );
        }
      } else {
        // Deduct exactly 5 credits & increment daily cap ONLY after HTTP 200 success
        await onDeductCredits(EMAIL_CREDIT_COST);
        await onRecordSentEmail();
        const sentAt = data.sentAt || new Date().toISOString();
        setSendSuccess(
          `Sent from ${data.from || session?.user?.email || SUPPORT_EMAIL} to ${maskEmail(
            effectiveRecipientEmail
          )} at ${new Date(sentAt).toLocaleTimeString()}${
            data.attachmentName ? ` with "${data.attachmentName}"` : ""
          } (-${EMAIL_CREDIT_COST} credits).`
        );
        if (selectedContact && !useCustomEmail) {
          onUpdateContactStatus(selectedContact.id, "Sent", sentAt, "");
        }
      }
    } catch {
      const errMsg = "Network error while sending email.";
      setError(errMsg);
      if (selectedContact && !useCustomEmail) {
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

  async function handleGenerateSubjectLines() {
    if (!companyName.trim()) {
      setError("Please select or enter a target Company Name first.");
      return;
    }

    setLoadingSubjects(true);
    setError(null);
    try {
      const res = await fetch("/api/generate-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "subjects",
          companyName,
          role: role || userProfile?.defaultRole || "",
          tone,
          resumeText: baseResumeText,
          resumeSummary: userProfile?.summary || "",
          senderName:
            senderName || userProfile?.fullName || session?.user?.name || "",
        }),
      });
      const data = (await res.json()) as {
        subjects?: SubjectLineOption[];
        error?: string;
      };
      if (!res.ok || !data.subjects) {
        setError(data.error || "Failed to generate subject line options.");
      } else {
        setSubjectOptions(data.subjects);
      }
    } catch {
      setError("Network error while generating subject line options.");
    } finally {
      setLoadingSubjects(false);
    }
  }

  async function handleSendTestEmailToMyself() {
    const selfEmail = session?.user?.email?.trim();
    if (!selfEmail) {
      setError(
        "Connect your Gmail account with Google first so we can send a free test email to yourself."
      );
      return;
    }
    if (!subject.trim() || !body.trim()) {
      setError(
        "Generate or write a Subject and Body before sending a test email to yourself."
      );
      return;
    }

    setSendingTest(true);
    setError(null);
    setSendSuccess(null);

    try {
      const formData = new FormData();
      formData.append("to", selfEmail);
      formData.append(
        "subject",
        subject.trim().startsWith("[TEST]")
          ? subject.trim()
          : `[TEST] ${subject.trim()}`
      );
      formData.append("body", body.trim());
      if (senderName.trim()) {
        formData.append("senderName", senderName.trim());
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
        attachmentName?: string | null;
        error?: string;
      };

      if (!res.ok || !data.success) {
        setError(data.error || "Failed to send test email.");
      } else {
        setSendSuccess(
          `Test email sent to ${selfEmail} (0 credits used, contact status unchanged)${
            data.attachmentName ? ` with "${data.attachmentName}"` : ""
          }.`
        );
      }
    } catch {
      setError("Network error while sending test email.");
    } finally {
      setSendingTest(false);
    }
  }

  async function handleCheckJdFit() {
    if (!baseResumeText.trim()) {
      setJdError("Upload your resume in Prepare Resume first to score JD fit.");
      return;
    }
    if (jdSnippet.trim().length < 20) {
      setJdError("Please paste at least 20 characters of the Job Description.");
      return;
    }

    setJdLoading(true);
    setJdError(null);
    try {
      const res = await fetch("/api/jd-match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeText: baseResumeText,
          jobDescription: jdSnippet,
          companyName,
          role,
        }),
      });
      const data = (await res.json()) as {
        result?: JdMatchResult;
        error?: string;
      };
      if (!res.ok || !data.result) {
        setJdError(data.error || "Unable to score JD match.");
      } else {
        setJdResult(data.result);
      }
    } catch {
      setJdError("Network error while checking JD fit.");
    } finally {
      setJdLoading(false);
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
  const activeSenderDisplay = googleConnected
    ? `${session?.user?.email} (Google OAuth · gmail.send)`
    : `${SUPPORT_EMAIL} (SMTP Fallback if configured)`;

  return (
    <div className="space-y-6">
      {/* One-Click Google OAuth Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-emerald-400">
              <ShieldCheck className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-950">
                Gmail Account Connection (Google OAuth)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Connect your Google account with one click using only{" "}
                <code className="font-mono text-[11px] text-slate-700">
                  gmail.send
                </code>
                . We never read or store your inbox.{" "}
                <Link
                  href="/privacy"
                  className="font-semibold text-indigo-700 hover:underline"
                >
                  Privacy Policy
                </Link>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {sessionStatus === "loading" ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Checking session...
              </span>
            ) : googleConnected ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Connected: {session?.user?.email}
                </span>
                <button
                  type="button"
                  onClick={() => signOut({ redirect: false })}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Disconnect
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleConnectGoogle}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-slate-800"
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.2 14.7 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12S6.6 21.8 12 21.8c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.3H12z"
                  />
                </svg>
                Connect Gmail with Google
              </button>
            )}
          </div>
        </div>

        {session?.error && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
            <span>
              Your Google token expired ({session.error}). Please reconnect your
              Google account.
            </span>
            <button
              type="button"
              onClick={handleConnectGoogle}
              className="rounded-lg bg-amber-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-800"
            >
              Reconnect
            </button>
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
                      #{c.sNo} · {c.companyName} ({maskEmail(c.hrEmail)}) —{" "}
                      {c.status}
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
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    {useCustomEmail ? "Custom Email" : "HR Email (Masked)"}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (useCustomEmail) {
                        setUseCustomEmail(false);
                        setCustomEmail("");
                      } else {
                        setCustomEmail("");
                        setUseCustomEmail(true);
                      }
                    }}
                    className="text-[10px] font-semibold text-indigo-700 hover:underline"
                  >
                    {useCustomEmail ? "Use Contact" : "Custom"}
                  </button>
                </div>
                {useCustomEmail ? (
                  <input
                    type="email"
                    value={customEmail}
                    onChange={(e) => setCustomEmail(e.target.value)}
                    placeholder="Enter a custom email address"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                  />
                ) : (
                  <div
                    title="Strictly read-only masked email; real address is used only server-side when sending"
                    className="mt-1 flex h-[34px] select-none items-center rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-700"
                  >
                    <span className="truncate">
                      {selectedContact?.hrEmail
                        ? maskEmail(selectedContact.hrEmail)
                        : "—"}
                    </span>
                  </div>
                )}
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
                  placeholder={session?.user?.name || "Sign-off display name"}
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
              {tone === "Follow-up" &&
                (followUpContext?.previousSentDate ||
                  selectedContact?.sentAt) && (
                  <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>
                      Follow-up referencing earlier email sent{" "}
                      <strong>
                        {followUpContext?.previousSentDate ||
                          (selectedContact?.sentAt
                            ? new Date(
                                selectedContact.sentAt
                              ).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })
                            : "")}
                      </strong>
                    </span>
                  </div>
                )}
            </div>

            {/* Collapsible ATS JD Fit Score (Optional) */}
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <button
                type="button"
                onClick={() => setJdCardOpen((prev) => !prev)}
                className="flex w-full items-center justify-between text-xs font-semibold text-slate-800"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5 text-indigo-600" />
                  Check JD Fit Score (Optional)
                  {jdResult && (
                    <span
                      className={`ml-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                        jdResult.matchScore >= 70
                          ? "bg-emerald-100 text-emerald-800"
                          : jdResult.matchScore >= 45
                            ? "bg-amber-100 text-amber-900"
                            : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {jdResult.matchScore}% Match
                    </span>
                  )}
                </span>
                {jdCardOpen ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>

              {jdCardOpen && (
                <div className="mt-3 space-y-3 border-t border-slate-200/70 pt-3">
                  <textarea
                    rows={4}
                    value={jdSnippet}
                    onChange={(e) => setJdSnippet(e.target.value)}
                    placeholder="Paste a Job Description snippet to check ATS keyword alignment before spending 5 credits..."
                    className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                  />

                  {jdError && (
                    <p className="text-[11px] font-medium text-rose-700">
                      {jdError}
                    </p>
                  )}

                  <button
                    type="button"
                    disabled={jdLoading || !jdSnippet.trim()}
                    onClick={handleCheckJdFit}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {jdLoading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Scoring JD Fit...
                      </>
                    ) : (
                      <>
                        <Target className="h-3.5 w-3.5" />
                        Analyze JD Fit
                      </>
                    )}
                  </button>

                  {jdResult && (
                    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          ATS Fit Score
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                            jdResult.matchScore >= 70
                              ? "bg-emerald-100 text-emerald-800"
                              : jdResult.matchScore >= 45
                                ? "bg-amber-100 text-amber-900"
                                : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {jdResult.matchScore}%
                        </span>
                      </div>

                      <p className="text-[11px] leading-relaxed text-slate-600">
                        {jdResult.verdict}
                      </p>

                      {jdResult.matchedKeywords.length > 0 && (
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                            Matched Strengths
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {jdResult.matchedKeywords.map((kw) => (
                              <span
                                key={kw}
                                className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-900"
                              >
                                {kw}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {jdResult.missingKeywords.length > 0 && (
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                            Missing JD Keywords
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {jdResult.missingKeywords.map((kw) => (
                              <span
                                key={kw}
                                className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900"
                              >
                                {kw}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="email-subject"
                    className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Subject Line
                  </label>
                  <button
                    type="button"
                    disabled={loadingSubjects || !companyName.trim()}
                    onClick={handleGenerateSubjectLines}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                  >
                    {loadingSubjects ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Generating...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3 w-3" />
                        Generate 3 Subject Lines
                      </>
                    )}
                  </button>
                </div>
                <input
                  id="email-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Application for [Role] — [Company Name]"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-medium text-slate-950 placeholder:font-normal placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />

                {subjectOptions.length > 0 && (
                  <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
                    {subjectOptions.map((opt) => {
                      const active = subject.trim() === opt.subject.trim();
                      return (
                        <button
                          key={opt.style}
                          type="button"
                          onClick={() => setSubject(opt.subject)}
                          className={`rounded-xl border p-2.5 text-left transition-all ${
                            active
                              ? "border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600/30"
                              : "border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-white"
                          }`}
                        >
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                            {opt.style}
                          </span>
                          <span className="mt-0.5 block text-xs font-medium leading-snug text-slate-900">
                            {opt.subject}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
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
                  rows={14}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Generate an email draft with Gemini or write directly here..."
                  className="mt-1 w-full whitespace-pre-wrap rounded-xl border border-slate-300 bg-slate-50/50 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
                />
              </div>

              {/* Tailored Resume Attachment (Auto-Attached or Manual) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Paperclip className="h-4 w-4 text-slate-500" />
                    <div>
                      <p className="text-xs font-semibold text-slate-900">
                        Resume Attachment (.pdf, .docx, or .txt)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {matchingTailoredResume
                          ? `Matching renamed original resume ready for ${companyName}`
                          : "Auto-attaches when a renamed resume is prepared for this company, or upload manually"}
                      </p>
                    </div>
                  </div>

                  <div>
                    <input
                      ref={attachmentInputRef}
                      type="file"
                      accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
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

              {/* Insufficient Credits Gate Banner */}
              {credits < EMAIL_CREDIT_COST && (
                <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                  <div className="flex items-center gap-2">
                    <Coins className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      <strong>Insufficient credits ({credits})</strong> — you
                      need {EMAIL_CREDIT_COST} credits to send an email.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenBuyCredits}
                    className="rounded-lg bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Buy Credits
                  </button>
                </div>
              )}

              {/* Send Button (5 Credits Gate) */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <span>
                    Balance:{" "}
                    <strong className="font-mono text-slate-800">
                      {credits} credits
                    </strong>{" "}
                    · Deducted only on success
                  </span>
                  <button
                    type="button"
                    onClick={onOpenBuyCredits}
                    className="font-semibold text-indigo-700 hover:underline"
                  >
                    Buy Credits
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={
                      sendingTest ||
                      sending ||
                      !googleConnected ||
                      !subject.trim() ||
                      !body.trim()
                    }
                    onClick={handleSendTestEmailToMyself}
                    title="Send a free test copy to your own Gmail inbox (0 credits)"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {sendingTest ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Sending Test...
                      </>
                    ) : (
                      <>
                        <Mail className="h-3.5 w-3.5 text-indigo-600" />
                        Send Test Email to Myself (0 cr)
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={
                      sending ||
                      sendingTest ||
                      credits < EMAIL_CREDIT_COST ||
                      !effectiveRecipientEmail ||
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
                        Send Email ({EMAIL_CREDIT_COST} Credits)
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
