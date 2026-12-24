import { Empty, Head } from "@/components/ui";
import { withUser } from "@/lib/db";
import { fmtSize, MATERIAL_LABEL } from "@/lib/format";
import { approvedPage } from "@/lib/session";

export const metadata = { title: "Tài liệu" };
export default async function Materials() {
  const u = await approvedPage();
  const rows = await withUser(u.id, (tx) => tx.rows("select m.id,m.title,m.kind,m.size_bytes,m.page_count,c.no,c.title chapter from materials m left join chapters c on c.no=m.chapter_no order by c.no nulls last,m.title"));
  const groups = [...new Set(rows.map((r) => r.no))];
  return (
    <>
      <Head title="Tài liệu" sub="Tài liệu cô Hiền chia sẻ cho lớp của em." />
      {!rows.length && <Empty>Cô chưa chia sẻ tài liệu nào cho lớp.</Empty>}
      {groups.map((g) => {
        const list = rows.filter((r) => r.no === g);
        return (
          <section key={g ?? 0} className="mb-6"><h2 className="mb-2">{g ? `Chương ${g}. ${list[0].chapter}` : "Tài liệu chung"}</h2>
            <ul className="panel divide-y divide-line !py-1">{list.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span><b>{m.title}</b><span className="block text-sm text-mute">{MATERIAL_LABEL[m.kind]}{m.page_count ? `, ${m.page_count} trang` : ""}, {fmtSize(m.size_bytes)}</span></span>
                <a className="btn btn-sm" href={`/api/materials/${m.id}`} target="_blank" rel="noopener">Mở tài liệu</a>
              </li>))}</ul>
          </section>
        );
      })}
    </>
  );
}
