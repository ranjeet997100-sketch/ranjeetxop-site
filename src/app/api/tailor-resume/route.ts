import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import {
  extractJsonFromModelText,
  GEMINI_MODEL,
  getGeminiClient,
} from "@/lib/gemini";
import { TailoredResumeResult } from "@/lib/types";

export const runtime = "nodejs";

interface TailorResumeRequest {
  resumeText?: string;
  companyName?: string;
  role?: string;
  category?: string;
  corporateOfficeLocation?: string;
}

const TAILOR_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    domainFocus: {
      type: "string",
      description:
        "Short label identifying the inferred domain/function of the target company (e.g., FinTech Operations & KYC, Equity Research & Valuation, Banking Operations & Documentation).",
    },
    suggestedHeadline: {
      type: "string",
      description:
        "A concise, ATS-friendly 1-2 line headline or summary alignment grounded strictly in the candidate's actual resume.",
    },
    safeSkillsToAdd: {
      type: "array",
      items: { type: "string" },
      description:
        "4 to 8 safe, transferable, ATS-relevant skills aligned to this company's domain (e.g., KYC Documentation, Reconciliation, Financial Modeling, Excel Reporting, FinTech Operations) that fit naturally with the candidate's existing background without fabricating specialized certifications or work history.",
    },
    targetedSkills: {
      type: "array",
      items: { type: "string" },
      description:
        "Skills already present or directly supported by the resume, reordered and prioritized for this target company.",
    },
    rewrittenBullets: {
      type: "array",
      items: {
        type: "object",
        properties: {
          originalFocus: {
            type: "string",
            description:
              "Short label of the original resume section or bullet being subtly highlighted.",
          },
          tailoredBullet: {
            type: "string",
            description:
              "Truthful, ATS-aligned bullet phrasing preserving all original employers, dates, degrees, and facts with zero fabricated metrics.",
          },
          jdAlignment: {
            type: "string",
            description:
              "Brief note explaining why this phrasing resonates with the target company's domain.",
          },
        },
        required: ["originalFocus", "tailoredBullet", "jdAlignment"],
      },
    },
    keywordGapChecklist: {
      type: "array",
      items: {
        type: "object",
        properties: {
          keyword: { type: "string" },
          status: {
            type: "string",
            enum: ["present", "partial", "missing"],
          },
          action: {
            type: "string",
            description:
              "Truthful note on how this keyword connects to the resume without fabricating experience.",
          },
        },
        required: ["keyword", "status", "action"],
      },
    },
    outreachHighlights: {
      type: "string",
      description:
        "2-3 concise, factual talking points derived strictly from the resume connecting the candidate to this company and role, ready to feed directly into the HR email generator.",
    },
  },
  required: [
    "domainFocus",
    "suggestedHeadline",
    "safeSkillsToAdd",
    "targetedSkills",
    "rewrittenBullets",
    "keywordGapChecklist",
    "outreachHighlights",
  ],
};

export async function POST(req: NextRequest) {
  const authError = await requireApiAuth();
  if (authError) return authError;

  try {
    const body = (await req.json()) as TailorResumeRequest;
    const resumeText = body.resumeText?.trim() ?? "";
    const companyName = body.companyName?.trim() ?? "";
    const role = body.role?.trim() ?? "";
    const category = body.category?.trim() ?? "";
    const location = body.corporateOfficeLocation?.trim() ?? "";

    if (!resumeText) {
      return NextResponse.json(
        { error: "Please upload or paste your base resume first." },
        { status: 400 }
      );
    }

    if (!companyName) {
      return NextResponse.json(
        { error: "Please select at least one company from the Contact Manager." },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();

    const prompt = [
      `Target Company: ${companyName}`,
      `Target Role: ${role || "Infer best-fit entry/analyst role based on resume + company domain"}`,
      `Company Category / Sector: ${category || "Infer from company name"}`,
      location ? `Corporate Office Location: ${location}` : "",
      "",
      "=== CANDIDATE BASE RESUME ===",
      resumeText.slice(0, 24000),
    ]
      .filter(Boolean)
      .join("\n");

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      store: false,
      system_instruction: [
        "You are an expert ATS resume specialist performing conservative, format-preserving resume tailoring.",
        "STRICT NON-FABRICATION RULE: ONLY add or highlight safe, transferable skills relevant to the target company's domain/category (such as KYC, documentation, reconciliation, Excel, FinTech ops, equity research, client onboarding, financial analysis, regulatory compliance, MIS reporting) when they align with the candidate's real background.",
        "NEVER fabricate employers, job titles, internships, dates, degrees, certifications, or numerical metrics. NEVER alter the candidate's original resume structure or chronology.",
        "Keep rewrittenBullets to 3-4 concise, factual refinements and safeSkillsToAdd to 4-8 crisp comma-ready skill phrases.",
        "Return clean JSON matching the requested schema.",
      ].join(" "),
      input: prompt,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: TAILOR_RESPONSE_SCHEMA,
      },
    });

    const parsed = extractJsonFromModelText<TailoredResumeResult>(
      interaction.output_text
    );

    return NextResponse.json({ result: parsed });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate resume tailoring.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
