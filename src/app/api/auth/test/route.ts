import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { APP_URL, TEST_LOGIN_PASSWORD, TEST_LOGIN_USER, testLogin } from "@/lib/env";
import { startTestSession } from "@/lib/session";

const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
let fails: number[] = [];

/** Tài khoản thử tạm thời, chỉ tồn tại khi có TEST_LOGIN_USER và TEST_LOGIN_PASSWORD. */
export async function POST(req: NextRequest) {
  if (!testLogin) return new NextResponse("Not found", { status: 404 });
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return new NextResponse("Forbidden", { status: 403 });
  fails = fails.filter((t) => t > Date.now() - 15 * 60_000);
  if (fails.length >= 10) return NextResponse.redirect(`${APP_URL}/?error=test_locked`, 303);
  const f = await req.formData();
  const okUser = same(String(f.get("username") ?? ""), TEST_LOGIN_USER), okPass = same(String(f.get("password") ?? ""), TEST_LOGIN_PASSWORD);
  if (!okUser || !okPass) {
    fails.push(Date.now());
    return NextResponse.redirect(`${APP_URL}/?error=test_failed`, 303);
  }
  await startTestSession();
  return NextResponse.redirect(`${APP_URL}/`, 303);
}
