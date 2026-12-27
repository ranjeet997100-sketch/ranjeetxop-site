"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Coins,
  Loader2,
  Pause,
  Play,
  Send,
  ShieldAlert,
  SkipForward,
  Square,
  X,
} from "lucide-react";
import { EMAIL_CREDIT_COST } from "@/lib/credits";
import { getRecentCompanyContactDays } from "@/lib/excel";
import { extractHrFirstName, maskEmail, splitFullName } from "@/lib/format";
import { buildRenamedOriginalResumeFile } from "@/lib/resumeBuilder";
import {
  buildTailoredRecordId,
  loadBaseResume,
  saveTailoredResume,
} from "@/lib/resumeStore";
import {
  ContactStatus,
  DailySendStats,
  GeneratedEmailResult,
  HrContact,
  SavedTailoredResumeMeta,
  StoredBaseResumeMeta,
  UserResumeProfile,
} from "@/lib/types";

interface BulkLogEntry {
  contactId: string;
  companyName: string;
  maskedEmail: string;
  outcome: "Sent" | "Skipped" | "Failed";
  detail: string;
  timestamp: string;
}

interface BulkSendModalProps {
  open: boolean;
  onClose: () => void;
  allContacts: HrContact[];
  selectedContacts: HrContact[];
  credits: number;
  dailyStats: DailySendStats;
  userKey: string;
  userProfile: UserResumeProfile | null;
  baseResumeMeta: StoredBaseResumeMeta | null;
  baseResumeBytes: Uint8Array | null;
  senderName: string;
  onUpdateDailyLimit: (limit: number) => Promise<void>;
  onRecordSentEmail: () => Promise<void>;
  onDeductCredits: (cost: number) => Promise<void>;
  onOpenBuyCredits: () => void;
  onUpdateContactStatus: (
    id: string,
    status: ContactStatus,
    sentAt?: string,
    lastError?: string
  ) => void;
  onPreparedResumeSaved: (meta: SavedTailoredResumeMeta) => void;
}

const SKIP_STATUSES: ReadonlySet<ContactStatus> = new Set([
  "Sent",
  "Replied",
  "Interview",
  "Bounced",
]);

function randomThrottleSeconds(): number {
  return 15 + Math.floor(Math.random() * 31); // 15 to 45 seconds inclusive
}

