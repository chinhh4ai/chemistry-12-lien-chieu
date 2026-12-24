import { ActionForm, Submit } from "@/components/action-form";
import { allClasses, ClassChecks } from "@/components/filters";
import { Badge, Empty, Head } from "@/components/ui";
import { withUser } from "@/lib/db";
import { fmtSize, MATERIAL_LABEL } from "@/lib/format";
import { adminPage } from "@/lib/session";
import { deleteMaterial, setMaterialClasses, uploadMaterial } from "../actions";

export const metadata = { title: "Kho học liệu" };
export default async function Materials({ searchParams }: { searchParams: Promise<{ kind?: string; chapter?: string }> }) {
  const u = await adminPage();
  const sp = await searchParams;
  const d = await withUser(u.id, async (tx) => ({
    classes: (await allClasses(tx)).filter((c) => c.status === "active"),
    chapters: await tx.rows("select * from chapters order by no"),
    rows: await tx.rows(`select m.*,c.title chapter,coalesce(array_agg(mc.class_id::text) filter(where mc.class_id is not null),'{}') class_ids from materials m left join chapters c on c.no=m.chapter_no left join material_classes mc on mc.material_id=m.id
      where ($1::text is null or m.kind=$1) and ($2::int is null or m.chapter_no=$2) group by m.id,c.title order by m.chapter_no nulls first,m.title`, [sp.kind || null, Number(sp.chapter) || null]),
  }));
  const kinds = Object.entries(MATERIAL_LABEL);
  return (
    <>
      <Head title="Kho học liệu" sub="Mỗi tài liệu lưu một bản, chia sẻ cho nhiều lớp. Học sinh chỉ thấy tài liệu của lớp mình." />
      <details className="panel mb-6"><summary className="font-semibold text-cu">Tải tài liệu mới</summary>
        <ActionForm action={uploadMaterial} reset className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="sm:col-span-2"><span className="label">Tệp (PDF, DOCX, PPTX, XLSX, tối đa 25 MB)</span><input className="field" type="file" name="file" required accept=".pdf,.docx,.pptx,.xlsx" /></label>
          <label><span className="label">Loại</span><select className="field" name="kind">{kinds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="sm:col-span-2"><span className="label">Tên hiển thị</span><input className="field" name="title" maxLength={200} placeholder="Để trống sẽ dùng tên tệp" /></label>
          <label><span className="label">Chương</span><select className="field" name="chapter"><option value="">Dùng chung</option>{d.chapters.map((c) => <option key={c.no} value={c.no}>{c.no}. {c.title}</option>)}</select></label>
          <div className="sm:col-span-3"><span className="label">Chia sẻ cho lớp</span><ClassChecks classes={d.classes} /></div>
          <div><Submit>Tải lên</Submit></div>
        </ActionForm></details>
      <form className="mb-5 flex flex-wrap items-end gap-3">
        <label><span className="label">Loại</span><select className="field" name="kind" defaultValue={sp.kind ?? ""}><option value="">Tất cả</option>{kinds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label><span className="label">Chương</span><select className="field" name="chapter" defaultValue={sp.chapter ?? ""}><option value="">Tất cả</option>{d.chapters.map((c) => <option key={c.no} value={c.no}>{c.no}. {c.title}</option>)}</select></label>
        <button className="btn">Lọc</button></form>
      {d.rows.length ? <ul className="space-y-3">{d.rows.map((m) => (
        <li key={m.id} className="panel !p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><b>{m.title}</b><p className="text-sm text-mute">{MATERIAL_LABEL[m.kind]}{m.chapter_no ? `, chương ${m.chapter_no}` : ""}{m.page_count ? `, ${m.page_count} trang` : ""}, {fmtSize(m.size_bytes)}</p></div>
            <div className="flex items-center gap-2"><Badge s={m.class_ids.length ? "active" : ""}>{m.class_ids.length ? `${m.class_ids.length} lớp` : "Chưa chia sẻ"}</Badge><a className="btn btn-sm" href={`/api/materials/${m.id}`} target="_blank" rel="noopener">Mở</a></div>
          </div>
          <details className="mt-2"><summary className="text-sm font-semibold text-cu">Chia sẻ và quản lý</summary>
            <ActionForm action={setMaterialClasses} className="mt-3"><input type="hidden" name="id" value={m.id} /><ClassChecks classes={d.classes} checked={m.class_ids} /><Submit className="btn btn-sm btn-main mt-3">Lưu chia sẻ</Submit></ActionForm>
            <ActionForm action={deleteMaterial} className="mt-3"><input type="hidden" name="id" value={m.id} /><Submit className="btn btn-sm btn-danger" confirm={`Xóa hẳn "${m.title}"? Không khôi phục được.`}>Xóa tài liệu</Submit></ActionForm>
          </details></li>))}</ul> : <Empty>Không có tài liệu phù hợp.</Empty>}
    </>
  );
}
