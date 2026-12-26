import { NextRequest, NextResponse } from "next/server";
import mammoth from "mammoth";
import { requireApiAuth } from "@/lib/auth";
import { splitFullName } from "@/lib/format";
import {
  extractJsonFromModelText,
  GEMINI_MODEL,
  getGeminiClient,
} from "@/lib/gemini";
import { analyzePdfResume } from "@/lib/pdfLayout";
import { PdfLayoutInfo, UserResumeProfile } from "@/lib/types";

export const runtime = "nodejs";

const MAX_RESUME_FILE_BYTES = 4 * 1024 * 1024; // 4 MB

const PROFILE_SCHEMA = {
  type: "object",
  properties: {
    firstName: {
      type: "string",
      description: "Candidate's first name extracted from the resume header.",
    },
    lastName: {
      type: "string",
      description: "Candidate's last name extracted from the resume header.",
    },
    fullName: {
      type: "string",
      description: "Candidate's full name exactly as written on the resume.",
    },
    defaultRole: {
      type: "string",
      description:
        "Short target role / professional headline inferred strictly from the resume (e.g., Financial Analyst, FinTech Operations Analyst, Equity Research Associate).",
    },
    skills: {
      type: "array",
      items: { type: "string" },
      description:
        "List of skills currently present in the resume's Skills / Certifications & Skills section.",
    },
    summary: {
      type: "string",
      description:
        "Concise 2-3 sentence factual summary of the candidate's actual background from the resume.",
    },
  },
  required: [
    "firstName",
    "lastName",
    "fullName",
    "defaultRole",
    "skills",
    "summary",
  ],
};

function extractProfileWithRegex(
  resumeText: string,
  fileName: string
): UserResumeProfile {
  const lines = resumeText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  let fullName = "";
  for (const line of lines.slice(0, 6)) {
    // Handle header lines like "RANJEET SHARMA E-Mail: ..."
    const beforeEmail = line.split(/\bE-?Mail\b|\bEmail\b|\|/i)[0].trim();
    if (
      beforeEmail.length >= 3 &&
      beforeEmail.length <= 45 &&
      !beforeEmail.includes("@") &&
      !/https?:\/\//i.test(beforeEmail) &&
      !/\d{4,}/.test(beforeEmail) &&
      /^[a-zA-Z][a-zA-Z\s.'-]+$/.test(beforeEmail)
    ) {
      fullName = beforeEmail
        .split(/\s+/)
        .map((w) =>
          w === w.toUpperCase()
            ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
            : w
        )
        .join(" ");
      break;
    }
  }

  if (!fullName) {
    const baseFromFile = fileName
      .replace(/\.[^.]+$/, "")
      .replace(/\(\d+\)/g, "")
      .replace(/[_-]+/g, " ")
      .replace(/\b(resume|cv|updated|final)\b/gi, "")
      .trim();
    if (baseFromFile && /^[a-zA-Z\s]+$/.test(baseFromFile)) {
      fullName = baseFromFile;
    }
  }

  const { firstName, lastName } = splitFullName(fullName);

  const skillsHeadingRegex =
    /\b(?:certifications\s*&\s*skills|skills|core competencies|key skills|technical skills|competencies|proficiencies)\b/i;
  const sectionStopRegex =
    /^(?:projects|experience|work experience|professional background|education|academic history|achievements|awards|languages)\b/i;

  const skills: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!skillsHeadingRegex.test(line)) continue;

    let rawSkillsBlock = "";
    if (line.includes(":") && line.split(":")[1].trim().length > 2) {
      rawSkillsBlock = line.split(":").slice(1).join(":");
    } else {
      const collected: string[] = [];
      for (let j = i + 1; j < Math.min(i + 6, lines.length); j++) {
        if (sectionStopRegex.test(lines[j])) break;
        collected.push(lines[j]);
      }
      rawSkillsBlock = collected.join(", ");
    }

    for (const token of rawSkillsBlock.split(/[,|•·;\n]+/)) {
      const clean = token.replace(/^[-*]\s*/, "").trim();
      if (clean && clean.length <= 45) {
        skills.push(clean);
      }
    }
    break;
  }

  let defaultRole = "";
  for (const line of lines.slice(1, 10)) {
    if (
      line.includes("|") &&
      !/E-?Mail|Contact|Qualification|CGPA/i.test(line)
    ) {
      const firstSegment = line.split("|")[0].trim();
      if (firstSegment.length >= 4 && firstSegment.length <= 45) {
        defaultRole = firstSegment;
        break;
      }
    }
  }

  const summaryLines = lines
    .slice(1, 7)
    .filter((l) => l.length > 35 && !l.includes("@"))
    .slice(0, 2);
  const summary = summaryLines.join(" ").slice(0, 320);

  return {
    firstName,
    lastName,
    fullName: fullName || [firstName, lastName].filter(Boolean).join(" "),
    defaultRole,
    skills: Array.from(new Set(skills)).slice(0, 20),
    summary,
    updatedAt: new Date().toISOString(),
  };
}

