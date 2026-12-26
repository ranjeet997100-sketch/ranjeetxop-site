import { NextRequest, NextResponse } from "next/server";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { requireApiAuth } from "@/lib/auth";

export const runtime = "nodejs";

const MAX_RESUME_FILE_BYTES = 4 * 1024 * 1024; // 4 MB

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

    if (lowerName.endsWith(".pdf") || file.type === "application/pdf") {
      format = "pdf";
      const parsed = await extractText(new Uint8Array(arrayBuffer), {
        mergePages: true,
      });
      extractedText = (
        Array.isArray(parsed.text) ? parsed.text.join("\n") : parsed.text ?? ""
      ).trim();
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

    return NextResponse.json({
      fileName: file.name,
      format,
      text: extractedText,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to parse resume file.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
