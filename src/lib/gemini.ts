import { GoogleGenAI } from "@google/genai";
import type { EmailTone, GeneratedEmailResult } from "@/lib/types";

export const GEMINI_MODEL = "gemini-helium";

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured in server environment variables."
    );
  }
  return new GoogleGenAI({ apiKey });
}

export function extractJsonFromModelText<T>(
  rawText: string | null | undefined
): T {
  if (!rawText || !rawText.trim()) {
    throw new Error("Model returned an empty response.");
  }

  let cleaned = rawText.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  }

  return JSON.parse(cleaned) as T;
}

/**
 * Ensures the generated outreach email body is strictly plain text:
 * - Removes Markdown bold/italic/code markers
 * - Removes bullet prefixes (*, -, •)
 * - Strips any accidental "Do's / Don'ts" tip block if appended
 */
export function sanitizePlainTextEmailBody(raw: string): string {
  const withoutDosDonts = raw
    .replace(/\n+(?:do'?s\s*(?:&|and|\/)\s*don'?ts|tips\s*:)[\s\S]*$/i, "")
    .trim();

  return withoutDosDonts
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) =>
      line
        .replace(/^\s*[-*•]+\s+/, "")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/__([^_]+)__/g, "$1")
        .replace(/`([^`]+)`/g, "$1")
        .trimEnd()
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export interface DeterministicEmailParams {
  hrFirstName?: string;
  companyName: string;
  role?: string;
  category?: string;
  tone?: EmailTone;
  senderName?: string;
  defaultRole?: string;
  resumeSummary?: string;
  skills?: string[];
}

/**
 * Deterministic fallback template strictly matching the required outreach email format.
 * Used automatically when GEMINI_API_KEY is absent or a Gemini API call fails.
 */
export function buildDeterministicOutreachEmail(
  params: DeterministicEmailParams
): GeneratedEmailResult {
  const greetingName = params.hrFirstName?.trim() || "Hiring Team";
  const company = params.companyName.trim() || "your organization";
  const role =
    params.role?.trim() ||
    params.defaultRole?.trim() ||
    (params.category?.trim()
      ? `${params.category.trim()} Analyst`
      : "Analyst");
  const fullName = params.senderName?.trim() || "Applicant";

  const rawDefault = params.defaultRole?.trim() || "";
  const headline = rawDefault
    ? /\b(student|professional|analyst|associate|intern|graduate|candidate|engineer|manager)\b/i.test(
        rawDefault
      )
      ? rawDefault
      : `${rawDefault} professional`
    : "finance and FinTech professional";

  const skillsPhrase =
    params.skills && params.skills.length > 0
      ? `My core strengths include ${params.skills.slice(0, 6).join(", ")}.`
      : "";

  const summaryParagraph = [
    params.resumeSummary?.trim() ||
      `I am passionate about improving operational systems and applying practical financial and analytical learnings to real-world ${
        params.category?.trim() || "finance and FinTech"
      } challenges.`,
    skillsPhrase,
  ]
    .filter(Boolean)
    .join(" ");

  const subject =
    params.tone === "Follow-up"
      ? `Follow-up: Application for ${role} at ${company}`
      : `Application for ${role} – ${company}${
          params.senderName?.trim() ? ` | ${params.senderName.trim()}` : ""
        }`;

  const body = sanitizePlainTextEmailBody(
    [
      `Hello ${greetingName},`,
      `Hope you are doing well.`,
      `I am a ${headline}.`,
      `I wish to propose my candidacy for ${role} at ${company}.`,
      summaryParagraph,
      `Here’s my resume. If you find me a deserving candidate, I would be glad to talk more about how I can contribute to ${company}.`,
      `Hoping to hear from you soon.`,
      `Warm Regards,`,
      fullName,
    ].join("\n")
  );

  return { subject, body };
}
