import "server-only";
import { revalidatePath } from "next/cache";
import { errorMessage } from "./db";

export type Result = { ok: boolean; msg: string; id?: string; t: number };
/** Bọc server action: trả thông báo thay vì ném lỗi, làm mới toàn bộ dữ liệu khi thành công. */
export async function act(fn: () => Promise<string | { msg: string; id: string }>): Promise<Result> {
  try {
    const r = await fn();
    revalidatePath("/", "layout");
    return { ok: true, t: Date.now(), ...(typeof r === "string" ? { msg: r } : r) };
  } catch (e) {
    return { ok: false, msg: errorMessage(e), t: Date.now() };
  }
}
