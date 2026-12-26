import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const SESSION_COOKIE_NAME = "hr_workspace_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getAdminPin(): string | null {
  const pin = process.env.ADMIN_ACCESS_PIN?.trim();
  return pin && pin.length > 0 ? pin : null;
}

function getSigningKey(pin: string): Buffer {
  return createHash("sha256")
    .update(`ranjeetxop-hr-outreach-session-v1:${pin}`)
    .digest();
}

export function isPinConfigured(): boolean {
  return getAdminPin() !== null;
}

export function verifyPin(candidate: string): boolean {
  const expected = getAdminPin();
  if (!expected) return false;

  const expectedHash = createHash("sha256").update(expected).digest();
  const candidateHash = createHash("sha256").update(candidate.trim()).digest();
  return timingSafeEqual(expectedHash, candidateHash);
}

export function createSessionToken(): string {
  const pin = getAdminPin();
  if (!pin) {
    throw new Error("ADMIN_ACCESS_PIN is not configured on the server.");
  }
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload = `v1.${expiresAt}`;
  const signature = createHmac("sha256", getSigningKey(pin))
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const pin = getAdminPin();
  if (!pin) return false;

  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [version, expiresAtStr, providedSig] = parts;
  if (version !== "v1") return false;

  const expiresAt = Number(expiresAtStr);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) return false;

  const payload = `${version}.${expiresAtStr}`;
  const expectedSig = createHmac("sha256", getSigningKey(pin))
    .update(payload)
    .digest("base64url");

  const expectedBuf = Buffer.from(expectedSig, "utf8");
  const providedBuf = Buffer.from(providedSig, "utf8");
  if (expectedBuf.length !== providedBuf.length) return false;

  return timingSafeEqual(expectedBuf, providedBuf);
}

export async function isAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function requireApiAuth(): Promise<NextResponse | null> {
  if (!isPinConfigured()) {
    return NextResponse.json(
      { error: "Server ADMIN_ACCESS_PIN is not configured." },
      { status: 503 }
    );
  }
  const authed = await isAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: "Unauthorized. Please unlock the workspace with your PIN." },
      { status: 401 }
    );
  }
  return null;
}

export function attachSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
