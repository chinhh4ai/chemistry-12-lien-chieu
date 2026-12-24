import { NextResponse, type NextRequest } from "next/server";
import { withUser } from "@/lib/db";
import { ADMIN_EMAIL, APP_URL, demoMode } from "@/lib/env";
import { startSession } from "@/lib/session";

/** Tài khoản mẫu cố định; hàm app.login_demo từ chối nếu database không phải database demo. */
const ACCOUNTS: Record<string, string> = {
  teacher: ADMIN_EMAIL, approved: "hocsinh1@example.com", pending: "hocsinh11@example.com", rejected: "hocsinh15@example.com", new: "hocsinh16@example.com",
};

export async function POST(req: NextRequest) {
  if (!demoMode) return new NextResponse("Not found", { status: 404 });
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return new NextResponse("Forbidden", { status: 403 });
  const email = ACCOUNTS[String((await req.formData()).get("account"))];
  if (!email) return NextResponse.redirect(`${APP_URL}/`, 303);
  const u = await withUser(null, (tx) => tx.one<{ id: string }>("select app.login_demo($1) id", [email]));
  await startSession(u!.id);
  return NextResponse.redirect(`${APP_URL}/`, 303);
}