export default function BulkSendModal({
  open,
  onClose,
  allContacts,
  selectedContacts,
  credits,
  dailyStats,
  userKey,
  userProfile,
  baseResumeMeta,
  baseResumeBytes,
  senderName,
  onUpdateDailyLimit,
  onRecordSentEmail,
  onDeductCredits,
  onOpenBuyCredits,
  onUpdateContactStatus,
  onPreparedResumeSaved,
}: BulkSendModalProps) {
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [pausedForCredits, setPausedForCredits] = useState(false);
  const [pausedForDailyCap, setPausedForDailyCap] = useState(false);
  const [includeDuplicateCompanies, setIncludeDuplicateCompanies] =
    useState(false);
  const [currentCompany, setCurrentCompany] = useState<string | null>(null);
  const [currentStepLabel, setCurrentStepLabel] = useState<string>("");
  const [countdownSec, setCountdownSec] = useState<number>(0);
  const [processedCount, setProcessedCount] = useState<number>(0);
  const [logs, setLogs] = useState<BulkLogEntry[]>([]);
  const [topError, setTopError] = useState<string | null>(null);

  const pausedRef = useRef(false);
  const stoppedRef = useRef(false);
  const creditsRef = useRef(credits);
  const dailySentRef = useRef(dailyStats.sentCount);
  const dailyLimitRef = useRef(dailyStats.dailyLimit);

  useEffect(() => {
    creditsRef.current = credits;
    if (pausedForCredits && credits >= EMAIL_CREDIT_COST) {
      setPausedForCredits(false);
    }
  }, [credits, pausedForCredits]);

  useEffect(() => {
    dailySentRef.current = dailyStats.sentCount;
    dailyLimitRef.current = dailyStats.dailyLimit;
    if (pausedForDailyCap && dailyStats.sentCount < dailyStats.dailyLimit) {
      setPausedForDailyCap(false);
    }
  }, [dailyStats.sentCount, dailyStats.dailyLimit, pausedForDailyCap]);

  // Reset UI when modal freshly opens (not while running)
  useEffect(() => {
    if (open && !running) {
      setTopError(null);
      setPausedForCredits(false);
      setPausedForDailyCap(false);
    }
  }, [open, running]);

  const recentCompanyDays = useMemo(
    () => getRecentCompanyContactDays(allContacts, 14),
    [allContacts]
  );

  const { eligibleContacts, skippedContacts, duplicateCompanySkippedCount } =
    useMemo(() => {
      const eligible: HrContact[] = [];
      const skipped: Array<{ contact: HrContact; reason: string }> = [];
      const seenBatchCompanies = new Set<string>();
      let dupCompanyCount = 0;

      for (const c of selectedContacts) {
        if (SKIP_STATUSES.has(c.status)) {
          skipped.push({ contact: c, reason: `Already ${c.status}` });
          continue;
        }
        if (!c.hrEmail?.trim()) {
          skipped.push({ contact: c, reason: "Missing HR email" });
          continue;
        }

        const coKey = c.companyName.trim().toLowerCase();
        const recentDays = coKey ? recentCompanyDays.get(coKey) : undefined;

        if (!includeDuplicateCompanies && coKey) {
          if (recentDays !== undefined) {
            dupCompanyCount++;
            skipped.push({
              contact: c,
              reason: `Company contacted ${recentDays}d ago (double-email protection)`,
            });
            continue;
          }
          if (seenBatchCompanies.has(coKey)) {
            dupCompanyCount++;
            skipped.push({
              contact: c,
              reason: "Duplicate company in same batch",
            });
            continue;
          }
        }

        if (coKey) seenBatchCompanies.add(coKey);
        eligible.push(c);
      }

      return {
        eligibleContacts: eligible,
        skippedContacts: skipped,
        duplicateCompanySkippedCount: dupCompanyCount,
      };
    }, [selectedContacts, recentCompanyDays, includeDuplicateCompanies]);

  if (!open) return null;

  const creditsRequired = eligibleContacts.length * EMAIL_CREDIT_COST;
  const totalInBatch = eligibleContacts.length;
  const progressPct =
    totalInBatch > 0
      ? Math.min(100, Math.round((processedCount / totalInBatch) * 100))
      : 0;

  async function sleepRespectingControls(totalSeconds: number): Promise<boolean> {
    let remaining = totalSeconds;
    while (remaining > 0) {
      if (stoppedRef.current) {
        setCountdownSec(0);
        return false;
      }
      if (pausedRef.current) {
        await new Promise((r) => setTimeout(r, 250));
        continue;
      }
      setCountdownSec(remaining);
      await new Promise((r) => setTimeout(r, 1000));
      remaining--;
    }
    setCountdownSec(0);
    return !stoppedRef.current;
  }

  async function waitWhilePaused(): Promise<boolean> {
    while (pausedRef.current && !stoppedRef.current) {
      await new Promise((r) => setTimeout(r, 250));
    }
    return !stoppedRef.current;
  }

  async function handleStartQueue() {
    if (running || eligibleContacts.length === 0) return;

    setTopError(null);
    setPausedForCredits(false);

    if (creditsRef.current < EMAIL_CREDIT_COST) {
      setPausedForCredits(true);
      onOpenBuyCredits();
      return;
    }

    // Load original untouched resume bytes once before starting queue
    let resolvedBaseBytes = baseResumeBytes;
    if (
      baseResumeMeta &&
      (!resolvedBaseBytes || resolvedBaseBytes.byteLength === 0)
    ) {
      const reloaded = await loadBaseResume(userKey);
      if (reloaded.bytes && reloaded.bytes.byteLength > 0) {
        resolvedBaseBytes = reloaded.bytes;
      }
    }

    if (baseResumeMeta && (!resolvedBaseBytes || resolvedBaseBytes.byteLength === 0) && baseResumeMeta.format !== "txt") {
      setTopError(
        "Original resume bytes were not found in browser storage. Please re-upload your resume in Prepare Resume first."
      );
      return;
    }

    stoppedRef.current = false;
    pausedRef.current = false;
    setPaused(false);
    setRunning(true);
    setProcessedCount(0);
    setCountdownSec(0);

    // Seed skipped rows into the result log immediately
    const initialSkippedLogs: BulkLogEntry[] = skippedContacts.map(
      ({ contact, reason }) => ({
        contactId: contact.id,
        companyName: contact.companyName,
        maskedEmail: contact.hrEmail ? maskEmail(contact.hrEmail) : "—",
        outcome: "Skipped",
        detail: reason,
        timestamp: new Date().toLocaleTimeString(),
      })
    );
    setLogs(initialSkippedLogs);

    const fallbackName = splitFullName(
      userProfile?.fullName || senderName || ""
    );
    const firstName = userProfile?.firstName || fallbackName.firstName;
    const lastName = userProfile?.lastName || fallbackName.lastName;
    const resolvedSenderName = userProfile?.fullName || senderName || "";

    for (let i = 0; i < eligibleContacts.length; i++) {
      if (stoppedRef.current) break;

      const okAfterPause = await waitWhilePaused();
      if (!okAfterPause) break;

      // Auto-pause if daily Gmail deliverability cap is reached
      if (dailySentRef.current >= dailyLimitRef.current) {
        pausedRef.current = true;
        setPaused(true);
        setPausedForDailyCap(true);
        setCurrentStepLabel(
          `Paused — daily deliverability cap reached (${dailySentRef.current}/${dailyLimitRef.current})`
        );

        const resumed = await waitWhilePaused();
        if (!resumed) break;
        if (dailySentRef.current >= dailyLimitRef.current) {
          i--;
          pausedRef.current = true;
          setPaused(true);
          setPausedForDailyCap(true);
          continue;
        }
        setPausedForDailyCap(false);
      }

      // Auto-pause if credits drop below 5
      if (creditsRef.current < EMAIL_CREDIT_COST) {
        pausedRef.current = true;
        setPaused(true);
        setPausedForCredits(true);
        setCurrentStepLabel("Paused — waiting for credits recharge");
        onOpenBuyCredits();

        const resumed = await waitWhilePaused();
        if (!resumed) break;
        if (creditsRef.current < EMAIL_CREDIT_COST) {
          // User clicked resume without buying credits; stay paused
          i--;
          pausedRef.current = true;
          setPaused(true);
          setPausedForCredits(true);
          continue;
        }
        setPausedForCredits(false);
      }

      const contact = eligibleContacts[i];
      setCurrentCompany(contact.companyName);

      try {
        // Step 1: Prepare untouched renamed original resume (if a base resume is uploaded)
        let attachmentFile: File | null = null;
        if (baseResumeMeta) {
          setCurrentStepLabel("Preparing renamed original resume...");
          const built = buildRenamedOriginalResumeFile({
            firstName,
            lastName,
            companyName: contact.companyName,
            baseFormat: baseResumeMeta.format,
            baseMimeType: baseResumeMeta.mimeType,
            baseBytes: resolvedBaseBytes,
            baseResumeText: baseResumeMeta.text,
          });

          const id = buildTailoredRecordId(userKey, contact.companyName);
          const meta: SavedTailoredResumeMeta = {
            id,
            userKey,
            contactId: contact.id,
            companyName: contact.companyName,
            fileName: built.fileName,
            format: built.format,
            mimeType: built.mimeType,
            role: contact.role || userProfile?.defaultRole || "",
            category: contact.category,
            generatedAt: new Date().toISOString(),
            sizeBytes: built.bytes.byteLength,
          };
          await saveTailoredResume(userKey, meta, built.bytes);
          onPreparedResumeSaved(meta);

          const fileCopy = new Uint8Array(built.bytes.byteLength);
          fileCopy.set(built.bytes);
          attachmentFile = new File([fileCopy.buffer], built.fileName, {
            type: built.mimeType,
          });
        }

        // Step 2: Generate outreach email via /api/generate-email
        setCurrentStepLabel("Generating outreach email...");
        const genRes = await fetch("/api/generate-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            companyName: contact.companyName,
            hrFirstName: extractHrFirstName(contact.hrEmail),
            corporateOfficeLocation: contact.corporateOfficeLocation,
            role: contact.role || userProfile?.defaultRole || "",
            category: contact.category,
            tone: "Formal",
            resumeSummary: userProfile?.summary || "",
            resumeText: baseResumeMeta?.text || "",
            defaultRole: userProfile?.defaultRole || "",
            skills: userProfile?.skills ?? [],
            senderName: resolvedSenderName,
          }),
        });

        const genData = (await genRes.json()) as {
          result?: GeneratedEmailResult;
          error?: string;
        };

        if (!genRes.ok || !genData.result) {
          throw new Error(genData.error || "Failed to draft email.");
        }

        // Step 3: Send via /api/send-email with untouched renamed attachment
        setCurrentStepLabel("Sending email via Gmail...");
        onUpdateContactStatus(contact.id, "Sending", contact.sentAt, "");

        const formData = new FormData();
        formData.append("to", contact.hrEmail.trim());
        formData.append("subject", genData.result.subject);
        formData.append("body", genData.result.body);
        if (resolvedSenderName) {
          formData.append("senderName", resolvedSenderName);
        }
        if (attachmentFile) {
          formData.append("attachment", attachmentFile);
        }

        const sendRes = await fetch("/api/send-email", {
          method: "POST",
          body: formData,
        });

        const sendData = (await sendRes.json()) as {
          success?: boolean;
          sentAt?: string;
          attachmentName?: string | null;
          error?: string;
        };

        if (!sendRes.ok || !sendData.success) {
          const errMsg = sendData.error || `HTTP ${sendRes.status} send error`;
          onUpdateContactStatus(contact.id, "Failed", contact.sentAt, errMsg);
          setLogs((prev) => [
            {
              contactId: contact.id,
              companyName: contact.companyName,
              maskedEmail: maskEmail(contact.hrEmail),
              outcome: "Failed",
              detail: errMsg,
              timestamp: new Date().toLocaleTimeString(),
            },
            ...prev,
          ]);
        } else {
          // Step 4: HTTP 200 success ONLY -> deduct 5 credits, increment daily cap & mark Sent
          const sentAt = sendData.sentAt || new Date().toISOString();
          creditsRef.current = Math.max(0, creditsRef.current - EMAIL_CREDIT_COST);
          dailySentRef.current = dailySentRef.current + 1;
          await onDeductCredits(EMAIL_CREDIT_COST);
          await onRecordSentEmail();
          onUpdateContactStatus(contact.id, "Sent", sentAt, "");

          setLogs((prev) => [
            {
              contactId: contact.id,
              companyName: contact.companyName,
              maskedEmail: maskEmail(contact.hrEmail),
              outcome: "Sent",
              detail: sendData.attachmentName
                ? `Sent with ${sendData.attachmentName} (-5 credits)`
                : "Sent (-5 credits)",
              timestamp: new Date().toLocaleTimeString(),
            },
            ...prev,
          ]);
        }
      } catch (err) {
        const errMsg =
          err instanceof Error ? err.message : "Unexpected error during send.";
        onUpdateContactStatus(contact.id, "Failed", contact.sentAt, errMsg);
        setLogs((prev) => [
          {
            contactId: contact.id,
            companyName: contact.companyName,
            maskedEmail: maskEmail(contact.hrEmail),
            outcome: "Failed",
            detail: errMsg,
            timestamp: new Date().toLocaleTimeString(),
          },
          ...prev,
        ]);
      }

      setProcessedCount(i + 1);

      // Random 15–45s smart throttle countdown before the next contact
      if (i < eligibleContacts.length - 1 && !stoppedRef.current) {
        const delaySec = randomThrottleSeconds();
        setCurrentStepLabel(`Smart throttle delay (${delaySec}s)...`);
        const keepGoing = await sleepRespectingControls(delaySec);
        if (!keepGoing) break;
      }
    }

    setRunning(false);
    setPaused(false);
    setCurrentCompany(null);
    setCurrentStepLabel("");
    setCountdownSec(0);
  }

  function handlePauseToggle() {
    if (!running) return;
    if (paused) {
      if (creditsRef.current < EMAIL_CREDIT_COST) {
        setPausedForCredits(true);
        onOpenBuyCredits();
        return;
      }
      pausedRef.current = false;
      setPaused(false);
      setPausedForCredits(false);
    } else {
      pausedRef.current = true;
      setPaused(true);
    }
  }

  function handleStop() {
    stoppedRef.current = true;
    pausedRef.current = false;
    setPaused(false);
    setPausedForCredits(false);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-send-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950 text-emerald-400">
              <Send className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="bulk-send-title"
                className="text-base font-bold text-slate-950"
              >
                Bulk Send Queue (Smart Throttled)
              </h2>
              <p className="text-xs text-slate-500">
                Sequential sending with 15–45s random intervals · Untouched
                renamed resume attached automatically
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={running}
            onClick={onClose}
            aria-label="Close bulk send modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary Stats */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-medium text-slate-500">Selected</p>
            <p className="mt-0.5 font-mono text-lg font-bold text-slate-950 tabular-nums">
              {selectedContacts.length}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
            <p className="text-[11px] font-medium text-emerald-800">
              Eligible to Send
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold text-emerald-900 tabular-nums">
              {eligibleContacts.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-medium text-slate-500">
              Auto-Skipped
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold text-slate-700 tabular-nums">
              {skippedContacts.length}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3">
            <p className="text-[11px] font-medium text-amber-800">
              Credits Req / Bal
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold text-amber-950 tabular-nums">
              {creditsRequired} / {credits}
            </p>
          </div>
        </div>

        {/* Smart Gmail Deliverability Meter & Duplicate-Company Guardrail */}
        <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
          {/* Daily Cap Meter */}
          {(() => {
            const ratio =
              dailyStats.dailyLimit > 0
                ? dailyStats.sentCount / dailyStats.dailyLimit
                : 1;
            const meterColor =
              ratio >= 1
                ? "bg-rose-600"
                : ratio >= 0.7
                  ? "bg-amber-500"
                  : "bg-emerald-500";
            const badgeStyle =
              ratio >= 1
                ? "text-rose-800 bg-rose-50 border-rose-200"
                : ratio >= 0.7
                  ? "text-amber-900 bg-amber-50 border-amber-200"
                  : "text-emerald-800 bg-emerald-50 border-emerald-200";
            return (
              <div className={`rounded-xl border p-3 ${badgeStyle}`}>
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Daily Gmail Safety Cap
                  </span>
                  <span className="font-mono tabular-nums">
                    {dailyStats.sentCount} / {dailyStats.dailyLimit}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/80">
                  <div
                    className={`h-full transition-all ${meterColor}`}
                    style={{ width: `${Math.min(100, Math.round(ratio * 100))}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span>Max/day (10–50):</span>
                  <input
                    type="number"
                    min={10}
                    max={50}
                    value={dailyStats.dailyLimit}
                    onChange={(e) => {
                      const v = Math.min(
                        50,
                        Math.max(10, Number(e.target.value) || 25)
                      );
                      void onUpdateDailyLimit(v);
                    }}
                    className="w-16 rounded border border-slate-300 bg-white px-2 py-0.5 text-right font-mono text-xs text-slate-900"
                  />
                </div>
              </div>
            );
          })()}

          {/* Same-Company Double-Email Toggle */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
            <label className="flex cursor-pointer items-start gap-2 font-semibold text-slate-800">
              <input
                type="checkbox"
                disabled={running}
                checked={includeDuplicateCompanies}
                onChange={(e) => setIncludeDuplicateCompanies(e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-slate-950"
              />
              <span>Include duplicate companies (14d window)</span>
            </label>
            <p className="mt-1.5 text-[11px] text-slate-500">
              {duplicateCompanySkippedCount > 0
                ? `Auto-skipping ${duplicateCompanySkippedCount} same-company contact${
                    duplicateCompanySkippedCount === 1 ? "" : "s"
                  } to prevent double-emailing.`
                : "Prevents emailing multiple HRs at the same company within 14 days."}
            </p>
          </div>
        </div>

        {pausedForDailyCap && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-900">
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
            <span>
              Daily Gmail safety cap reached ({dailyStats.sentCount}/
              {dailyStats.dailyLimit}). Stop for today to protect deliverability,
              or raise the daily cap (max 50) and click Resume.
            </span>
          </div>
        )}

        {!baseResumeMeta && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              No base resume is uploaded yet. Emails will send without a resume
              attachment unless you upload your resume in{" "}
              <strong>Prepare Resume</strong> first.
            </span>
          </div>
        )}

        {(pausedForCredits || credits < creditsRequired) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
            <div className="flex items-center gap-2">
              <Coins className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                {pausedForCredits
                  ? "Queue paused — credit balance dropped below 5 credits."
                  : `You have ${credits} credits (${Math.floor(
                      credits / EMAIL_CREDIT_COST
                    )} emails), while this queue needs ${creditsRequired} credits.`}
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

        {topError && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{topError}</span>
          </div>
        )}

        {/* Live Progress Strip */}
        {(running || processedCount > 0) && (
          <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-indigo-950">
                {running && !paused ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                ) : paused ? (
                  <Pause className="h-3.5 w-3.5 text-amber-600" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                )}
                <span>
                  {running
                    ? currentCompany
                      ? `${currentCompany} — ${currentStepLabel}`
                      : currentStepLabel
                    : `Queue finished (${processedCount} / ${totalInBatch} processed)`}
                </span>
              </div>

              <div className="flex items-center gap-2 font-mono text-[11px] font-bold text-indigo-900 tabular-nums">
                {countdownSec > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-indigo-700">
                    <Clock className="h-3 w-3" />
                    Next in {countdownSec}s
                  </span>
                )}
                <span>
                  {processedCount}/{totalInBatch} ({progressPct}%)
                </span>
              </div>
            </div>

            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-indigo-200/80">
              <div
                className="h-full bg-indigo-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500">
            Skips Sent, Replied, Interview &amp; Bounced rows automatically.
          </p>

          <div className="flex items-center gap-2">
            {!running ? (
              <button
                type="button"
                disabled={eligibleContacts.length === 0}
                onClick={handleStartQueue}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                Start Bulk Send ({eligibleContacts.length})
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handlePauseToggle}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  {paused ? (
                    <>
                      <Play className="h-3.5 w-3.5 text-emerald-600" />
                      Resume
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5 text-amber-600" />
                      Pause
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleStop}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Stop
                </button>
              </>
            )}
          </div>
        </div>

        {/* Per-Row Live Result Log */}
        <div className="mt-4 flex-1 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Queue Result Log ({logs.length})
          </p>
          {logs.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              Click <strong>Start Bulk Send</strong> to begin sending
              sequentially with 15–45s throttling.
            </p>
          ) : (
            <div className="space-y-1.5">
              {logs.map((entry, idx) => (
                <div
                  key={`${entry.contactId}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          entry.outcome === "Sent"
                            ? "bg-emerald-100 text-emerald-800"
                            : entry.outcome === "Skipped"
                              ? "bg-slate-100 text-slate-600"
                              : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {entry.outcome === "Skipped" && (
                          <SkipForward className="h-2.5 w-2.5" />
                        )}
                        {entry.outcome}
                      </span>
                      <span className="truncate font-semibold text-slate-900">
                        {entry.companyName}
                      </span>
                      <span className="truncate font-mono text-[11px] text-slate-500">
                        ({entry.maskedEmail})
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      {entry.detail}
                    </p>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">
                    {entry.timestamp}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
