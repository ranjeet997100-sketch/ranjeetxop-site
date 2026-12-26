"use client";

import { ChangeEvent, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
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
  UserCheck,
} from "lucide-react";
import { maskEmail, splitFullName } from "@/lib/format";
import {
  buildCompanyTailoredResumeFile,
  buildTailoredResumesZip,
  triggerBlobDownload,
} from "@/lib/resumeBuilder";
import {
  buildTailoredRecordId,
  deleteTailoredResume,
  loadBaseResume,
  loadTailoredResumeBytes,
  saveBaseResume,
  saveTailoredResume,
  saveUserProfile,
} from "@/lib/resumeStore";
import {
  BaseResumeFormat,
  HrContact,
  PdfLayoutInfo,
  SavedTailoredResumeMeta,
  StoredBaseResumeMeta,
  TailoredResumeResult,
  UserResumeProfile,
} from "@/lib/types";

const COMPANY_REQUEST_TIMEOUT_MS = 45_000;

interface FailedCompanyItem {
  contact: HrContact;
  error: string;
}

interface ResumeTailorPanelProps {
  userKey: string;
  activeGmailEmail: string | null;
  userProfile: UserResumeProfile | null;
  onUserProfileUpdated: (profile: UserResumeProfile) => void;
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
  userKey,
  activeGmailEmail,
  userProfile,
  onUserProfileUpdated,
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
  const { data: session } = useSession();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cancelBatchRef = useRef(false);
  const activeAbortRef = useRef<AbortController | null>(null);

