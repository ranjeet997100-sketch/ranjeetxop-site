"use client";

import { ChangeEvent, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import {
  AlertCircle,
  Archive,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileCheck2,
  FileText,
  Loader2,
  Trash2,
  Upload,
  UserCheck,
} from "lucide-react";
import { maskEmail, splitFullName } from "@/lib/format";
import {
  buildRenamedOriginalResumeFile,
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
  SavedTailoredResumeMeta,
  StoredBaseResumeMeta,
  UserResumeProfile,
} from "@/lib/types";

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

  const [scope, setScope] = useState<"selected" | "filtered">("selected");
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [parsingFile, setParsingFile] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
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
        error?: string;
      };

      if (!res.ok || !data.text) {
        setError(data.error || "Failed to read uploaded resume file.");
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
            file.type ||
            (format === "pdf"
              ? "application/pdf"
              : format === "docx"
                ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                : "text/plain"),
          text: data.text,
          uploadedAt: new Date().toISOString(),
          sizeBytes: rawBytes.byteLength,
        };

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
          `Saved original "${meta.fileName}" (${(
            meta.sizeBytes / 1024
          ).toFixed(1)} KB) and profile (${
            extractedProfile.fullName || "Candidate"
          }) under ${activeGmailEmail || "local profile"}.`
        );
      }
    } catch {
      setError("Network error while reading uploaded resume file.");
    } finally {
      setParsingFile(false);
      e.target.value = "";
    }
  }

  async function handleProfileFieldUpdate(
    patch: Partial<
      Pick<UserResumeProfile, "firstName" | "lastName" | "defaultRole">
    >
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
    const nextFirst =
      patch.firstName !== undefined ? patch.firstName : base.firstName;
    const nextLast =
      patch.lastName !== undefined ? patch.lastName : base.lastName;
    const updated: UserResumeProfile = {
      ...base,
      ...patch,
      fullName:
        [nextFirst, nextLast].filter(Boolean).join(" ").trim() || base.fullName,
      updatedAt: new Date().toISOString(),
    };
    await saveUserProfile(userKey, updated);
    onUserProfileUpdated(updated);
  }

  /**
   * Instantly creates a byte-identical untouched copy of the user's original resume
   * renamed strictly to `firstname_lastname_companyname_resume.<ext>` for each target company.
   */
  async function handlePrepareAndRenameBatch() {
    if (!baseResumeMeta) {
      setError("Please upload your base resume (.pdf, .docx, or .txt) first.");
      return;
    }
    if (targetContacts.length === 0) {
      setError(
        "No target companies selected. Select one or more rows in the Contacts tab first."
      );
      return;
    }

    setPreparing(true);
    setError(null);
    setStatusNotice(null);

    try {
      let resolvedBaseBytes = baseResumeBytes;
      if (!resolvedBaseBytes || resolvedBaseBytes.byteLength === 0) {
        const reloaded = await loadBaseResume(userKey);
        if (reloaded.bytes && reloaded.bytes.byteLength > 0) {
          resolvedBaseBytes = reloaded.bytes;
          onBaseResumeUpdated(baseResumeMeta, reloaded.bytes);
        }
      }

      const fallbackName = splitFullName(
        userProfile?.fullName || session?.user?.name || ""
      );
      const firstName = userProfile?.firstName || fallbackName.firstName;
      const lastName = userProfile?.lastName || fallbackName.lastName;

      let preparedCount = 0;

      for (const contact of targetContacts) {
        const effectiveRole = contact.role || userProfile?.defaultRole || "";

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
          role: effectiveRole,
          category: contact.category,
          generatedAt: new Date().toISOString(),
          sizeBytes: built.bytes.byteLength,
        };

        await saveTailoredResume(userKey, meta, built.bytes);

        setTailoredResumes((prev) => {
          const withoutOld = prev.filter((item) => item.id !== meta.id);
          return [meta, ...withoutOld];
        });

        preparedCount++;
      }

      setStatusNotice(
        `Prepared ${preparedCount} untouched renamed resume${
          preparedCount === 1 ? "" : "s"
        } ready to download or auto-attach in Email & Send.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to prepare renamed resumes."
      );
    } finally {
      setPreparing(false);
    }
  }

  async function handleDownloadSingle(item: SavedTailoredResumeMeta) {
    const bytes = await loadTailoredResumeBytes(item.id);
    if (!bytes) {
      setError(
        `Saved file bytes for ${item.fileName} were not found in browser storage. Please click Prepare & Rename again.`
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
      setError("Failed to bundle prepared resumes into a .zip archive.");
    } finally {
      setZipping(false);
    }
  }

  async function handleDeleteSaved(id: string) {
    await deleteTailoredResume(userKey, id);
    setTailoredResumes((prev) => prev.filter((item) => item.id !== id));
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
                    ? "Saved Original Resume"
                    : "Upload Original Resume (.pdf / .docx / .txt)"}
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
                  ? "Reading..."
                  : baseResumeMeta
                    ? "Replace Resume"
                    : "Upload Resume"}
              </button>
            </div>
          </div>

          {!baseResumeMeta ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center">
              <p className="text-xs font-semibold text-slate-800">
                Upload once — forwarded 100% untouched
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                We store your exact original resume file locally under{" "}
                <code className="font-mono">
                  {activeGmailEmail || "local"}
                </code>{" "}
                and extract your profile for outreach emails. Your PDF/DOCX
                content and layout are never modified — only renamed per
                company.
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
                      {userProfile?.fullName || "Saved Original Resume"}
                    </p>
                    <p className="truncate font-mono text-[10px] text-emerald-800">
                      {baseResumeMeta.fileName} ·{" "}
                      {baseResumeMeta.format.toUpperCase()} ·{" "}
                      {(baseResumeMeta.sizeBytes / 1024).toFixed(1)} KB
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  Untouched Original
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
                <strong>Zero-Modification Guarantee:</strong> Your original
                uploaded file bytes are preserved identically and only renamed
                as{" "}
                <code className="font-mono">
                  firstname_lastname_companyname_resume.{baseResumeMeta.format}
                </code>
                .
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
                <strong>Contacts</strong> tab to prepare renamed resumes.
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
                        {c.role || userProfile?.defaultRole || "Target Role"}
                        {c.hrEmail ? ` · ${maskEmail(c.hrEmail)}` : ""}
                      </p>
                    </div>
                    {alreadySaved ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        Ready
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
              preparing || !baseResumeMeta || targetContacts.length === 0
            }
            onClick={handlePrepareAndRenameBatch}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {preparing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Preparing Renamed Resumes...
              </>
            ) : (
              <>
                <FileCheck2 className="h-4 w-4 text-emerald-400" />
                Prepare &amp; Rename Resume
                {targetContacts.length === 1
                  ? ""
                  : `s (${targetContacts.length})`}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Right Column: Saved Renamed Original Resumes */}
      <div className="lg:col-span-7">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-950">
                Prepared Company Resumes ({tailoredResumes.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Exact untouched original files saved under{" "}
                <span className="font-mono font-medium text-slate-700">
                  {activeGmailEmail || "this browser"}
                </span>{" "}
                and auto-attached in Email &amp; Send.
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
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <FileCheck2 className="h-6 w-6" />
              </span>
              <h3 className="mt-4 text-base font-bold text-slate-900">
                No Company Resumes Prepared Yet
              </h3>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                Upload your original resume once on the left, select target
                companies in Contacts, and click{" "}
                <strong>Prepare &amp; Rename Resume</strong>. Your exact
                original file will be saved immediately as{" "}
                <code className="font-mono">
                  firstname_lastname_companyname_resume.pdf
                </code>{" "}
                and auto-attached when sending emails.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {tailoredResumes.map((item) => (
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
                        {item.companyName}
                        {item.role ? (
                          <span className="text-slate-500"> · {item.role}</span>
                        ) : null}
                        <span className="text-slate-400">
                          {" "}
                          · Original file untouched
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
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
