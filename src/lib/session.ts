import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_EMAIL, secureCookies, testLogin } from "./env";
import { withUser, UserError, type Tx } from "./db";

const COOKIE = secureCookies ? "__Host-chem_session" : "chem_session";
const DAYS = 14;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export type User = { id: string; email: string; full_name: string; school: string; role: "admin" | "student" };

async function setCookie(token: string, days: number) {
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: secureCookies, path: "/", maxAge: days * 86400 });
}
export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await withUser(null, (tx) => tx.run("select app.session_create($1,$2,$3)", [userId, hash(token), DAYS]));
  await setCookie(token, DAYS);
}
export async function startTestSession() {
  const token = randomBytes(32).toString("base64url");
  await withUser(null, (tx) => tx.run("select app.session_create_test($1)", [hash(token)]));
  await setCookie(token, 1);
}

export async function endSession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await withUser(null, (tx) => tx.run("select app.session_delete($1)", [hash(t)]));
  jar.delete({ name: COOKIE, path: "/", secure: secureCookies });
}

export const getUser = cache(async (): Promise<User | null> => {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const u = await withUser(null, (tx) => tx.one<User & { is_test: boolean }>("select * from app.session_user($1)", [hash(t)]));
  return u && (!u.is_test || testLogin) ? u : null;
});

export const isAdmin = (u: User | null): u is User => !!u && u.role === "admin" && u.email === ADMIN_EMAIL;
export const homeOf = (u: User) => (isAdmin(u) ? "/admin" : "/student");

/** Dùng trong trang: chuyển hướng nếu không đủ quyền. */
export async function adminPage(): Promise<User> {
  const u = await getUser();
  if (!u) redirect("/");
  if (!isAdmin(u)) redirect("/student");
  return u;
}
export async function studentPage(): Promise<User> {
  const u = await getUser();
  if (!u) redirect("/");
  if (isAdmin(u)) redirect("/admin");
  return u;
}
/** Học sinh phải có ít nhất một lớp đã duyệt và không bị khóa mới vào được phần học tập. */
export async function approvedPage(): Promise<User> {
  const u = await studentPage();
  const ok = await withUser(u.id, (tx) => tx.one("select 1 from class_members where status='approved' and app.has_class(class_id) limit 1"));
  if (!ok) redirect("/student/join");
  return u;
}

/** Dùng trong server action / API: ném lỗi nếu không đủ quyền. */
export async function asAdmin<T>(fn: (tx: Tx, u: User) => Promise<T>): Promise<T> {
  const u = await getUser();
  if (!isAdmin(u)) throw new UserError("Chỉ quản trị viên được thực hiện thao tác này.");
  return withUser(u.id, (tx) => fn(tx, u));
}
export async function asStudent<T>(fn: (tx: Tx, u: User) => Promise<T>): Promise<T> {
  const u = await getUser();
  if (!u || u.role !== "student") throw new UserError("Em cần đăng nhập lại.");
  return withUser(u.id, (tx) => fn(tx, u));
}
