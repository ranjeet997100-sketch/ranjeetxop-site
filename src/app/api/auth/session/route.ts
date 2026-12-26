import { NextResponse } from "next/server";
import { isAuthenticated, isPinConfigured } from "@/lib/auth";

export async function GET() {
  const configured = isPinConfigured();
  const authenticated = configured ? await isAuthenticated() : false;
  return NextResponse.json({ authenticated, configured });
}
