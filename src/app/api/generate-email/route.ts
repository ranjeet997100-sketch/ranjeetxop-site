import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import {
  buildDeterministicOutreachEmail,
  extractJsonFromModelText,
  GEMINI_MODEL,
  getGeminiClient,
  sanitizePlainTextEmailBody,
} from "@/lib/gemini";
import {
  EmailTone,
  GeneratedEmailResult,
  SubjectLineOption,
} from "@/lib/types";

export const runtime = "nodejs";

interface GenerateEmailRequest {
  mode?: "email" | "subjects";
  companyName?: string;
  hrFirstName?: string;
  corporateOfficeLocation?: string;
  role?: string;
  category?: string;
  tone?: EmailTone;
  tailoredNotes?: string;
  resumeSummary?: string;
  resumeText?: string;
  senderName?: string;
  defaultRole?: string;
  skills?: string[];
  previousSentDate?: string;
  previousRole?: string;
}

const SUBJECTS_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    subjects: {
      type: "array",
      items: {
        type: "object",
        properties: {
          style: {
            type: "string",
            enum: ["Direct & Formal", "Achievement-Led", "Short & Punchy"],
          },
          subject: {
            type: "string",
            description:
              "Clean, high-open-rate plain-text email subject line with no quotes or markdown.",
          },
        },
        required: ["style", "subject"],
      },
    },
  },
  required: ["subjects"],
};

function buildFallbackSubjects(params: {
  companyName: string;
  role: string;
  senderName: string;
  resumeText: string;
}): SubjectLineOption[] {
  const company = params.companyName || "Your Team";
  const role = params.role || "Analyst";
  const sender = params.senderName ? ` | ${params.senderName}` : "";

  // Extract a real quantified metric from the resume if present
  const metricMatch = params.resumeText.match(
    /\b\d{1,3}(?:\.\d+)?%|\b\d{2,4}\+\s*(?:clients|accounts|companies|projects)/i
  );
  const metricSnippet = metricMatch
    ? `${metricMatch[0]} Impact`
    : "Proven Track Record";

  const shortRole = role.split(/\s+/).slice(0, 2).join(" ");

  return [
    {
      style: "Direct & Formal",
      subject: `Application for ${role} – ${company}${sender}`,
    },
    {
      style: "Achievement-Led",
      subject: `${role} Candidate (${metricSnippet}) – ${company}`,
    },
    {
      style: "Short & Punchy",
      subject: `${shortRole} Application – ${company}`,
    },
  ];
}

const EMAIL_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    subject: {
      type: "string",
      description:
        "Clear, concise, professional email subject line under 75 characters (no markdown).",
    },
    body: {
      type: "string",
      description:
        "Plain-text email body preserving exact blank lines (\\n\\n) between every logical paragraph block, with zero Markdown bolding, zero bullet symbols (* or -), and zero Do's/Don'ts commentary.",
    },
  },
  required: ["subject", "body"],
};

