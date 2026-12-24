import { createRemoteJWKSet, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { withUser } from "@/lib/db";
import { APP_URL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, googleReady } from "@/lib/env";
import { startSession } from "@/lib/session";

const jwks = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export async function GET(req: NextRequest) {
  const fail = (code: string) => NextResponse.redirect(`${APP_URL}/?error=${code}`);
  const jar = await cookies();
  const [state, nonce, verifier] = (jar.get("chem_oauth")?.value ?? "").split(".");
  jar.delete({ name: "chem_oauth", path: "/api/auth" });
  const code = req.nextUrl.searchParams.get("code");
  if (!googleReady) return fail("google_not_configured");
  if (!code || !state || req.nextUrl.searchParams.get("state") !== state) return fail("login_cancelled");
  try {
    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({ code, client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET, code_verifier: verifier, grant_type: "authorization_code", redirect_uri: `${APP_URL}/api/auth/callback` }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) throw new Error(`Google token endpoint: ${r.status}`);
    const { id_token } = (await r.json()) as { id_token: string };
    const { payload } = await jwtVerify(id_token, jwks, { issuer: ["https://accounts.google.com", "accounts.google.com"], audience: GOOGLE_CLIENT_ID, algorithms: ["RS256"] });
    if (payload.nonce !== nonce || payload.email_verified !== true || !payload.sub || typeof payload.email !== "string") return fail("login_failed");
    const u = await withUser(null, (tx) => tx.one<{ id: string }>("select app.login_google($1,$2,$3) id", [payload.sub, payload.email, payload.name ?? ""]));
    await startSession(u!.id);
    return NextResponse.redirect(`${APP_URL}/`);
  } catch (e) {
    console.error("Đăng nhập Google thất bại:", e instanceof Error ? e.message : e);
    return fail("login_failed");
  }
}
