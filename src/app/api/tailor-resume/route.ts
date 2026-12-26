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
  targetRole?: string;
  jobDescription?: string;
}

const TAILOR_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    suggestedHeadline: {
      type: "string",
      description:
        "A concise, ATS-friendly headline or 2-3 sentence professional summary tweak grounded strictly in the candidate's actual resume.",
    },
    targetedSkills: {
      type: "array",
      items: { type: "string" },
      description:
        "Skills already present or directly supported by the resume, reordered and prioritized for the target JD.",
    },
    rewrittenBullets: {
      type: "array",
      items: {
        type: "object",
        properties: {
          originalFocus: {
            type: "string",
            description: "Short label of the original resume section or bullet being refined.",
          },
          tailoredBullet: {
            type: "string",
            description:
              "ATS-optimized rewritten bullet point preserving factual accuracy with zero fabricated metrics, roles, or tools.",
          },
          jdAlignment: {
            type: "string",
            description: "Brief note explaining which JD requirement or keyword this addresses.",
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
              "Concrete, truthful guidance on how to surface or address this keyword without fabricating experience.",
          },
        },
        required: ["keyword", "status", "action"],
      },
    },
    outreachHighlights: {
      type: "string",
      description:
        "2-3 short, truthful talking points derived strictly from the resume that connect well to this company and JD, ready to feed into an HR outreach email.",
    },
  },
  required: [
    "suggestedHeadline",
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
    const targetRole = body.targetRole?.trim() ?? "";
    const jobDescription = body.jobDescription?.trim() ?? "";

    if (!resumeText) {
      return NextResponse.json(
        { error: "Please paste or upload your base resume text first." },
        { status: 400 }
      );
    }

    if (!jobDescription && !companyName) {
      return NextResponse.json(
        {
          error:
            "Please provide a target Company Name or Job Description snippet.",
        },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();

    const prompt = [
      `Target Company: ${companyName || "Not specified"}`,
      `Target Role: ${targetRole || "Not specified"}`,
      "",
      "=== JOB DESCRIPTION / ROLE NOTES ===",
      jobDescription || "General alignment for the target company and role.",
      "",
      "=== CANDIDATE BASE RESUME ===",
      resumeText.slice(0, 24000),
    ].join("\n");

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      store: false,
      system_instruction: [
        "You are an expert ATS resume editor and career strategist.",
        "CRITICAL FACTUALITY RULE: Preserve the candidate's original structure, chronology, credentials, employers, and facts strictly. NEVER invent or fabricate companies, titles, degrees, certifications, tools, or numerical metrics that are not present in the base resume.",
        "Your job is to reorder, sharpen wording, surface transferable phrasing aligned with JD keywords, and transparently flag missing keywords in the keywordGapChecklist instead of fabricating them.",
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
