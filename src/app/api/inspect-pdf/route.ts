import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { analyzePdfResume } from "@/lib/pdfLayout";

export const runtime = "nodejs";

const MAX_PDF_BYTES = 4 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const authError = await requireApiAuth();
  if (authError) return authError;

  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please provide a PDF file." },
        { status: 400 }
      );
    }

    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json(
        { error: "PDF file exceeds the 4 MB limit." },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const analyzed = await analyzePdfResume(bytes);

    return NextResponse.json({
      layout: analyzed.layout,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to inspect PDF layout.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
