import crypto from "node:crypto";
import { cookies } from "next/headers";

export const VOTER_COOKIE_NAME = "mhh_voter_session";
const VOTER_SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

function getSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("Missing or weak ADMIN_SESSION_SECRET");
  }
  return secret;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function hashVerificationCode(email: string, code: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(`otp:${normalizeEmail(email)}:${code.trim()}`)
    .digest("hex");
}

export function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface VoterSession {
  email: string;
  run_id: string;
  exp: number;
}

export function createVoterSessionToken(email: string, runId: string): string {
  const payloadObj: VoterSession = {
    email: normalizeEmail(email),
    run_id: runId,
    exp: Math.floor(Date.now() / 1000) + VOTER_SESSION_TTL_SECONDS,
  };
  const payload = Buffer.from(JSON.stringify(payloadObj), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(`voter:${payload}`)
    .digest("hex");
  return `${payload}.${sig}`;
}

export function verifyVoterSessionToken(
  token: string | undefined,
  expectedRunId?: string
): VoterSession | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSecret())
    .update(`voter:${payload}`)
    .digest("hex");
  if (!timingSafeHexEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as VoterSession;
    if (
      !parsed ||
      typeof parsed.email !== "string" ||
      typeof parsed.run_id !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (expectedRunId && parsed.run_id !== expectedRunId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getAuthenticatedVoter(
  expectedRunId?: string
): Promise<VoterSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(VOTER_COOKIE_NAME)?.value;
  return verifyVoterSessionToken(token, expectedRunId);
}

export function getVoterCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: VOTER_SESSION_TTL_SECONDS,
  };
}
