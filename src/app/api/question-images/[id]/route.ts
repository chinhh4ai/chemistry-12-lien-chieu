import { withUser } from "@/lib/db";
import { getUser } from "@/lib/session";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await getUser();
  const { id } = await params;
  if (!u) return new Response("Cần đăng nhập", { status: 401 });
  const f = /^[0-9a-f-]{36}$/i.test(id) ? await withUser(u.id, (tx) => tx.one<{ data: Buffer }>("select data from question_images where question_id=$1", [id])) : undefined;
  if (!f) return new Response("Không tìm thấy", { status: 404 });
  return new Response(new Uint8Array(f.data), { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=3600" } });
}
