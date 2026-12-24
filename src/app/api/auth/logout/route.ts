import { NextResponse } from "next/server";
import { APP_URL } from "@/lib/env";
import { endSession } from "@/lib/session";

export async function POST() {
  await endSession();
  return NextResponse.redirect(`${APP_URL}/`, 303);
}
