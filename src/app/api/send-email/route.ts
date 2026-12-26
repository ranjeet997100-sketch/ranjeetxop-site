import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { requireApiAuth } from "@/lib/auth";
import { SUPPORT_EMAIL } from "@/lib/types";

export const runtime = "nodejs";

const MAX_PDF_BYTES = 4 * 1024 * 1024; // 4 MB (safely below Vercel 4.5 MB payload cap)
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  const authError = await requireApiAuth();
  if (authError) return authError;

  try {
    const gmailUser = (process.env.GMAIL_USER || SUPPORT_EMAIL).trim();
    const gmailAppPassword = process.env.GMAIL_APP_PASSWORD?.trim();

    if (!gmailAppPassword) {
      return NextResponse.json(
        {
          error:
            "GMAIL_APP_PASSWORD is not configured in server environment variables.",
        },
        { status: 503 }
      );
    }

    const formData = await req.formData();
    const to = String(formData.get("to") ?? "").trim();
    const subject = String(formData.get("subject") ?? "").trim();
    const bodyText = String(formData.get("body") ?? "").trim();
    const senderName = String(formData.get("senderName") ?? "").trim();
    const attachment = formData.get("attachment");

    if (!to || !EMAIL_REGEX.test(to)) {
      return NextResponse.json(
        { error: "Please provide a valid recipient HR email address." },
        { status: 400 }
      );
    }

    if (!subject) {
      return NextResponse.json(
        { error: "Email subject cannot be empty." },
        { status: 400 }
      );
    }

    if (!bodyText) {
      return NextResponse.json(
        { error: "Email body cannot be empty." },
        { status: 400 }
      );
    }

    const attachments: Array<{
      filename: string;
      content: Buffer;
      contentType: string;
    }> = [];

    if (attachment instanceof File && attachment.size > 0) {
      if (attachment.size > MAX_PDF_BYTES) {
        return NextResponse.json(
          { error: "PDF attachment exceeds the 4 MB serverless upload limit." },
          { status: 400 }
        );
      }

      const lowerName = attachment.name.toLowerCase();
      const isPdf =
        lowerName.endsWith(".pdf") || attachment.type === "application/pdf";

      if (!isPdf) {
        return NextResponse.json(
          { error: "Only PDF resume attachments (.pdf) are supported." },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await attachment.arrayBuffer());
      attachments.push({
        filename: attachment.name,
        content: buffer,
        contentType: "application/pdf",
      });
    }

    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: gmailUser,
        pass: gmailAppPassword,
      },
    });

    const fromField = senderName ? `"${senderName.replace(/"/g, "")}" <${gmailUser}>` : gmailUser;

    const info = await transporter.sendMail({
      from: fromField,
      to,
      replyTo: gmailUser,
      subject,
      text: bodyText,
      attachments,
    });

    return NextResponse.json({
      success: true,
      messageId: info.messageId,
      sentAt: new Date().toISOString(),
      from: gmailUser,
      to,
      attachmentName: attachments[0]?.filename ?? null,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to send email via Gmail SMTP.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
