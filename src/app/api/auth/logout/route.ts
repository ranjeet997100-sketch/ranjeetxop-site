import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";

export async function POST() {
  const res = NextResponse.json({ authenticated: false });
  clearSessionCookie(res);
  return res;
}
