"use client";

import { ChangeEvent, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Archive,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  FileCheck2,
  FileText,
  Loader2,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { maskEmail } from "@/lib/format";
import {
  buildCompanyTailoredResumeFile,
  buildTailoredResumesZip,
  triggerBlobDownload,
} from "@/lib/resumeBuilder";
import {
  deleteTailoredResume,
  loadTailoredResumeBytes,
  saveBaseResume,
  saveTailoredResume,
} from "@/lib/resumeStore";
import {
  BaseResumeFormat,
  HrContact,
  SavedTailoredResumeMeta,
  StoredBaseResumeMeta,
  TailoredResumeResult,
} from "@/lib/types";

const COMPANY_REQUEST_TIMEOUT_MS = 45_000;

interface FailedCompanyItem {
  contact: HrContact;
  error: string;
}

interface ResumeTailorPanelProps {
  baseResumeMeta: StoredBaseResumeMeta | null;
  baseResumeBytes: Uint8Array | null;
  onBaseResumeUpdated: (
    meta: StoredBaseResumeMeta,
    bytes: Uint8Array | null
  ) => void;
  selectedContact: HrContact | null;
  checkedContacts: HrContact[];
  filteredContacts: HrContact[];
  tailoredResumes: SavedTailoredResumeMeta[];
  setTailoredResumes: React.Dispatch<
    React.SetStateAction<SavedTailoredResumeMeta[]>
  >;
  onJumpToContacts: () => void;
  onUseTailoredInEmail: (resume: SavedTailoredResumeMeta) => void;
}

export default function ResumeTailorPanel({
  baseResumeMeta,
  baseResumeBytes,
  onBaseResumeUpdated,
  selectedContact,
  checkedContacts,
  filteredContacts,
  tailoredResumes,
  setTailoredResumes,
  onJumpToContacts,
  onUseTailoredInEmail,
}: ResumeTailorPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cancelBatchRef = useRef(false);
  const activeAbortRef = useRef<AbortController | null>(null);

  const [scope, setScope] = useState<"selected" | "filtered">("selected");
  const [parsingFile, setParsingFile] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [progress, setProgress] = useState<{
    current: number;
    total: number;
    companyName: string;
  } | null>(null);
  const [failedCompanies, setFailedCompanies] = useState<FailedCompanyItem[]>(
    []
  );
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [zipping, setZipping] = useState(false);

  // Pull target companies automatically from selected contact row(s) or all filtered contacts
  const targetContacts = useMemo(() => {
    const raw =
      scope === "filtered"
        ? filteredContacts
        : checkedContacts.length > 0
          ? checkedContacts
          : selectedContact
            ? [selectedContact]
            : [];

    const seen = new Set<string>();
    const deduped: HrContact[] = [];
    for (const c of raw) {
      const key = c.companyName.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      deduped.push(c);
    }
    return deduped;
  }, [scope, filteredContacts, checkedContacts, selectedContact]);

  const savedByCompanyKey = useMemo(() => {
    const map = new Map<string, SavedTailoredResumeMeta>();
    for (const item of tailoredResumes) {
      map.set(item.companyName.trim().toLowerCase(), item);
    }
    return map;
  }, [tailoredResumes]);

  async function handleResumeUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setParsingFile(true);
    setError(null);
    setStatusNotice(null);

    try {
      const rawBytes = new Uint8Array(await file.arrayBuffer());
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/parse-resume", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        text?: string;
        fileName?: string;
        format?: BaseResumeFormat;
        error?: string;
      };

      if (!res.ok || !data.text) {
        setError(data.error || "Failed to extract text from resume file.");
      } else {
        const format: BaseResumeFormat =
          data.format ??
          (file.name.toLowerCase().endsWith(".pdf")
            ? "pdf"
            : file.name.toLowerCase().endsWith(".docx")
              ? "docx"
              : "txt");

        const meta: StoredBaseResumeMeta = {
          fileName: data.fileName || file.name,
          format,
          mimeType:
            file.type || (format === "pdf" ? "application/pdf" : "text/plain"),
          text: data.text,
          uploadedAt: new Date().toISOString(),
          sizeBytes: rawBytes.byteLength,
        };

        await saveBaseResume(meta, rawBytes);
        onBaseResumeUpdated(meta, rawBytes);
        setStatusNotice(
          `Loaded "${meta.fileName}" (${format.toUpperCase()}, ${(
            meta.sizeBytes / 1024
          ).toFixed(1)} KB). Original structure & format saved locally.`
        );
      }
    } catch {
      setError("Network error while parsing uploaded resume file.");
    } finally {
      setParsingFile(false);
      e.target.value = "";
    }
  }

  async function handleManualTextEdit(newText: string) {
    const meta: StoredBaseResumeMeta = baseResumeMeta
      ? { ...baseResumeMeta, text: newText }
      : {
          fileName: "Base_Resume.txt",
          format: "txt",
          mimeType: "text/plain",
          text: newText,
          uploadedAt: new Date().toISOString(),
          sizeBytes: new TextEncoder().encode(newText).byteLength,
        };
    await saveBaseResume(meta, baseResumeBytes);
    onBaseResumeUpdated(meta, baseResumeBytes);
  }

  /**
   * Tailors a single company with a strict timeout, saves immediately to IndexedDB,
   * and pushes the saved card into React state right away so the UI updates instantly.
   */
  async function tailorAndSaveSingleCompany(
    contact: HrContact
  ): Promise<{ ok: true; meta: SavedTailoredResumeMeta } | { ok: false; error: string }> {
    if (!baseResumeMeta?.text.trim()) {
      return { ok: false, error: "Base resume text is empty." };
    }

    const controller = new AbortController();
    activeAbortRef.current = controller;
    let timedOut = false;

    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, COMPANY_REQUEST_TIMEOUT_MS);

    try {
      const res = await fetch("/api/tailor-resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          resumeText: baseResumeMeta.text,
          companyName: contact.companyName,
          role: contact.role,
          category: contact.category,
          corporateOfficeLocation: contact.corporateOfficeLocation,
        }),
      });

      const data = (await res.json()) as {
        result?: TailoredResumeResult;
        error?: string;
      };

      if (!res.ok || !data.result) {
        return {
          ok: false,
          error:
            data.error ||
            `Server returned ${res.status} while tailoring for ${contact.companyName}.`,
        };
      }

      const built = await buildCompanyTailoredResumeFile({
        companyName: contact.companyName,
        baseFormat: baseResumeMeta.format,
        baseBytes: baseResumeBytes,
        baseResumeText: baseResumeMeta.text,
        tailor: data.result,
      });

      const id = `tr-${contact.companyName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")}`;

      const meta: SavedTailoredResumeMeta = {
        id,
        contactId: contact.id,
        companyName: contact.companyName,
        fileName: built.fileName,
        format: built.format,
        mimeType: built.mimeType,
        role: contact.role,
        category: contact.category,
        generatedAt: new Date().toISOString(),
        sizeBytes: built.bytes.byteLength,
        result: data.result,
      };

      // Immediately persist to IndexedDB and render card in right-hand list
      await saveTailoredResume(meta, built.bytes);

      setTailoredResumes((prev) => {
        const withoutOld = prev.filter((item) => item.id !== meta.id);
        return [meta, ...withoutOld];
      });
      setFailedCompanies((prev) =>
        prev.filter((f) => f.contact.id !== contact.id)
      );
      setExpandedId((prev) => prev ?? meta.id);

      return { ok: true, meta };
    } catch (err) {
      if (timedOut) {
        return {
          ok: false,
          error: `Timed out after ${COMPANY_REQUEST_TIMEOUT_MS / 1000}s while waiting for Gemini.`,
        };
      }
      if (err instanceof Error && err.name === "AbortError") {
        return { ok: false, error: "Cancelled by user." };
      }
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : `Unexpected error for ${contact.companyName}.`,
      };
    } finally {
      clearTimeout(timeoutId);
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null;
      }
    }
  }

  async function runBatchForContacts(list: HrContact[]) {
    if (!baseResumeMeta?.text.trim()) {
      setError("Please upload your base resume (.pdf, .docx, or .txt) first.");
      return;
    }
    if (list.length === 0) {
      setError(
        "No target companies selected. Select one or more rows in the Contacts tab first."
      );
      return;
    }

    cancelBatchRef.current = false;
    setGenerating(true);
    setError(null);
    setStatusNotice(null);

    let succeeded = 0;
    let failedCount = 0;

    for (let i = 0; i < list.length; i++) {
      if (cancelBatchRef.current) break;

      const contact = list[i];
      setProgress({
        current: i + 1,
        total: list.length,
        companyName: contact.companyName,
      });

      const outcome = await tailorAndSaveSingleCompany(contact);
      if (outcome.ok) {
        succeeded++;
      } else {
        if (cancelBatchRef.current && outcome.error === "Cancelled by user.") {
          break;
        }
        failedCount++;
        setFailedCompanies((prev) => {
          const rest = prev.filter((f) => f.contact.id !== contact.id);
          return [...rest, { contact, error: outcome.error }];
        });
      }
    }

    setGenerating(false);
    setProgress(null);

    if (succeeded > 0 || failedCount > 0) {
      setStatusNotice(
        `Saved ${succeeded} tailored resume${succeeded === 1 ? "" : "s"} immediately to browser storage${
          cancelBatchRef.current ? " (batch stopped early)" : ""
        }${failedCount > 0 ? ` · ${failedCount} failed (retry below)` : ""}.`
      );
    }
  }

  function handleStopBatch() {
    cancelBatchRef.current = true;
    activeAbortRef.current?.abort();
  }

  async function handleRetrySingle(item: FailedCompanyItem) {
    if (generating || retryingId) return;
    setRetryingId(item.contact.id);
    setError(null);

    const outcome = await tailorAndSaveSingleCompany(item.contact);
    if (outcome.ok) {
      setStatusNotice(
        `Saved ${outcome.meta.fileName} immediately to browser storage.`
      );
    } else {
      setFailedCompanies((prev) =>
        prev.map((f) =>
          f.contact.id === item.contact.id ? { ...f, error: outcome.error } : f
        )
      );
    }

    setRetryingId(null);
  }

  async function handleDownloadSingle(item: SavedTailoredResumeMeta) {
    const bytes = await loadTailoredResumeBytes(item.id);
    if (!bytes) {
      setError(
        `Saved file bytes for ${item.fileName} were not found in browser storage. Please re-generate.`
      );
      return;
    }
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: item.mimeType });
    triggerBlobDownload(blob, item.fileName);
  }

  async function handleDownloadAllZip() {
    if (tailoredResumes.length === 0) return;
    setZipping(true);
    setError(null);

    try {
      const files: Array<{ fileName: string; bytes: Uint8Array }> = [];
      for (const item of tailoredResumes) {
        const bytes = await loadTailoredResumeBytes(item.id);
        if (bytes) {
          files.push({ fileName: item.fileName, bytes });
        }
      }

      if (files.length === 0) {
        setError("No saved resume files available to zip.");
        return;
      }

      const zipBlob = await buildTailoredResumesZip(files);
      triggerBlobDownload(zipBlob, "tailored_hr_resumes.zip");
    } catch {
      setError("Failed to bundle tailored resumes into a .zip archive.");
    } finally {
      setZipping(false);
    }
  }

  async function handleDeleteSaved(id: string) {
    await deleteTailoredResume(id);
    setTailoredResumes((prev) => prev.filter((item) => item.id !== id));
  }

  async function handleCopyTailored(item: SavedTailoredResumeMeta) {
    const r = item.result;
    const text = [
      `${item.companyName} — ${r.domainFocus}`,
      "",
      "SUGGESTED HEADLINE / SUMMARY ALIGNMENT",
      r.suggestedHeadline,
      "",
      "SAFE TRANSFERABLE SKILLS ADDED / HIGHLIGHTED",
      r.safeSkillsToAdd.join(", "),
      "",
      "PRIORITIZED SKILLS",
      r.targetedSkills.join(", "),
      "",
      "FACT-PRESERVING BULLET REFINEMENTS",
      ...r.rewrittenBullets.map(
        (b) => `- [${b.originalFocus}] ${b.tailoredBullet}`
      ),
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left Column: Base Resume Upload & Auto-Synced Target Companies */}
      <div className="space-y-5 lg:col-span-5">
        {/* Base Resume Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-950">
                Base Resume (.pdf / .docx / .txt)
              </h2>
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                onChange={handleResumeUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={parsingFile}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {parsingFile ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5 text-emerald-400" />
                )}
                {baseResumeMeta ? "Replace File" : "Upload Resume"}
              </button>
            </div>
          </div>

          {baseResumeMeta && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs">
              <div className="flex items-center gap-2 truncate">
                <FileCheck2 className="h-4 w-4 shrink-0 text-emerald-700" />
                <span className="truncate font-mono font-semibold text-emerald-950">
                  {baseResumeMeta.fileName}
                </span>
              </div>
              <span className="rounded bg-white px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-emerald-800">
                {baseResumeMeta.format} ·{" "}
                {(baseResumeMeta.sizeBytes / 1024).toFixed(1)} KB
              </span>
            </div>
          )}

          <textarea
            rows={8}
            value={baseResumeMeta?.text ?? ""}
            onChange={(e) => handleManualTextEdit(e.target.value)}
            placeholder="Upload your .pdf, .docx, or .txt resume above (or paste base resume text here). Stored only in your browser."
            className="mt-3 w-full rounded-xl border border-slate-300 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
          />

          <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
            <strong>Format Preservation:</strong> Uploading{" "}
            <code className="font-mono">.docx</code> preserves your exact Word
            layout &amp; styles via XML patching;{" "}
            <code className="font-mono">.pdf</code> /{" "}
            <code className="font-mono">.txt</code> outputs a clean ATS{" "}
            <code className="font-mono">.pdf</code> keeping all original dates,
            degrees, and sections intact.
          </p>
        </div>

        {/* Auto-Synced Target Companies from Contact Manager */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-bold text-slate-950">
                Target Companies (From Contacts)
              </h2>
            </div>
            <button
              type="button"
              onClick={onJumpToContacts}
              className="text-[11px] font-semibold text-indigo-700 hover:underline"
            >
              Change Selection →
            </button>
          </div>

          {/* Scope Toggle */}
          <div className="mt-3.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setScope("selected")}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                scope === "selected"
                  ? "border-slate-950 bg-slate-950 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              Selected Row(s) (
              {checkedContacts.length > 0
                ? checkedContacts.length
                : selectedContact
                  ? 1
                  : 0}
              )
            </button>
            <button
              type="button"
              onClick={() => setScope("filtered")}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                scope === "filtered"
                  ? "border-slate-950 bg-slate-950 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              All Filtered ({filteredContacts.length})
            </button>
          </div>

          {/* Preview List of Target Companies (masked HR email) */}
          <div className="mt-3.5 max-h-52 space-y-1.5 overflow-y-auto pr-1">
            {targetContacts.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                Select or check one or more rows in the{" "}
                <strong>Contacts</strong> tab to auto-load target companies,
                roles, and categories.
              </p>
            ) : (
              targetContacts.map((c) => {
                const alreadySaved = savedByCompanyKey.has(
                  c.companyName.trim().toLowerCase()
                );
                return (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">
                        {c.companyName}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {c.role || "Auto-inferred role"} ·{" "}
                        {c.category || "Auto-inferred domain"}
                        {c.hrEmail ? ` · ${maskEmail(c.hrEmail)}` : ""}
                      </p>
                    </div>
                    {alreadySaved ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        Saved
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                        Pending
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Live Progress Bar */}
          {generating && progress && (
            <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50 p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-indigo-950">
                <span className="truncate">
                  Tailoring {progress.current} / {progress.total}:{" "}
                  {progress.companyName}
                </span>
                <button
                  type="button"
                  onClick={handleStopBatch}
                  className="ml-2 inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-[11px] text-rose-700 hover:bg-rose-50"
                >
                  <Square className="h-2.5 w-2.5 fill-current" />
                  Stop
                </button>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-indigo-200">
                <div
                  className="h-full bg-indigo-600 transition-all duration-300"
                  style={{
                    width: `${Math.round(
                      (progress.current / progress.total) * 100
                    )}%`,
                  }}
                />
              </div>
              <p className="mt-1.5 text-[10px] text-indigo-700">
                Each company saves immediately to IndexedDB as soon as it
                completes (45s timeout per company).
              </p>
            </div>
          )}

          {/* Per-Company Failure & Retry List */}
          {failedCompanies.length > 0 && (
            <div className="mt-3.5 rounded-xl border border-rose-200 bg-rose-50/80 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-900">
                  <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                  Failed Companies ({failedCompanies.length})
                </span>
                <button
                  type="button"
                  disabled={generating}
                  onClick={() =>
                    runBatchForContacts(failedCompanies.map((f) => f.contact))
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  Retry All
                </button>
              </div>
              <div className="mt-2 space-y-1.5">
                {failedCompanies.map((item) => (
                  <div
                    key={item.contact.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-rose-200/80 bg-white px-2.5 py-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">
                        {item.contact.companyName}
                      </p>
                      <p className="mt-0.5 text-rose-700">{item.error}</p>
                    </div>
                    <button
                      type="button"
                      disabled={generating || retryingId === item.contact.id}
                      onClick={() => handleRetrySingle(item)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                    >
                      {retryingId === item.contact.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3 w-3" />
                      )}
                      Retry
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {statusNotice && (
            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
              {statusNotice}
            </div>
          )}

          <button
            type="button"
            disabled={
              generating ||
              !baseResumeMeta?.text.trim() ||
              targetContacts.length === 0
            }
            onClick={() => runBatchForContacts(targetContacts)}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Auto-Generating Resumes...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 text-emerald-400" />
                Auto-Generate Tailored Resume
                {targetContacts.length === 1
                  ? ""
                  : `s (${targetContacts.length})`}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Right Column: Saved Company-Specific Tailored Resumes (Instant Updates) */}
      <div className="lg:col-span-7">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-950">
                Saved Company-Specific Resumes ({tailoredResumes.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Each file saves immediately to IndexedDB as soon as it finishes
                and auto-attaches in Email &amp; Send.
              </p>
            </div>

            {tailoredResumes.length > 0 && (
              <button
                type="button"
                disabled={zipping}
                onClick={handleDownloadAllZip}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {zipping ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Archive className="h-3.5 w-3.5 text-emerald-400" />
                )}
                Download All (.zip)
              </button>
            )}
          </div>

          {tailoredResumes.length === 0 ? (
            <div className="flex min-h-[380px] flex-col items-center justify-center px-6 py-12 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                <Sparkles className="h-6 w-6" />
              </span>
              <h3 className="mt-4 text-base font-bold text-slate-900">
                No Tailored Resumes Generated Yet
              </h3>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                Upload your <code className="font-mono">.pdf</code> or{" "}
                <code className="font-mono">.docx</code> resume on the left,
                pick one or more companies from your Contacts table, and click{" "}
                <strong>Auto-Generate Tailored Resumes</strong>. Each file
                appears here immediately upon completion as{" "}
                <code className="font-mono">&lt;CompanyName&gt;_Resume.pdf</code>{" "}
                / <code className="font-mono">.docx</code>.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {tailoredResumes.map((item) => {
                const isExpanded = expandedId === item.id;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 transition-colors hover:border-slate-300"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                            Saved
                          </span>
                          <span className="font-mono text-xs font-bold text-slate-950">
                            {item.fileName}
                          </span>
                          <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-indigo-800">
                            .{item.format} · {(item.sizeBytes / 1024).toFixed(1)}{" "}
                            KB
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-medium text-slate-700">
                          {item.companyName} ·{" "}
                          <span className="text-slate-500">
                            {item.result.domainFocus}
                          </span>
                        </p>
                        <p className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-slate-400">
                          <Clock className="h-3 w-3" />
                          Saved{" "}
                          {new Date(item.generatedAt).toLocaleString([], {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDownloadSingle(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download .{item.format}
                        </button>
                        <button
                          type="button"
                          onClick={() => onUseTailoredInEmail(item)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Email
                          <ArrowRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSaved(item.id)}
                          title="Delete saved resume"
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-300 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Safe Transferable Skills Added / Highlighted */}
                    {item.result.safeSkillsToAdd.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500">
                          Safe Skills Added:
                        </span>
                        {item.result.safeSkillsToAdd.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-900"
                          >
                            + {skill}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Expand / Collapse Full Suggestions */}
                    <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(isExpanded ? null : item.id)
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            Hide Details
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            Inspect Headline, Bullets &amp; Keyword Checklist
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyTailored(item)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-950"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy Notes
                          </>
                        )}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                            Headline / Summary Alignment
                          </p>
                          <p className="mt-1 text-slate-800">
                            {item.result.suggestedHeadline}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                            Fact-Preserving Bullet Refinements
                          </p>
                          <ul className="mt-1.5 space-y-1.5 text-slate-700">
                            {item.result.rewrittenBullets.map((b, idx) => (
                              <li key={idx} className="leading-relaxed">
                                <span className="font-semibold text-slate-900">
                                  [{b.originalFocus}]
                                </span>{" "}
                                {b.tailoredBullet}
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                            Keyword Checklist
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {item.result.keywordGapChecklist.map((k, idx) => (
                              <span
                                key={idx}
                                title={k.action}
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  k.status === "present"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : k.status === "partial"
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-rose-100 text-rose-800"
                                }`}
                              >
                                {k.keyword} ({k.status})
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
