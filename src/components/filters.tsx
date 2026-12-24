import type { Tx } from "@/lib/db";

export type ClassRow = { id: string; name: string; school_year: string; status: string; code: string; requires_code: boolean };
export const allClasses = (tx: Tx) => tx.rows<ClassRow>("select id,name,school_year,status,code,requires_code from classes order by school_year desc,name");
export const uuidOr = (v?: string) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : null);

export function ClassFilter({ classes, year, cls, children }: { classes: ClassRow[]; year?: string; cls?: string | null; children?: React.ReactNode }) {
  const years = [...new Set(classes.map((c) => c.school_year))];
  return (
    <form className="no-print mb-5 flex flex-wrap items-end gap-3">
      <label><span className="label">Năm học</span><select className="field" name="year" defaultValue={year ?? ""}><option value="">Tất cả</option>{years.map((y) => <option key={y}>{y}</option>)}</select></label>
      <label><span className="label">Lớp</span><select className="field" name="class" defaultValue={cls ?? ""}><option value="">Tất cả</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.school_year})</option>)}</select></label>
      {children}
      <button className="btn">Lọc</button>
    </form>
  );
}
export const ClassChecks = ({ classes, checked = [] }: { classes: ClassRow[]; checked?: string[] }) => (
  <div className="flex flex-wrap gap-2">
    {classes.map((c) => (
      <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm has-checked:border-cu has-checked:bg-cu-soft">
        <input type="checkbox" name="class" value={c.id} defaultChecked={checked.includes(c.id)} className="size-4 accent-cu" />{c.name}</label>
    ))}
    {!classes.length && <span className="hint">Chưa có lớp đang hoạt động.</span>}
  </div>
);
