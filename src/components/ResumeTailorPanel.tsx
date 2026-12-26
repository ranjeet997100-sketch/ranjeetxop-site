"use client";

import { ChangeEvent, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  FileText,
  Loader2,
  Sparkles,
  Upload,
} from "lucide-react";
import { HrContact, TailoredResumeResult } from "@/lib/types";

interface ResumeTailorPanelProps {
  baseResumeText: string;
  setBaseResumeText: (value: string) => void;
  selectedContact: HrContact | null;
  targetCompany: string;
  setTargetCompany: (value: string) => void;
  targetRole: string;
  setTargetRole: (value: string) => void;
  jobDescription: string;
  setJobDescription: (value: string) => void;
  tailorResult: TailoredResumeResult | null;
  setTailorResult: (result: TailoredResumeResult | null) => void;
  onFeedToEmailGenerator: (highlights: string) => void;
}

export default function ResumeTailorPanel({
  baseResumeText,
  setBaseResumeText,
  selectedContact,
  targetCompany,
  setTargetCompany,
  targetRole,
  setTargetRole,
  jobDescription,
  setJobDescription,
  tailorResult,
  setTailorResult,
  onFeedToEmailGenerator,
}: ResumeTailorPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [parsingFile, setParsingFile] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  async function handleResumeUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setParsingFile(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/parse-resume", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        text?: string;
        fileName?: string;
        error?: string;
      };

      if (!res.ok || !data.text) {
        setError(data.error || "Failed to extract text from resume file.");
      } else {
        setBaseResumeText(data.text);
        setUploadedFileName(data.fileName || file.name);
      }
    } catch {
      setError("Network error while uploading resume file.");
    } finally {
      setParsingFile(false);
      e.target.value = "";
    }
  }

  async function handleTailor() {
    if (!baseResumeText.trim()) {
      setError("Please paste or upload your base resume text first.");
      return;
    }
    if (!jobDescription.trim() && !targetCompany.trim()) {
      setError("Please provide a target Company Name or Job Description snippet.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/tailor-resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeText: baseResumeText,
          companyName: targetCompany,
          targetRole,
          jobDescription,
        }),
      });

      const data = (await res.json()) as {
        result?: TailoredResumeResult;
        error?: string;
      };

      if (!res.ok || !data.result) {
        setError(data.error || "Gemini failed to generate resume suggestions.");
      } else {
        setTailorResult(data.result);
      }
    } catch {
      setError("Network error while calling /api/tailor-resume.");
    } finally {
      setLoading(false);
    }
  }

  function buildCopyableText(result: TailoredResumeResult): string {
    const bullets = result.rewrittenBullets
      .map((b) => `- [${b.originalFocus}] ${b.tailoredBullet}`)
      .join("\n");

    const gaps = result.keywordGapChecklist
      .map((k) => `- ${k.keyword} (${k.status.toUpperCase()}): ${k.action}`)
      .join("\n");

    return [
      `SUGGESTED HEADLINE / SUMMARY TWEAK`,
      result.suggestedHeadline,
      "",
      `TARGETED SKILLS TO HIGHLIGHT / REORDER`,
      result.targetedSkills.join(", "),
      "",
      `REWRITTEN ATS BULLET POINTS`,
      bullets,
      "",
      `KEYWORD GAP CHECKLIST`,
      gaps,
    ].join("\n");
  }

  async function handleCopyTailored() {
    if (!tailorResult) return;
    try {
      await navigator.clipboard.writeText(buildCopyableText(tailorResult));
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2000);
    } catch {
      setError("Could not copy to clipboard in this browser context.");
    }
  }

  function handleSendHighlightsToEmail() {
    if (!tailorResult) return;
    const combined = [
      tailorResult.outreachHighlights,
      "",
      `Suggested positioning: ${tailorResult.suggestedHeadline}`,
      `Key aligned skills: ${tailorResult.targetedSkills.slice(0, 8).join(", ")}`,
    ].join("\n");
    onFeedToEmailGenerator(combined);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Inputs */}
      <div className="space-y-5 lg:col-span-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-950">
                Base Resume Input
              </h2>
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.docx,.md"
                onChange={handleResumeUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={parsingFile}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {parsingFile ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                Upload .txt / .docx
              </button>
            </div>
          </div>

          {uploadedFileName && (
            <p className="mt-2 font-mono text-[11px] text-emerald-700">
              Loaded: {uploadedFileName}
            </p>
          )}

          <textarea
            rows={9}
            value={baseResumeText}
            onChange={(e) => setBaseResumeText(e.target.value)}
            placeholder="Paste your base resume text here (stored locally in your browser only — never shown publicly)..."
            className="mt-3 w-full rounded-xl border border-slate-300 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
          />
          <p className="mt-1.5 text-[11px] text-slate-500">
            Strict factuality mode: Gemini preserves your original structure and
            never fabricates roles, degrees, or metrics.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
            <h2 className="text-sm font-bold text-slate-950">
              Target Company &amp; JD Snippet
            </h2>
            {selectedContact && (
              <button
                type="button"
                onClick={() => {
                  setTargetCompany(selectedContact.companyName);
                  if (selectedContact.role) setTargetRole(selectedContact.role);
                }}
                className="text-[11px] font-semibold text-indigo-700 hover:underline"
              >
                Sync from {selectedContact.companyName}
              </button>
            )}
          </div>

          <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="tailor-company"
                className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Target Company
              </label>
              <input
                id="tailor-company"
                type="text"
                value={targetCompany}
                onChange={(e) => setTargetCompany(e.target.value)}
                placeholder="e.g., Razorpay, HDFC Bank"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="tailor-role"
                className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Target Role
              </label>
              <input
                id="tailor-role"
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g., KYC & FinTech Ops Analyst"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-3.5">
            <label
              htmlFor="tailor-jd"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Job Description (JD) Snippet
            </label>
            <textarea
              id="tailor-jd"
              rows={6}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste key responsibilities, required skills, KYC/documentation/FinTech ops/analyst keywords..."
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={handleTailor}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-slate-800 disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyzing Resume &amp; JD with Gemini...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 text-emerald-400" />
                Generate ATS Tailoring Suggestions
              </>
            )}
          </button>
        </div>
      </div>

      {/* Right: Output */}
      <div className="lg:col-span-7">
        {!tailorResult ? (
          <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/70 p-8 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Sparkles className="h-6 w-6" />
            </span>
            <h3 className="mt-4 text-base font-bold text-slate-900">
              ATS Resume Tailoring Output
            </h3>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
              Paste or upload your base resume alongside a target JD snippet to
              generate a headline tweak, reordered skills, truthful rewritten
              bullets, and a keyword gap checklist.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-950 px-4 py-3 text-white">
              <span className="text-xs font-semibold">
                Tailored Suggestions Ready
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyTailored}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-800"
                >
                  {copiedAll ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Tailored Section
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleSendHighlightsToEmail}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  Use in Email Generator
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* 1. Headline / Summary Tweak */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                1. Suggested Headline / Summary Tweak
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-800">
                {tailorResult.suggestedHeadline}
              </p>
            </div>

            {/* 2. Targeted Skills */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                2. Targeted Skills to Highlight or Reorder
              </h3>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {tailorResult.targetedSkills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-xs font-semibold text-indigo-900"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>

            {/* 3. Rewritten Bullet Points */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                3. Rewritten ATS Bullet Points (Fact-Preserving)
              </h3>
              <div className="mt-3 space-y-3">
                {tailorResult.rewrittenBullets.map((item, idx) => (
                  <div
                    key={`${item.originalFocus}-${idx}`}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5"
                  >
                    <p className="font-mono text-[11px] font-semibold text-slate-500">
                      {item.originalFocus}
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-900">
                      • {item.tailoredBullet}
                    </p>
                    <p className="mt-1.5 text-[11px] text-emerald-800">
                      JD Alignment: {item.jdAlignment}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* 4. Keyword Gap Checklist */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                4. Keyword Gap Checklist
              </h3>
              <div className="mt-3 divide-y divide-slate-100">
                {tailorResult.keywordGapChecklist.map((gap, idx) => (
                  <div
                    key={`${gap.keyword}-${idx}`}
                    className="flex flex-col gap-1.5 py-2.5 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          gap.status === "present"
                            ? "bg-emerald-100 text-emerald-800"
                            : gap.status === "partial"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {gap.status}
                      </span>
                      <span className="text-xs font-semibold text-slate-900">
                        {gap.keyword}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 sm:max-w-md sm:text-right">
                      {gap.action}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
