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
 * Sanitizes an outreach email body into clean plain text while strictly
 * preserving `\n` and `\n\n` paragraph breaks:
 * - Normalizes CRLF (`\r\n` -> `\n`)
 * - Collapses only horizontal spaces (`[ \t]{2,}` -> ` `)
 * - Removes Markdown bolding/bullets and any accidental Do's/Don'ts block
 * - Ensures crisp blank lines (`\n\n`) between every logical email block
 *   while keeping "Hello ...,\nHope you are doing well." and
 *   "Warm Regards,\n{Full Name}" tightly paired.
 */
export function sanitizePlainTextEmailBody(raw: string): string {
  const withoutDosDonts = raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\n+(?:do'?s\s*(?:&|and|\/)\s*don'?ts|tips\s*:)[\s\S]*$/i, "")
    .trim();

  // Clean each line individually without ever collapsing newlines into spaces
  const cleanedLines = withoutDosDonts.split("\n").map((line) =>
    line
      .replace(/^[ \t]*[-*•]+[ \t]+/, "")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/__([^_]+)__/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/[ \t]{2,}/g, " ")
      .trim()
  );

  // Enforce clean blank lines (\n\n) between logical blocks if the model used single \n
  const paragraphStartRegex =
    /^(?:I am a\b|I wish to propose\b|I am writing to\b|Here[’']s my resume\b|Hoping to hear from you soon\b|Warm Regards,?\b)/i;

  const formatted: string[] = [];
  for (let i = 0; i < cleanedLines.length; i++) {
    const line = cleanedLines[i];
    const prev = formatted.length > 0 ? formatted[formatted.length - 1] : null;

    if (line === "") {
      // Preserve single blank line between paragraphs; avoid triple+ blanks
      if (prev !== null && prev !== "") {
        formatted.push("");
      }
      continue;
    }

    if (
      prev !== null &&
      prev !== "" &&
      paragraphStartRegex.test(line)
    ) {
      formatted.push("");
    }

    // Also add a blank line after "I wish to propose..." if the next line is the experience paragraph
    if (
      prev !== null &&
      prev !== "" &&
      /^I wish to propose\b/i.test(prev) &&
      !/^Here[’']s my resume\b/i.test(line)
    ) {
      formatted.push("");
    }

    formatted.push(line);
  }

  return formatted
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
  previousSentDate?: string;
  previousRole?: string;
}

/**
 * Deterministic fallback template strictly matching the required outreach email format
 * with crisp blank-line (`\n\n`) paragraph spacing.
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
      ? `Follow-up: Application for ${params.previousRole?.trim() || role} at ${company}`
      : `Application for ${role} – ${company}${
          params.senderName?.trim() ? ` | ${params.senderName.trim()}` : ""
        }`;

  if (params.tone === "Follow-up" && params.previousSentDate?.trim()) {
    const prevRole = params.previousRole?.trim() || role;
    const body = sanitizePlainTextEmailBody(
      [
        `Hello ${greetingName},\nHope you are doing well.`,
        `I am writing to politely follow up on my earlier application sent on ${params.previousSentDate.trim()} for the ${prevRole} role at ${company}.`,
        summaryParagraph,
        `I have re-attached my resume for your quick reference. If you find me a deserving candidate, I would be glad to talk more about how I can contribute to ${company}.`,
        `Hoping to hear from you soon.`,
        `Warm Regards,\n${fullName}`,
      ].join("\n\n")
    );
    return { subject, body };
  }

  const body = sanitizePlainTextEmailBody(
    [
      `Hello ${greetingName},\nHope you are doing well.`,
      `I am a ${headline}.`,
      `I wish to propose my candidacy for ${role} at ${company}.`,
      summaryParagraph,
      `Here’s my resume. If you find me a deserving candidate, I would be glad to talk more about how I can contribute to ${company}.`,
      `Hoping to hear from you soon.`,
      `Warm Regards,\n${fullName}`,
    ].join("\n\n")
  );

  return { subject, body };
}
