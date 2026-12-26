import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import {
  extractJsonFromModelText,
  GEMINI_MODEL,
  getGeminiClient,
} from "@/lib/gemini";
import { JdMatchResult } from "@/lib/types";

export const runtime = "nodejs";

interface JdMatchRequest {
  resumeText?: string;
  jobDescription?: string;
  companyName?: string;
  role?: string;
}

const JD_MATCH_SCHEMA = {
  type: "object",
  properties: {
    matchScore: {
      type: "integer",
      description: "ATS resume-to-JD alignment score from 0 to 100.",
    },
    matchedKeywords: {
      type: "array",
      items: { type: "string" },
      description:
        "Up to 6 strong skills, tools, or domain terms present in BOTH the JD and the candidate's resume.",
    },
    missingKeywords: {
      type: "array",
      items: { type: "string" },
      description:
        "Top 5 role-relevant keywords or requirements mentioned in the JD that are missing or weakly represented in the resume.",
    },
    verdict: {
      type: "string",
      description:
        "1 concise sentence advising whether this role is a strong fit for spending 5 outreach credits.",
    },
  },
  required: ["matchScore", "matchedKeywords", "missingKeywords", "verdict"],
};

const KNOWN_DOMAIN_KEYWORDS = [
  "DCF",
  "Financial Modeling",
  "Financial Modelling",
  "Valuation",
  "Relative Valuation",
  "Equity Research",
  "Variance Analysis",
  "Financial Reporting",
  "Reconciliation",
  "KYC",
  "CKYC",
  "AML",
  "Compliance",
  "SEBI",
  "RBI",
  "FinTech",
  "Banking Operations",
  "Customer Onboarding",
  "Accounts Payable",
  "Accounts Receivable",
  "Excel",
  "PowerPoint",
  "SQL",
  "Python",
  "Power BI",
  "Tableau",
  "Bloomberg",
  "Tally",
  "SAP",
  "MIS Reporting",
  "Budgeting",
  "Forecasting",
  "Credit Analysis",
  "Risk Management",
  "Ratio Analysis",
  "Portfolio Management",
  "Market Research",
  "FMVA",
  "NISM",
  "CFA",
  "CA",
  "MBA",
  "PGDM",
  "Audit",
  "Due Diligence",
  "Corporate Finance",
  "Investment Banking",
  "Technical Analysis",
  "Fundamental Analysis",
  "Documentation",
];

function buildDeterministicJdMatch(
  resumeText: string,
  jobDescription: string
): JdMatchResult {
  const lowerResume = resumeText.toLowerCase();
  const lowerJd = jobDescription.toLowerCase();

  const matched: string[] = [];
  const missing: string[] = [];

  for (const kw of KNOWN_DOMAIN_KEYWORDS) {
    const escaped = kw.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "i");
    if (regex.test(lowerJd)) {
      if (regex.test(lowerResume)) {
        matched.push(kw);
      } else {
        missing.push(kw);
      }
    }
  }

  // Fallback token overlap if JD uses custom terms outside our curated dictionary
  const stopWords = new Set([
    "with",
    "that",
    "this",
    "from",
    "have",
    "will",
    "your",
    "role",
    "team",
    "work",
    "years",
    "experience",
    "strong",
    "skills",
    "ability",
    "including",
    "across",
    "about",
    "their",
    "other",
    "using",
    "looking",
    "candidate",
    "responsibilities",
    "requirements",
  ]);

  const jdTokens = Array.from(
    new Set(
      lowerJd
        .replace(/[^a-z0-9\s]+/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !stopWords.has(w))
    )
  );

  const overlapCount = jdTokens.filter((t) => lowerResume.includes(t)).length;
  const tokenRatio =
    jdTokens.length > 0 ? overlapCount / Math.min(jdTokens.length, 30) : 0.5;

  const domainTotal = matched.length + missing.length;
  const domainRatio = domainTotal > 0 ? matched.length / domainTotal : tokenRatio;
  const rawScore = Math.round(
    (domainTotal > 0 ? domainRatio * 0.7 + tokenRatio * 0.3 : tokenRatio) * 100
  );
  const matchScore = Math.max(15, Math.min(96, rawScore));

  const verdict =
    matchScore >= 70
      ? "Strong fit — your resume aligns well with this JD and is worth spending 5 credits."
      : matchScore >= 45
        ? "Moderate fit — highlight transferable strengths in your outreach email before spending 5 credits."
        : "Low keyword overlap — review the missing requirements carefully before spending 5 credits.";

  return {
    matchScore,
    matchedKeywords: matched.slice(0, 6),
    missingKeywords: missing.slice(0, 5),
    verdict,
  };
}

export async function POST(req: NextRequest) {
  const authError = await requireApiAuth();
  if (authError) return authError;

  try {
    const body = (await req.json()) as JdMatchRequest;
    const resumeText = body.resumeText?.trim() ?? "";
    const jobDescription = body.jobDescription?.trim() ?? "";
    const companyName = body.companyName?.trim() ?? "";
    const role = body.role?.trim() ?? "";

    if (!resumeText) {
      return NextResponse.json(
        { error: "Please upload your resume in Prepare Resume first." },
        { status: 400 }
      );
    }

    if (!jobDescription || jobDescription.length < 20) {
      return NextResponse.json(
        {
          error:
            "Please paste a Job Description snippet (at least 20 characters).",
        },
        { status: 400 }
      );
    }

    const fallback = buildDeterministicJdMatch(resumeText, jobDescription);

    if (!process.env.GEMINI_API_KEY?.trim()) {
      return NextResponse.json({ result: fallback });
    }

    try {
      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        store: false,
        system_instruction: [
          "You are an objective ATS resume-to-JD evaluator.",
          "Compare the candidate's real resume strictly against the pasted Job Description.",
          "Return an honest matchScore (0-100), up to 6 matchedKeywords genuinely present in the resume, top 5 missingKeywords from the JD, and a 1-sentence verdict advising whether this role is a strong fit for spending 5 outreach credits.",
          "Never fabricate resume skills. Return valid JSON matching the schema.",
        ].join(" "),
        input: [
          companyName ? `Target Company: ${companyName}` : "",
          role ? `Target Role: ${role}` : "",
          "",
          "=== JOB DESCRIPTION ===",
          jobDescription.slice(0, 6000),
          "",
          "=== CANDIDATE RESUME ===",
          resumeText.slice(0, 14000),
        ]
          .filter(Boolean)
          .join("\n"),
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: JD_MATCH_SCHEMA,
        },
      });

      const parsed = extractJsonFromModelText<JdMatchResult>(
        interaction.output_text
      );

      const safeScore = Math.max(
        0,
        Math.min(100, Math.round(Number(parsed.matchScore) || fallback.matchScore))
      );

      return NextResponse.json({
        result: {
          matchScore: safeScore,
          matchedKeywords: Array.isArray(parsed.matchedKeywords)
            ? parsed.matchedKeywords.slice(0, 6)
            : fallback.matchedKeywords,
          missingKeywords: Array.isArray(parsed.missingKeywords)
            ? parsed.missingKeywords.slice(0, 5)
            : fallback.missingKeywords,
          verdict: parsed.verdict?.trim() || fallback.verdict,
        },
      });
    } catch {
      return NextResponse.json({ result: fallback });
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to calculate JD fit score.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
