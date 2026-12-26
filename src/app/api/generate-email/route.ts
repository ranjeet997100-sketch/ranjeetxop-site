import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import {
  extractJsonFromModelText,
  GEMINI_MODEL,
  getGeminiClient,
} from "@/lib/gemini";
import { EmailTone, GeneratedEmailResult } from "@/lib/types";

export const runtime = "nodejs";

interface GenerateEmailRequest {
  companyName?: string;
  hrEmail?: string;
  corporateOfficeLocation?: string;
  role?: string;
  category?: string;
  tone?: EmailTone;
  tailoredNotes?: string;
  resumeSummary?: string;
  senderName?: string;
}

const EMAIL_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    subject: {
      type: "string",
      description:
        "Clear, high-converting, professional email subject line (under 75 characters).",
    },
    body: {
      type: "string",
      description:
        "Plain-text email body with clean line breaks, greeting, concise value proposition, call to action, and sign-off. No markdown syntax or asterisks.",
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
    const hrEmail = body.hrEmail?.trim() ?? "";
    const location = body.corporateOfficeLocation?.trim() ?? "";
    const role = body.role?.trim() ?? "";
    const category = body.category?.trim() ?? "";
    const tone: EmailTone =
      body.tone === "Concise" || body.tone === "Follow-up"
        ? body.tone
        : "Formal";
    const tailoredNotes = body.tailoredNotes?.trim() ?? "";
    const resumeSummary = body.resumeSummary?.trim() ?? "";
    const senderName = body.senderName?.trim() ?? "";

    if (!companyName && !hrEmail) {
      return NextResponse.json(
        { error: "Please select or enter a contact company or HR email." },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();

    const toneGuidance =
      tone === "Concise"
        ? "Keep the body crisp and scannable (90-130 words max), direct to the point, respectful of an HR recruiter's time."
        : tone === "Follow-up"
          ? "Write a polite, brief follow-up email referencing an earlier application/outreach, reiterating fit without sounding pushy (80-120 words)."
          : "Write a polished, formal corporate HR outreach email (120-170 words) with clear structure and respectful tone.";

    const prompt = [
      `Company Name: ${companyName || "Target Company"}`,
      `HR Email: ${hrEmail || "Not specified"}`,
      `Corporate Office Location: ${location || "Not specified"}`,
      `Target Role: ${role || "Relevant Open Roles"}`,
      `Category / Domain: ${category || "Not specified"}`,
      `Desired Tone: ${tone} (${toneGuidance})`,
      senderName ? `Sender Sign-off Name: ${senderName}` : "",
      "",
      tailoredNotes
        ? `=== TAILORED RESUME / JD HIGHLIGHTS ===\n${tailoredNotes.slice(0, 6000)}`
        : "",
      resumeSummary
        ? `=== ADDITIONAL RESUME CONTEXT ===\n${resumeSummary.slice(0, 6000)}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      store: false,
      system_instruction: [
        "You are an expert job-search outreach copywriter drafting direct emails to HR and Talent Acquisition teams.",
        "Use ONLY factual background provided in the tailored highlights or resume context; NEVER invent degrees, certifications, companies, or metrics.",
        "If no specific resume details are provided, write a clean, credible outreach template referencing the target role/domain and noting that the tailored resume PDF is attached.",
        "Output plain text only inside the JSON body field (no markdown bolding, no bullet asterisks; use short paragraphs or simple dashes if needed).",
        "Mention that the updated resume is attached for review.",
      ].join(" "),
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

    return NextResponse.json({ result: parsed });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate outreach email.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