async function extractProfileWithGeminiOrFallback(
  resumeText: string,
  fileName: string
): Promise<UserResumeProfile> {
  const regexFallback = extractProfileWithRegex(resumeText, fileName);

  if (!process.env.GEMINI_API_KEY?.trim()) {
    return regexFallback;
  }

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      store: false,
      system_instruction:
        "Extract factual candidate profile fields strictly from the provided resume text. Never invent details. Return valid JSON matching the schema.",
      input: `Extract firstName, lastName, fullName, defaultRole, skills, and summary from this resume:\n\n${resumeText.slice(
        0,
        12000
      )}`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: PROFILE_SCHEMA,
      },
    });

    const parsed = extractJsonFromModelText<{
      firstName?: string;
      lastName?: string;
      fullName?: string;
      defaultRole?: string;
      skills?: string[];
      summary?: string;
    }>(interaction.output_text);

    const fullName = (parsed.fullName || regexFallback.fullName || "").trim();
    const split = splitFullName(fullName);
    const firstName = (
      parsed.firstName ||
      split.firstName ||
      regexFallback.firstName
    ).trim();
    const lastName = (
      parsed.lastName ||
      split.lastName ||
      regexFallback.lastName
    ).trim();

    return {
      firstName,
      lastName,
      fullName: fullName || [firstName, lastName].filter(Boolean).join(" "),
      defaultRole: (
        parsed.defaultRole ||
        regexFallback.defaultRole ||
        ""
      ).trim(),
      skills:
        Array.isArray(parsed.skills) && parsed.skills.length > 0
          ? parsed.skills.map((s) => s.trim()).filter(Boolean).slice(0, 25)
          : regexFallback.skills,
      summary: (parsed.summary || regexFallback.summary || "").trim(),
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return regexFallback;
  }
}

export async function POST(req: NextRequest) {
  const authError = await requireApiAuth();
  if (authError) return authError;

  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please attach a .pdf, .docx, or .txt resume file." },
        { status: 400 }
      );
    }

    if (file.size > MAX_RESUME_FILE_BYTES) {
      return NextResponse.json(
        { error: "Resume file exceeds the 4 MB limit." },
        { status: 400 }
      );
    }

    const lowerName = file.name.toLowerCase();
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let extractedText = "";
    let format: "pdf" | "docx" | "txt" = "txt";
    let pdfLayout: PdfLayoutInfo | null = null;

    if (lowerName.endsWith(".pdf") || file.type === "application/pdf") {
      format = "pdf";
      const analyzed = await analyzePdfResume(new Uint8Array(arrayBuffer));
      extractedText = analyzed.text;
      pdfLayout = analyzed.layout;
    } else if (
      lowerName.endsWith(".docx") ||
      file.type ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      format = "docx";
      const result = await mammoth.extractRawText({ buffer });
      extractedText = result.value.trim();
    } else if (lowerName.endsWith(".txt") || lowerName.endsWith(".md")) {
      format = "txt";
      extractedText = buffer.toString("utf8").trim();
    } else {
      return NextResponse.json(
        {
          error:
            "Unsupported file format. Please upload a .pdf, .docx, or .txt file.",
        },
        { status: 400 }
      );
    }

    if (!extractedText) {
      return NextResponse.json(
        {
          error:
            "Could not extract readable text from this file. If it is a scanned image PDF, please upload a text-based PDF or .docx.",
        },
        { status: 422 }
      );
    }

    const profile = await extractProfileWithGeminiOrFallback(
      extractedText,
      file.name
    );

    return NextResponse.json({
      fileName: file.name,
      format,
      text: extractedText,
      profile,
      pdfLayout,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to parse resume file.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
