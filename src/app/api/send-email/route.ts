import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { SUPPORT_EMAIL } from "@/lib/types";

export const runtime = "nodejs";

const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024; // 4 MB (Vercel Hobby safe)
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();

    const to = String(formData.get("to") ?? "").trim();
    const subject = String(formData.get("subject") ?? "").trim();
    const bodyText = String(formData.get("body") ?? "").trim();
    const senderName = String(formData.get("senderName") ?? "").trim();

    // Per-user Gmail credentials (preferred); fallback strictly to server env if omitted
    const userGmail = String(formData.get("senderGmail") ?? "").trim();
    const userAppPassword = String(formData.get("senderAppPassword") ?? "")
      .replace(/\s+/g, "")
      .trim();

    const usingUserCredentials = Boolean(userGmail && userAppPassword);

    if (userGmail && !userAppPassword) {
      return NextResponse.json(
        {
          error:
            "Please enter your 16-character Gmail App Password along with your Gmail address.",
        },
        { status: 400 }
      );
    }

    if (!userGmail && userAppPassword) {
      return NextResponse.json(
        { error: "Please enter your Gmail address along with your App Password." },
        { status: 400 }
      );
    }

    const smtpUser = usingUserCredentials
      ? userGmail
      : (process.env.GMAIL_USER || SUPPORT_EMAIL).trim();
    const smtpPass = usingUserCredentials
      ? userAppPassword
      : (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "").trim();

    if (!smtpUser || !EMAIL_REGEX.test(smtpUser)) {
      return NextResponse.json(
        { error: "Please provide a valid sender Gmail address." },
        { status: 400 }
      );
    }

    if (!smtpPass) {
      return NextResponse.json(
        {
          error:
            "No Gmail App Password configured. Enter your Gmail & 16-character App Password in the 'Connect Your Gmail' panel to send.",
        },
        { status: 400 }
      );
    }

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

    const attachment = formData.get("attachment");
    const attachments: Array<{
      filename: string;
      content: Buffer;
      contentType: string;
    }> = [];

    if (attachment instanceof File && attachment.size > 0) {
      if (attachment.size > MAX_ATTACHMENT_BYTES) {
        return NextResponse.json(
          { error: "Attachment exceeds the 4 MB serverless upload limit." },
          { status: 400 }
        );
      }

      const lowerName = attachment.name.toLowerCase();
      const isPdf =
        lowerName.endsWith(".pdf") || attachment.type === "application/pdf";
      const isDocx =
        lowerName.endsWith(".docx") ||
        attachment.type ===
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

      if (!isPdf && !isDocx) {
        return NextResponse.json(
          { error: "Only .pdf or .docx resume attachments are supported." },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await attachment.arrayBuffer());
      attachments.push({
        filename: attachment.name,
        content: buffer,
        contentType: isPdf
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });
    }

    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    const fromField = senderName
      ? `"${senderName.replace(/"/g, "")}" <${smtpUser}>`
      : smtpUser;

    const info = await transporter.sendMail({
      from: fromField,
      to,
      replyTo: smtpUser,
      subject,
      text: bodyText,
      attachments,
    });

    return NextResponse.json({
      success: true,
      messageId: info.messageId,
      sentAt: new Date().toISOString(),
      from: smtpUser,
      to,
      mode: usingUserCredentials ? "user" : "server-fallback",
      attachmentName: attachments[0]?.filename ?? null,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to send email via Gmail SMTP.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
