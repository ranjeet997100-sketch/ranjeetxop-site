import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { SUPPORT_EMAIL } from "@/lib/types";

export const runtime = "nodejs";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface VerifyGmailRequest {
  email?: string;
  appPassword?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as VerifyGmailRequest;
    const userEmail = body.email?.trim() ?? "";
    const userPassword = (body.appPassword ?? "").replace(/\s+/g, "").trim();

    const usingUserCredentials = Boolean(userEmail || userPassword);

    if (usingUserCredentials) {
      if (!userEmail || !EMAIL_REGEX.test(userEmail)) {
        return NextResponse.json(
          { connected: false, error: "Please enter a valid Gmail address." },
          { status: 400 }
        );
      }
      if (!userPassword) {
        return NextResponse.json(
          {
            connected: false,
            error: "Please enter your 16-character Gmail App Password.",
          },
          { status: 400 }
        );
      }
    }

    const smtpUser = usingUserCredentials
      ? userEmail
      : (process.env.GMAIL_USER || SUPPORT_EMAIL).trim();
    const smtpPass = usingUserCredentials
      ? userPassword
      : (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "").trim();

    if (!smtpPass) {
      return NextResponse.json(
        {
          connected: false,
          error:
            "Enter your Gmail address and 16-character App Password (no server fallback password is set).",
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

    await transporter.verify();

    return NextResponse.json({
      connected: true,
      email: smtpUser,
      mode: usingUserCredentials ? "user" : "server-fallback",
    });
  } catch (err) {
    const raw =
      err instanceof Error ? err.message : "Unable to authenticate with Gmail SMTP.";
    const friendly = raw.includes("535")
      ? "Authentication failed (535). Verify your Gmail address and 16-character Google App Password (2-Step Verification must be enabled)."
      : raw;
    return NextResponse.json(
      { connected: false, error: friendly },
      { status: 401 }
    );
  }
}
