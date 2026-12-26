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
  existingSkills?: string[];
}

const SKILLS_ONLY_SCHEMA = {
  type: "object",
  properties: {
    domainFocus: {
      type: "string",
      description:
        "Short label identifying the target company's industry/domain (e.g., FinTech Payments & KYC, Equity Research & Advisory, Banking Operations & Documentation).",
    },
    updatedSkillsSection: {
      type: "array",
      items: { type: "string" },
      description:
        "The complete, clean, ordered list of skills for the Skills section ONLY — preserving the candidate's real existing skills and adding 4 to 7 safe, transferable skills relevant to the target company's domain.",
    },
    safeSkillsAdded: {
      type: "array",
      items: { type: "string" },
      description:
        "4 to 6 crisp, clean, single-concept transferable skills relevant to this company's domain (e.g., 'Relative Valuation', 'KYC Documentation', 'Reconciliation', 'MIS Reporting', 'Excel Modeling', 'Regulatory Compliance') with NO leading/trailing commas, bullets, or periods.",
    },
    skillsRationale: {
      type: "string",
      description:
        "1-2 sentence explanation of why these transferable skills align with the target company's domain without fabricating experience.",
    },
    outreachHighlights: {
      type: "string",
      description:
        "2-3 concise, factual sentences derived strictly from the candidate's actual resume connecting their skills to this company, ready to use in the HR Email Generator.",
    },
  },
  required: [
    "domainFocus",
    "updatedSkillsSection",
    "safeSkillsAdded",
    "skillsRationale",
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
    const existingSkills = Array.isArray(body.existingSkills)
      ? body.existingSkills
      : [];

    if (!resumeText) {
      return NextResponse.json(
        { error: "Please upload your base resume first." },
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
      `Target Role: ${role || "General domain-aligned analyst / operations role"}`,
      `Company Category / Sector: ${category || "Infer from company name"}`,
      location ? `Corporate Office Location: ${location}` : "",
      existingSkills.length > 0
        ? `Candidate Current Skills: ${existingSkills.join(", ")}`
        : "",
      "",
      "=== CANDIDATE BASE RESUME (READ-ONLY CONTEXT) ===",
      resumeText.slice(0, 24000),
    ]
      .filter(Boolean)
      .join("\n");

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      store: false,
      system_instruction: [
        "You are an ATS resume specialist performing STRICT SKILLS-ONLY tailoring.",
        "CRITICAL RULES:",
        "1. ONLY suggest updates/additions for the Skills section based on the target company's industry/category (e.g., KYC, reconciliation, financial modeling, FinTech ops, documentation, Excel, MIS reporting, equity research, compliance support).",
        "2. Preserve all of the candidate's existing real skills and keep the combined updatedSkillsSection clean, concise, and de-duplicated (typically 10-18 crisp comma-ready skill phrases).",
        "3. DO NOT rewrite work history, DO NOT change job titles, DO NOT modify education/dates/degrees, and DO NOT fabricate achievements, certifications, or specialized engineering stacks not supported by the resume.",
        "Return strict JSON matching the requested schema.",
      ].join(" "),
      input: prompt,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: SKILLS_ONLY_SCHEMA,
      },
    });

    const parsed = extractJsonFromModelText<TailoredResumeResult>(
      interaction.output_text
    );

    return NextResponse.json({ result: parsed });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate skills tailoring.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