  const [scope, setScope] = useState<"selected" | "filtered">("selected");
  const [showProfileEditor, setShowProfileEditor] = useState(false);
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
        profile?: UserResumeProfile;
        pdfLayout?: PdfLayoutInfo | null;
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
          pdfLayout: data.pdfLayout ?? null,
        };

        // Ensure firstName/lastName fallback cleanly to Google profile name if resume header lacked a name
        const fallbackFromGoogle = splitFullName(session?.user?.name || "");
        const extractedProfile: UserResumeProfile = data.profile
          ? {
              ...data.profile,
              firstName: data.profile.firstName || fallbackFromGoogle.firstName,
              lastName: data.profile.lastName || fallbackFromGoogle.lastName,
              fullName:
                data.profile.fullName ||
                session?.user?.name ||
                [data.profile.firstName, data.profile.lastName]
                  .filter(Boolean)
                  .join(" "),
              updatedAt: new Date().toISOString(),
            }
          : {
              firstName: fallbackFromGoogle.firstName,
              lastName: fallbackFromGoogle.lastName,
              fullName: session?.user?.name || "",
              defaultRole: "",
              skills: [],
              summary: "",
              updatedAt: new Date().toISOString(),
            };

        await Promise.all([
          saveBaseResume(userKey, meta, rawBytes),
          saveUserProfile(userKey, extractedProfile),
        ]);

        onBaseResumeUpdated(meta, rawBytes);
        onUserProfileUpdated(extractedProfile);
        setStatusNotice(
          `Saved "${meta.fileName}" and extracted profile (${
            extractedProfile.fullName || "Candidate"
          }) under ${activeGmailEmail || "local profile"}. You won't need to upload again.`
        );
      }
    } catch {
      setError("Network error while parsing uploaded resume file.");
    } finally {
      setParsingFile(false);
      e.target.value = "";
    }
  }

  async function handleProfileFieldUpdate(
    patch: Partial<Pick<UserResumeProfile, "firstName" | "lastName" | "defaultRole">>
  ) {
    const base: UserResumeProfile = userProfile ?? {
      firstName: "",
      lastName: "",
      fullName: "",
      defaultRole: "",
      skills: [],
      summary: "",
      updatedAt: new Date().toISOString(),
    };
    const nextFirst = patch.firstName !== undefined ? patch.firstName : base.firstName;
    const nextLast = patch.lastName !== undefined ? patch.lastName : base.lastName;
    const updated: UserResumeProfile = {
      ...base,
      ...patch,
      fullName: [nextFirst, nextLast].filter(Boolean).join(" ").trim() || base.fullName,
      updatedAt: new Date().toISOString(),
    };
    await saveUserProfile(userKey, updated);
    onUserProfileUpdated(updated);
  }

  /**
   * Tailors ONLY the Skills section for a single company with a strict timeout,
   * builds the format-preserving file with exact `firstname_lastname_companyname_resume.<ext>` name,
   * saves immediately to user-scoped IndexedDB, and renders in the right-hand list instantly.
   */
  async function tailorAndSaveSingleCompany(
    contact: HrContact
  ): Promise<
    { ok: true; meta: SavedTailoredResumeMeta } | { ok: false; error: string }
  > {
    if (!baseResumeMeta?.text.trim()) {
      return { ok: false, error: "Please upload your base resume first." };
    }

    const controller = new AbortController();
    activeAbortRef.current = controller;
    let timedOut = false;

    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, COMPANY_REQUEST_TIMEOUT_MS);

    try {
      const effectiveRole = contact.role || userProfile?.defaultRole || "";
      const res = await fetch("/api/tailor-resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          resumeText: baseResumeMeta.text,
          companyName: contact.companyName,
          role: effectiveRole,
          category: contact.category,
          corporateOfficeLocation: contact.corporateOfficeLocation,
          existingSkills: userProfile?.skills ?? [],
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

      const fallbackName = splitFullName(
        userProfile?.fullName || session?.user?.name || ""
      );
      const firstName = userProfile?.firstName || fallbackName.firstName;
      const lastName = userProfile?.lastName || fallbackName.lastName;

      // Ensure original binary bytes are present (reload from IndexedDB if needed)
      let resolvedBaseBytes = baseResumeBytes;
      if (
        (baseResumeMeta.format === "pdf" || baseResumeMeta.format === "docx") &&
        (!resolvedBaseBytes || resolvedBaseBytes.byteLength === 0)
      ) {
        const reloaded = await loadBaseResume(userKey);
        if (reloaded.bytes && reloaded.bytes.byteLength > 0) {
          resolvedBaseBytes = reloaded.bytes;
          onBaseResumeUpdated(baseResumeMeta, reloaded.bytes);
        }
      }

      // Ensure cached older PDFs also get exact coordinate layout detection before tailoring
      let resolvedPdfLayout = baseResumeMeta.pdfLayout ?? null;
      if (
        baseResumeMeta.format === "pdf" &&
        !resolvedPdfLayout &&
        resolvedBaseBytes &&
        resolvedBaseBytes.byteLength > 0
      ) {
        try {
          const copy = new Uint8Array(resolvedBaseBytes.byteLength);
          copy.set(resolvedBaseBytes);
          const inspectForm = new FormData();
          inspectForm.append(
            "file",
            new File([copy.buffer], baseResumeMeta.fileName, {
              type: "application/pdf",
            })
          );
          const inspectRes = await fetch("/api/inspect-pdf", {
            method: "POST",
            body: inspectForm,
          });
          if (inspectRes.ok) {
            const inspectData = (await inspectRes.json()) as {
              layout?: PdfLayoutInfo;
            };
            if (inspectData.layout) {
              resolvedPdfLayout = inspectData.layout;
              const updatedMeta: StoredBaseResumeMeta = {
                ...baseResumeMeta,
                pdfLayout: resolvedPdfLayout,
              };
              await saveBaseResume(userKey, updatedMeta, resolvedBaseBytes);
              onBaseResumeUpdated(updatedMeta, resolvedBaseBytes);
            }
          }
        } catch {
          // Graceful fallback to bottom-of-page Option B if inspect fails
        }
      }

      const built = await buildCompanyTailoredResumeFile({
        firstName,
        lastName,
        companyName: contact.companyName,
        baseFormat: baseResumeMeta.format,
        baseBytes: resolvedBaseBytes,
        baseResumeText: baseResumeMeta.text,
        tailor: data.result,
        pdfLayout: resolvedPdfLayout,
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
        role: effectiveRole,
        category: contact.category,
        generatedAt: new Date().toISOString(),
        sizeBytes: built.bytes.byteLength,
        result: data.result,
      };

      // Immediately persist under user's Gmail namespace and update UI right away
      await saveTailoredResume(userKey, meta, built.bytes);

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
          error: `Timed out after ${
            COMPANY_REQUEST_TIMEOUT_MS / 1000
          }s while waiting for Gemini.`,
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
        `Saved ${succeeded} skills-tailored resume${
          succeeded === 1 ? "" : "s"
        } immediately${cancelBatchRef.current ? " (batch stopped early)" : ""}${
          failedCount > 0 ? ` · ${failedCount} failed (retry below)` : ""
        }.`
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
      setStatusNotice(`Saved ${outcome.meta.fileName} immediately.`);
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
    await deleteTailoredResume(userKey, id);
    setTailoredResumes((prev) => prev.filter((item) => item.id !== id));
  }

  async function handleCopyTailored(item: SavedTailoredResumeMeta) {
    const r = item.result;
    const text = [
      `${item.fileName} — ${r.domainFocus}`,
      "",
      "SAFE TRANSFERABLE SKILLS ADDED (SKILLS SECTION ONLY)",
      r.safeSkillsAdded.join(", "),
      "",
      "COMPLETE UPDATED SKILLS SECTION",
      r.updatedSkillsSection.join(", "),
      "",
      "ALIGNMENT NOTE",
      r.skillsRationale,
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
      {/* Left Column: Auto-Saved Per-Gmail Resume Profile & Target Companies */}
      <div className="space-y-5 lg:col-span-5">
        {/* Per-Gmail Saved Resume Profile Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2">
              {baseResumeMeta ? (
                <UserCheck className="h-4 w-4 text-emerald-600" />
              ) : (
                <FileText className="h-4 w-4 text-indigo-600" />
              )}
              <div>
                <h2 className="text-sm font-bold text-slate-950">
                  {baseResumeMeta
                    ? "Saved Resume Profile"
                    : "Upload Base Resume (.pdf / .docx / .txt)"}
                </h2>
                <p className="font-mono text-[10px] text-slate-500">
                  Scoped to: {activeGmailEmail || "Local browser profile"}
                </p>
              </div>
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
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${
                  baseResumeMeta
                    ? "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    : "bg-slate-950 text-white hover:bg-slate-800"
                }`}
              >
                {parsingFile ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload
                    className={`h-3.5 w-3.5 ${
                      baseResumeMeta ? "text-slate-500" : "text-emerald-400"
                    }`}
                  />
                )}
                {parsingFile
                  ? "Extracting..."
                  : baseResumeMeta
                    ? "Replace Resume"
                    : "Upload Resume"}
              </button>
            </div>
          </div>

          {!baseResumeMeta ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center">
              <p className="text-xs font-semibold text-slate-800">
                Upload once — auto-saved to your Gmail profile
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                We extract your name, headline role, and current skills
                automatically and save your original file locally under{" "}
                <code className="font-mono">
                  {activeGmailEmail || "local"}
                </code>
                . Work history, dates, and degrees are never altered.
              </p>
              <button
                type="button"
                disabled={parsingFile}
                onClick={() => fileInputRef.current?.click()}
                className="mt-3.5 inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {parsingFile ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5 text-emerald-400" />
                )}
                Choose .pdf, .docx, or .txt
              </button>
            </div>
          ) : (
            <div className="mt-3.5 space-y-3">
              {/* Saved Resume Status Banner */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <FileCheck2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-emerald-950">
                      {userProfile?.fullName || "Saved Base Resume"}
                    </p>
                    <p className="truncate font-mono text-[10px] text-emerald-800">
                      {baseResumeMeta.fileName} ·{" "}
                      {baseResumeMeta.format.toUpperCase()} ·{" "}
                      {(baseResumeMeta.sizeBytes / 1024).toFixed(1)} KB
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  Auto-Saved
                </span>
              </div>

              {userProfile?.defaultRole && (
                <div className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">
                    Default Role:
                  </span>{" "}
                  {userProfile.defaultRole}
                </div>
              )}

              {userProfile && userProfile.skills.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold text-slate-500">
                    Current Base Skills ({userProfile.skills.length})
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {userProfile.skills.slice(0, 12).map((s) => (
                      <span
                        key={s}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700"
                      >
                        {s}
                      </span>
                    ))}
                    {userProfile.skills.length > 12 && (
                      <span className="px-1.5 py-0.5 text-[11px] text-slate-400">
                        +{userProfile.skills.length - 12} more
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Optional Collapsible Profile Details */}
              <div className="border-t border-slate-100 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProfileEditor((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-950"
                >
                  {showProfileEditor ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      Hide Name / Role Settings
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      Edit Extracted Name / Default Role
                    </>
                  )}
                </button>

                {showProfileEditor && (
                  <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        First Name (Filename)
                      </label>
                      <input
                        type="text"
                        value={userProfile?.firstName ?? ""}
                        onChange={(e) =>
                          handleProfileFieldUpdate({
                            firstName: e.target.value,
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Last Name (Filename)
                      </label>
                      <input
                        type="text"
                        value={userProfile?.lastName ?? ""}
                        onChange={(e) =>
                          handleProfileFieldUpdate({ lastName: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Default Target Role
                      </label>
                      <input
                        type="text"
                        value={userProfile?.defaultRole ?? ""}
                        onChange={(e) =>
                          handleProfileFieldUpdate({
                            defaultRole: e.target.value,
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              <p className="text-[11px] leading-relaxed text-slate-500">
                <strong>Strict Skills-Only Mode:</strong> Only safe transferable
                skills inside your Skills section are updated. Experience
                bullets, job titles, dates, degrees, and original layout remain
                untouched.
              </p>
            </div>
          )}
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
                <strong>Contacts</strong> tab to auto-load target companies.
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
                        {c.role || userProfile?.defaultRole || "Domain-aligned"}{" "}
                        · {c.category || "Auto-inferred domain"}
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
                Each company saves immediately to your Gmail-scoped storage as
                soon as it completes (45s timeout).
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
                Auto-Generate Skills-Tailored Resume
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
                Stored privately for{" "}
                <span className="font-mono font-medium text-slate-700">
                  {activeGmailEmail || "this browser"}
                </span>{" "}
                as{" "}
                <code className="font-mono text-[11px]">
                  firstname_lastname_company_resume.{baseResumeMeta?.format === "docx" ? "docx" : "pdf"}
                </code>
                .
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
                Upload your base resume once on the left, select target
                companies in Contacts, and click{" "}
                <strong>Auto-Generate Skills-Tailored Resumes</strong>. Each
                file saves immediately as{" "}
                <code className="font-mono">
                  firstname_lastname_companyname_resume.pdf
                </code>{" "}
                (or <code className="font-mono">.docx</code>) and auto-attaches
                in Email &amp; Send.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {tailoredResumes.map((item) => {
                const isExpanded = expandedId === item.id;
                const safeSkills = item.result.safeSkillsAdded ?? [];
                const updatedSkills = item.result.updatedSkillsSection ?? [];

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
                          <span className="break-all font-mono text-xs font-bold text-slate-950">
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

                    {/* Safe Transferable Skills Added (Skills Section Only) */}
                    {safeSkills.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500">
                          Skills Added:
                        </span>
                        {safeSkills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-900"
                          >
                            + {skill}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Expand / Collapse Skills Details */}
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
                            Hide Skills Diff
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            Inspect Updated Skills Section &amp; Rationale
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
                            Copy Skills
                          </>
                        )}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                            Updated Skills Section (All Other Sections Unchanged)
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {updatedSkills.map((s) => (
                              <span
                                key={s}
                                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-800"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        </div>

                        {item.result.skillsRationale && (
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                              Domain Alignment Rationale
                            </p>
                            <p className="mt-1 leading-relaxed text-slate-700">
                              {item.result.skillsRationale}
                            </p>
                          </div>
                        )}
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
