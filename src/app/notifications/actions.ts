"use server";
import { act, type Result } from "@/lib/action";
import { UserError, withUser } from "@/lib/db";
import { getUser } from "@/lib/session";

export async function markAllRead(): Promise<Result> {
  return act(async () => {
    const u = await getUser();
    if (!u) throw new UserError("Cần đăng nhập lại.");
    await withUser(u.id, (tx) => tx.run("update notifications set is_read=true where not is_read"));
    return "Đã đánh dấu đã đọc.";
  });
}
