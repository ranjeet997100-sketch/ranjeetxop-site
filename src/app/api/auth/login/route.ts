import { NextRequest, NextResponse } from "next/server";
import {
  attachSessionCookie,
  createSessionToken,
  isPinConfigured,
  verifyPin,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    if (!isPinConfigured()) {
      return NextResponse.json(
        {
          error:
            "ADMIN_ACCESS_PIN is not configured on the server. Add it to your environment variables.",
        },
        { status: 503 }
      );
    }

    const body = (await req.json()) as { pin?: string };
    const pin = typeof body?.pin === "string" ? body.pin : "";

    if (!pin.trim()) {
      return NextResponse.json(
        { error: "Please enter your access PIN." },
        { status: 400 }
      );
    }

    if (!verifyPin(pin)) {
      return NextResponse.json(
        { error: "Invalid access PIN. Please try again." },
        { status: 401 }
      );
    }

    const token = createSessionToken();
    const res = NextResponse.json({ authenticated: true });
    attachSessionCookie(res, token);
    return res;
  } catch {
    return NextResponse.json(
      { error: "Unable to process login request." },
      { status: 400 }
    );
  }
}
