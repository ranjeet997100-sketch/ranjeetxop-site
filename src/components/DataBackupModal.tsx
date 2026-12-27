"use client";

import { ChangeEvent, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { exportContactsToExcel } from "@/lib/excel";
import { triggerBlobDownload } from "@/lib/resumeBuilder";
import { parseWorkspaceBackupJson } from "@/lib/resumeStore";
import {
  DailySendStats,
  HrContact,
  ImportedSummaryMetrics,
  UserResumeProfile,
  WorkspaceBackupPayload,
} from "@/lib/types";

interface DataBackupModalProps {
  open: boolean;
  onClose: () => void;
  activeGmailEmail: string | null;
  contacts: HrContact[];
  importedSummary: ImportedSummaryMetrics | null;
  userProfile: UserResumeProfile | null;
  outreachNotes: string;
  dailyStats: DailySendStats;
  onRestoreBackup: (payload: WorkspaceBackupPayload) => Promise<void>;
}

export default function DataBackupModal({
  open,
  onClose,
  activeGmailEmail,
  contacts,
  importedSummary,
  userProfile,
  outreachNotes,
  dailyStats,
  onRestoreBackup,
}: DataBackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!open) return null;

  function handleExportJson() {
    setError(null);
    const payload: WorkspaceBackupPayload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      userEmail: activeGmailEmail,
      contacts,
      importedSummary,
      userProfile,
      outreachNotes,
      dailyStats,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerBlobDownload(blob, `hr_outreach_backup_${dateStamp}.json`);
    setNotice(
      `Exported ${contacts.length} contacts, profile, and sending stats (.json). No OAuth tokens were included.`
    );
  }

  async function handleImportJson(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setNotice(null);

    try {
      const text = await file.text();
      const payload = parseWorkspaceBackupJson(text);
      await onRestoreBackup(payload);
      setNotice(
        `Restored ${payload.contacts.length} contacts${
          payload.userProfile?.fullName
            ? ` and profile (${payload.userProfile.fullName})`
            : ""
        } to ${activeGmailEmail || "this browser"}.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to import backup JSON."
      );
    } finally {
      e.target.value = "";
    }
  }

  function handleExportFullExcel() {
    setError(null);
    const dateStamp = new Date().toISOString().slice(0, 10);
    exportContactsToExcel(
      contacts,
      `hr_outreach_full_report_${dateStamp}.xlsx`,
      true
    );
    setNotice(
      "Downloaded full Excel report including sent timestamps, Follow-up Due flags, and reply/interview status."
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-backup-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950 text-emerald-400">
              <Database className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="data-backup-title"
                className="text-base font-bold text-slate-950"
              >
                Data &amp; Cross-Device Backup
              </h2>
              <p className="text-xs text-slate-500">
                Workspace data lives privately in your browser under{" "}
                <span className="font-mono text-slate-700">
                  {activeGmailEmail || "local profile"}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backup modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-3">
          {/* Export Workspace JSON */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-start gap-2.5">
              <FileJson className="mt-0.5 h-4.5 w-4.5 shrink-0 text-indigo-600" />
              <div>
                <p className="text-xs font-bold text-slate-950">
                  Export Workspace Backup (.json)
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Saves contacts, status history, extracted profile, and notes.
                  Never exports OAuth tokens.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" />
              Export JSON
            </button>
          </div>

          {/* Import Workspace JSON */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-start gap-2.5">
              <Upload className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-600" />
              <div>
                <p className="text-xs font-bold text-slate-950">
                  Import Workspace (.json)
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Restore your full workspace on a new laptop or phone after
                  signing into the same Gmail.
                </p>
              </div>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportJson}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                <Upload className="h-3.5 w-3.5" />
                Import JSON
              </button>
            </div>
          </div>

          {/* Export Full Report Excel */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-start gap-2.5">
              <FileSpreadsheet className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-700" />
              <div>
                <p className="text-xs font-bold text-slate-950">
                  Export Full Report (.xlsx)
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Downloads tracker + sent timestamps + Follow-up Due flags +
                  Reply/Interview/Bounce summary.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleExportFullExcel}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              <Download className="h-3.5 w-3.5" />
              Export .xlsx
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{notice}</span>
          </div>
        )}

        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Zero server database storage · 100% client-owned backups
          </span>
          <button
            type="button"
            onClick={onClose}
            className="font-semibold text-slate-700 hover:text-slate-950"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
