import Link from "next/link";

const TONE: Record<string, string> = {
  active: "bg-ok-soft text-ok", approved: "bg-ok-soft text-ok", graded: "bg-ok-soft text-ok",
  pending: "bg-phph-soft text-phph", submitted: "bg-phph-soft text-phph",
  locked: "bg-warn-soft text-warn", suspended: "bg-warn-soft text-warn", rejected: "bg-warn-soft text-warn",
};
export const Badge = ({ s, children }: { s?: string; children: React.ReactNode }) => (
  <span className={`inline-block rounded-md px-2 py-0.5 text-[13px] font-semibold whitespace-nowrap ${TONE[s ?? ""] ?? "bg-paper text-mute"}`}>{children}</span>
);
export const Head = ({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) => (
  <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div><h1>{title}</h1>{sub && <p className="mt-1 max-w-[70ch] text-mute">{sub}</p>}</div>
    {children && <div className="no-print flex flex-wrap gap-2">{children}</div>}
  </header>
);
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="rounded-xl border border-dashed border-line bg-white px-5 py-8 text-center text-mute">{children}</p>;

/** Ô "nguyên tố": ký hiệu lớp/chương kèm một con số, như ô trong bảng tuần hoàn. */
export const Tile = ({ no, sym, className = "" }: { no: string | number; sym: string; className?: string }) => (
  <span className={`relative inline-flex size-16 shrink-0 flex-col items-center justify-center rounded-lg bg-cu-deep text-white ${className}`} aria-hidden>
    <span className="absolute top-1 left-1.5 text-[11px] leading-none tabular-nums opacity-80">{no}</span>
    <span className="mt-2 text-lg leading-none font-bold">{sym}</span>
  </span>
);
export const Pager = ({ page, pages, href }: { page: number; pages: number; href: (p: number) => string }) => pages < 2 ? null : (
  <nav className="mt-5 flex items-center justify-center gap-3" aria-label="Phân trang">
    {page > 1 && <Link className="btn btn-sm" href={href(page - 1)}>Trang trước</Link>}
    <span className="text-sm text-mute tabular-nums">Trang {page}/{pages}</span>
    {page < pages && <Link className="btn btn-sm" href={href(page + 1)}>Trang sau</Link>}
  </nav>
);
export const Bar = ({ value, label }: { value: number | null; label: string }) => (
  <div className="grid grid-cols-[minmax(0,1fr)_3.5rem] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,15rem)_1fr_3.5rem]">
    <span className="col-span-2 text-sm sm:col-span-1">{label}</span>
    <span className="h-3 rounded-r bg-paper"><span className="block h-3 rounded-r bg-cu" style={{ width: `${value ?? 0}%` }} /></span>
    <span className="num text-sm font-semibold">{value == null ? "–" : `${Math.round(value)}%`}</span>
  </div>
);