export async function POST(req: NextRequest) {
  const authError = await requireApiAuth();
  if (authError) return authError;

  try {
    const body = (await req.json()) as GenerateEmailRequest;
    const companyName = body.companyName?.trim() ?? "";
    const hrFirstName = body.hrFirstName?.trim() || "Hiring Team";
    const location = body.corporateOfficeLocation?.trim() ?? "";
    const role = body.role?.trim() ?? "";
    const category = body.category?.trim() ?? "";
    const tone: EmailTone =
      body.tone === "Concise" || body.tone === "Follow-up"
        ? body.tone
        : "Formal";
    const tailoredNotes = body.tailoredNotes?.trim() ?? "";
    const resumeSummary = body.resumeSummary?.trim() ?? "";
    const resumeText = body.resumeText?.trim() ?? "";
    const senderName = body.senderName?.trim() ?? "";
    const defaultRole = body.defaultRole?.trim() ?? "";
    const skills = Array.isArray(body.skills) ? body.skills : [];
    const previousSentDate = body.previousSentDate?.trim() ?? "";
    const previousRole = body.previousRole?.trim() ?? "";

    if (!companyName) {
      return NextResponse.json(
        { error: "Please select or enter a target Company Name." },
        { status: 400 }
      );
    }

    const targetRoleLabel =
      previousRole ||
      role ||
      defaultRole ||
      (category ? `${category} role` : "Analyst");

    // Mode 1: Generate 3 A/B Subject Lines (Direct & Formal, Achievement-Led, Short & Punchy)
    if (body.mode === "subjects") {
      const fallbackSubjects = buildFallbackSubjects({
        companyName,
        role: targetRoleLabel,
        senderName,
        resumeText: resumeText || resumeSummary,
      });

      if (!process.env.GEMINI_API_KEY?.trim()) {
        return NextResponse.json({ subjects: fallbackSubjects });
      }

      try {
        const ai = getGeminiClient();
        const interaction = await ai.interactions.create({
          model: GEMINI_MODEL,
          store: false,
          system_instruction: [
            "Generate exactly 3 distinct, high-open-rate HR outreach email subject lines in JSON:",
            "1) 'Direct & Formal': clear role + company + candidate name.",
            "2) 'Achievement-Led': incorporates ONE genuine quantified metric strictly found in the candidate's resume (never invent numbers).",
            "3) 'Short & Punchy': mobile-friendly, strictly under 6 words.",
            "Plain text only, no emojis, no quotes, no markdown.",
          ].join(" "),
          input: [
            `Company: ${companyName}`,
            `Target Role: ${targetRoleLabel}`,
            senderName ? `Candidate Name: ${senderName}` : "",
            tone === "Follow-up" ? "Context: Polite follow-up email" : "",
            "",
            resumeText
              ? `=== RESUME ===\n${resumeText.slice(0, 8000)}`
              : resumeSummary
                ? `=== SUMMARY ===\n${resumeSummary.slice(0, 2000)}`
                : "",
          ]
            .filter(Boolean)
            .join("\n"),
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: SUBJECTS_RESPONSE_SCHEMA,
          },
        });

        const parsed = extractJsonFromModelText<{
          subjects?: SubjectLineOption[];
        }>(interaction.output_text);

        const valid =
          Array.isArray(parsed.subjects) && parsed.subjects.length >= 3
            ? parsed.subjects.slice(0, 3)
            : fallbackSubjects;

        return NextResponse.json({ subjects: valid });
      } catch {
        return NextResponse.json({ subjects: fallbackSubjects });
      }
    }

    const fallbackResult = buildDeterministicOutreachEmail({
      hrFirstName,
      companyName,
      role,
      category,
      tone,
      senderName,
      defaultRole,
      resumeSummary: resumeSummary || tailoredNotes,
      skills,
      previousSentDate,
      previousRole,
    });

    if (!process.env.GEMINI_API_KEY?.trim()) {
      return NextResponse.json({ result: fallbackResult });
    }

    const isDatedFollowUp = tone === "Follow-up" && Boolean(previousSentDate);

    const toneNote = isDatedFollowUp
      ? `Write a concise, polite follow-up bump explicitly referencing the earlier application sent on ${previousSentDate} for ${targetRoleLabel} at ${companyName}.`
      : tone === "Follow-up"
        ? "Keep the exact structure and blank lines below, adjusting the candidacy line gently to politely follow up on your application."
        : tone === "Concise"
          ? "Keep the middle paragraph extra crisp (2-3 concise sentences)."
          : "Keep the middle paragraph polished, direct, and concise (2-4 sentences).";

    const prompt = [
      `HR Greeting Name: ${hrFirstName}`,
      `Company Name: ${companyName}`,
      `Target Role: ${targetRoleLabel}`,
      previousSentDate ? `Previous Application Sent Date: ${previousSentDate}` : "",
      previousRole ? `Previous Role Applied For: ${previousRole}` : "",
      category ? `Domain / Category: ${category}` : "",
      location ? `Office Location: ${location}` : "",
      `Candidate Full Name: ${senderName || "Extract exact full name from resume"}`,
      defaultRole ? `Candidate Default Headline: ${defaultRole}` : "",
      skills.length > 0 ? `Candidate Skills: ${skills.join(", ")}` : "",
      `Tone Preference: ${tone} (${toneNote})`,
      "",
      tailoredNotes
        ? `=== ADDITIONAL NOTES ===\n${tailoredNotes.slice(0, 3000)}`
        : "",
      resumeText
        ? `=== CANDIDATE UPLOADED RESUME (USE ONLY FACTS FROM HERE) ===\n${resumeText.slice(
            0,
            16000
          )}`
        : resumeSummary
          ? `=== CANDIDATE RESUME SUMMARY ===\n${resumeSummary.slice(0, 4000)}`
          : "",
    ]
      .filter(Boolean)
      .join("\n");

    const systemInstruction = isDatedFollowUp
      ? [
          "You draft polite, direct, concise plain-text HR follow-up emails.",
          "STRICT PARAGRAPH SPACING & TEMPLATE RULE: The `body` MUST follow this EXACT layout with blank lines (\\n\\n) separating each paragraph block:",
          "",
          `Hello ${hrFirstName},`,
          "Hope you are doing well.",
          "",
          `I am writing to politely follow up on my earlier application sent on ${previousSentDate} for the ${targetRoleLabel} role at ${companyName}.`,
          "",
          "{1-2 concise sentences grounded strictly in the uploaded resume reiterating key relevant experience, certifications, and enthusiasm — ZERO fabrication.}",
          "",
          `I have re-attached my resume for your quick reference. If you find me a deserving candidate, I would be glad to talk more about how I can contribute to ${companyName}.`,
          "",
          "Hoping to hear from you soon.",
          "",
          "Warm Regards,",
          "{Candidate Full Name}",
          "",
          "CRITICAL FORMATTING RULES:",
          "- Keep exact blank lines (\\n\\n) between paragraphs as shown above.",
          "- Plain text ONLY. NO Markdown bolding (**), NO italics, NO bullet symbols (* or - or •).",
          "- NEVER include Do's/Don'ts tips or meta commentary.",
          "- Return valid JSON matching the schema.",
        ].join("\n")
      : [
          "You draft polite, direct, concise plain-text HR outreach emails.",
          "STRICT PARAGRAPH SPACING & TEMPLATE RULE: The `body` MUST follow this EXACT layout with blank lines (\\n\\n) separating each paragraph block:",
          "",
          `Hello ${hrFirstName},`,
          "Hope you are doing well.",
          "",
          "I am a {student/professional headline extracted strictly from the resume, e.g., PGDM in FinTech student at Delhi School of Business}.",
          "",
          `I wish to propose my candidacy for ${targetRoleLabel} at ${companyName}.`,
          "",
          "{2-4 concise sentences grounded strictly in the uploaded resume covering experience with real company names, certifications, and key achievements — ZERO fabrication.}",
          "",
          `Here’s my resume. If you find me a deserving candidate, I would be glad to talk more about how I can contribute to ${companyName}.`,
          "",
          "Hoping to hear from you soon.",
          "",
          "Warm Regards,",
          "{Candidate Full Name}",
          "",
          "CRITICAL FORMATTING RULES:",
          "- Keep exact blank lines (\\n\\n) between paragraphs as shown above. Never merge paragraphs into one wall of text.",
          "- Plain text ONLY. NO Markdown bolding (**), NO italics, NO bullet symbols (* or - or •).",
          "- NEVER include any 'Do's / Don'ts' tips, notes, or meta commentary.",
          "- NEVER fabricate degrees, institutions, companies, certifications, or metrics that are not present in the uploaded resume.",
          "- Return valid JSON matching the schema.",
        ].join("\n");

    try {
      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        store: false,
        system_instruction: systemInstruction,
        input: prompt,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: EMAIL_RESPONSE_SCHEMA,
        },
      });

      const parsed = extractJsonFromModelText<GeneratedEmailResult>(
        interaction.output_text
      );

      return NextResponse.json({
        result: {
          subject: (parsed.subject || fallbackResult.subject).trim(),
          body: sanitizePlainTextEmailBody(parsed.body || fallbackResult.body),
        },
      });
    } catch {
      return NextResponse.json({ result: fallbackResult });
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate outreach email.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
