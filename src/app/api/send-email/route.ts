import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import nodemailer from "nodemailer";
import { requireApiAuth } from "@/lib/auth";
import { authOptions } from "@/lib/nextAuthOptions";
import { SUPPORT_EMAIL } from "@/lib/types";

export const runtime = "nodejs";

const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024; // 4 MB (Vercel Hobby safe)
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function encodeHeaderValue(value: string): string {
  if (/^[\x20-\x7E]*$/.test(value)) {
    return value.replace(/[\r\n]+/g, " ");
  }
  return `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function wrapBase64(b64: string): string {
  return b64.replace(/.{1,76}/g, "$&\r\n").trimEnd();
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeCrlf(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n/g, "\r\n");
}

function buildCleanEmailHtml(bodyText: string): string {
  const normalized = bodyText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((block) => {
      const htmlLines = block
        .split("\n")
        .map((line) => escapeHtml(line))
        .join("<br>");
      return `<p style="margin:0 0 14px 0;">${htmlLines}</p>`;
    })
    .join("");

  return `<!DOCTYPE html><html><body style="margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55;color:#111827;">${paragraphs}</body></html>`;
}

function buildRfc2822Message(params: {
  from: string;
  to: string;
  subject: string;
  bodyText: string;
  attachment?: {
    filename: string;
    content: Buffer;
    contentType: string;
  };
}): string {
  const { from, to, subject, bodyText, attachment } = params;
  const commonHeaders = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${encodeHeaderValue(subject)}`,
    `MIME-Version: 1.0`,
  ];

  const crlfPlainText = normalizeCrlf(bodyText);
  const cleanHtml = buildCleanEmailHtml(bodyText);

  const encodedPlain = wrapBase64(
    Buffer.from(crlfPlainText, "utf8").toString("base64")
  );
  const encodedHtml = wrapBase64(
    Buffer.from(cleanHtml, "utf8").toString("base64")
  );

  const altBoundary = `----=_Alt_${randomBytes(12).toString("hex")}`;
  const alternativePart = [
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    "",
    `--${altBoundary}`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    "",
    encodedPlain,
    "",
    `--${altBoundary}`,
    `Content-Type: text/html; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    "",
    encodedHtml,
    "",
    `--${altBoundary}--`,
  ].join("\r\n");

  if (!attachment) {
    return [...commonHeaders, alternativePart].join("\r\n");
  }

  const mixedBoundary = `----=_Mixed_${randomBytes(12).toString("hex")}`;
  const safeFilename = attachment.filename.replace(/["\r\n]/g, "");
  const encodedAttachment = wrapBase64(attachment.content.toString("base64"));

  return [
    ...commonHeaders,
    `Content-Type: multipart/mixed; boundary="${mixedBoundary}"`,
    "",
    `--${mixedBoundary}`,
    alternativePart,
    "",
    `--${mixedBoundary}`,
    `Content-Type: ${attachment.contentType}; name="${safeFilename}"`,
    `Content-Disposition: attachment; filename="${safeFilename}"`,
    `Content-Transfer-Encoding: base64`,
    "",
    encodedAttachment,
    "",
    `--${mixedBoundary}--`,
  ].join("\r\n");
}

export async function POST(req: NextRequest) {
  const authError = await requireApiAuth();
  if (authError) return authError;

  try {
    const formData = await req.formData();

    const to = String(formData.get("to") ?? "").trim();
    const subject = String(formData.get("subject") ?? "").trim();
    const bodyText = String(formData.get("body") ?? "").trim();
    const senderName = String(formData.get("senderName") ?? "").trim();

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

    const attachmentField = formData.get("attachment");
    let parsedAttachment:
      | { filename: string; content: Buffer; contentType: string }
      | undefined;

    if (attachmentField instanceof File && attachmentField.size > 0) {
      if (attachmentField.size > MAX_ATTACHMENT_BYTES) {
        return NextResponse.json(
          { error: "Attachment exceeds the 4 MB serverless upload limit." },
          { status: 400 }
        );
      }

      const lowerName = attachmentField.name.toLowerCase();
      const isPdf =
        lowerName.endsWith(".pdf") ||
        attachmentField.type === "application/pdf";
      const isDocx =
        lowerName.endsWith(".docx") ||
        attachmentField.type ===
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      const isTxt =
        lowerName.endsWith(".txt") || attachmentField.type === "text/plain";

      if (!isPdf && !isDocx && !isTxt) {
        return NextResponse.json(
          { error: "Only .pdf, .docx, or .txt resume attachments are supported." },
          { status: 400 }
        );
      }

      parsedAttachment = {
        filename: attachmentField.name,
        content: Buffer.from(await attachmentField.arrayBuffer()),
        contentType: isPdf
          ? "application/pdf"
          : isDocx
            ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            : "text/plain",
      };
    }

    // 1. Primary path: Send via signed-in user's Google OAuth Gmail API (gmail.send)
    const session = await getServerSession(authOptions);
    if (session?.accessToken && !session.error) {
      const hasSendScopeFromSession = session.scope
        ? session.scope
            .split(/\s+/)
            .some(
              (s) =>
                s === "https://www.googleapis.com/auth/gmail.send" ||
                s === "https://mail.google.com/"
            )
        : null;

      if (hasSendScopeFromSession === false) {
        return NextResponse.json(
          {
            error:
              "Your connected Google account does not have the Gmail send permission (gmail.send). Please click 'Disconnect', then click 'Connect Gmail with Google' and approve Gmail sending access.",
          },
          { status: 403 }
        );
      }

      const oauthEmail = session.user?.email || "me";
      const fromHeader = senderName
        ? `"${senderName.replace(/["\r\n]/g, "")}" <${oauthEmail}>`
        : oauthEmail;

      const rawMime = buildRfc2822Message({
        from: fromHeader,
        to,
        subject,
        bodyText,
        attachment: parsedAttachment,
      });

      const rawBase64Url = Buffer.from(rawMime, "utf8").toString("base64url");

      const gmailRes = await fetch(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ raw: rawBase64Url }),
        }
      );

      const gmailJson = (await gmailRes.json()) as {
        id?: string;
        error?: { message?: string; status?: string };
      };

      if (!gmailRes.ok) {
        const rawErr = gmailJson.error?.message || "";
        const isPermissionOrAuthIssue =
          gmailRes.status === 401 ||
          gmailRes.status === 403 ||
          /insufficient|scope|permission|unauthorized|invalid credentials/i.test(
            rawErr
          );

        return NextResponse.json(
          {
            error: isPermissionOrAuthIssue
              ? `Google rejected sending from ${oauthEmail} (${
                  rawErr || `HTTP ${gmailRes.status}`
                }). Please click 'Disconnect', then click 'Connect Gmail with Google', select your Gmail account, and approve the 'Send email on your behalf' permission.`
              : rawErr ||
                `Gmail API error (${gmailRes.status}). Please click 'Disconnect' and reconnect your Google account.`,
          },
          {
            status:
              gmailRes.status === 401 || gmailRes.status === 403
                ? gmailRes.status
                : 502,
          }
        );
      }

      return NextResponse.json({
        success: true,
        messageId: gmailJson.id,
        sentAt: new Date().toISOString(),
        from: oauthEmail,
        mode: "google-oauth",
        attachmentName: parsedAttachment?.filename ?? null,
      });
    }

    // 2. Fallback path: Nodemailer Gmail SMTP strictly when no Google OAuth session exists
    const smtpUser = (process.env.GMAIL_USER || SUPPORT_EMAIL).trim();
    const smtpPass = (process.env.GMAIL_APP_PASSWORD || "")
      .replace(/\s+/g, "")
      .trim();

    if (!smtpPass) {
      return NextResponse.json(
        {
          error:
            "Please click 'Connect Gmail with Google' before sending emails (no fallback SMTP password is configured).",
        },
        { status: 400 }
      );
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
      ? `"${senderName.replace(/["\r\n]/g, "")}" <${smtpUser}>`
      : smtpUser;

    const info = await transporter.sendMail({
      from: fromField,
      to,
      replyTo: smtpUser,
      subject,
      text: normalizeCrlf(bodyText),
      html: buildCleanEmailHtml(bodyText),
      attachments: parsedAttachment ? [parsedAttachment] : [],
    });

    return NextResponse.json({
      success: true,
      messageId: info.messageId,
      sentAt: new Date().toISOString(),
      from: smtpUser,
      mode: "smtp-fallback",
      attachmentName: parsedAttachment?.filename ?? null,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to send email.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
