import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { APP_URL, GOOGLE_CLIENT_ID, googleReady, secureCookies } from "@/lib/env";

export async function GET() {
  if (!googleReady) return NextResponse.redirect(`${APP_URL}/?error=google_not_configured`);
  const [state, nonce, verifier] = [0, 0, 0].map(() => randomBytes(32).toString("base64url"));
  (await cookies()).set("chem_oauth", `${state}.${nonce}.${verifier}`, { httpOnly: true, sameSite: "lax", secure: secureCookies, path: "/api/auth", maxAge: 600 });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID, redirect_uri: `${APP_URL}/api/auth/callback`, response_type: "code", scope: "openid email profile",
    state, nonce, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", prompt: "select_account",
  }).toString();
  return NextResponse.redirect(url);
}
