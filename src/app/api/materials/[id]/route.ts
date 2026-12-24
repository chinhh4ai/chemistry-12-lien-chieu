import { withUser } from "@/lib/db";
import { getUser } from "@/lib/session";

const UUID = /^[0-9a-f-]{36}$/i;
/** RLS quyết định ai đọc được: quản trị, hoặc học sinh thuộc lớp đã duyệt được gán tài liệu. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await getUser();
  const { id } = await params;
  if (!u) return new Response("Cần đăng nhập", { status: 401 });
  const f = UUID.test(id) ? await withUser(u.id, (tx) => tx.one<{ filename: string; mime: string; data: Buffer }>(
    "select m.filename, m.mime, f.data from materials m join material_files f on f.material_id=m.id where m.id=$1", [id])) : undefined;
  if (!f) return new Response("Không tìm thấy", { status: 404 });
  return new Response(new Uint8Array(f.data), { headers: {
    "Content-Type": f.mime, "Content-Length": String(f.data.length), "Cache-Control": "private, no-store",
    "Content-Disposition": `${f.mime === "application/pdf" ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.filename)}`,
  } });
}
