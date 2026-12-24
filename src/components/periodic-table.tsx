"use client";
import { useRef, useState } from "react";
import { CHAPTERS, ELEMENTS, groupName, KIND, type El } from "@/lib/elements";

const at = new Map(ELEMENTS.map((e) => [`${e.row}/${e.col}`, e]));
const MOVE: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

function Detail({ e, className }: { e: El; className: string }) {
  return (
    <div className={`items-center gap-4 ${className}`} aria-live="polite">
      <div className="flex size-24 shrink-0 flex-col justify-between rounded-lg p-2 text-ink" style={{ background: KIND[e.kind].bg }}>
        <span className="text-sm leading-none font-semibold tabular-nums">{e.z}</span><span className="text-4xl leading-none font-bold">{e.sym}</span><span className="text-xs leading-none tabular-nums">{e.mass}</span>
      </div>
      <div className="min-w-0"><p className="text-xl leading-tight font-bold">{e.name}</p><p className="text-sm text-mute">{KIND[e.kind].label}</p>
        <p className="mt-1 text-sm">Chu kì {e.period}{e.group ? `, nhóm ${groupName(e.group)}` : ""}</p></div>
    </div>
  );
}

export function PeriodicTable() {
  const [z, setZ] = useState(29);
  const [ch, setCh] = useState<number | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const lit = ch == null ? null : new Set(CHAPTERS[ch].syms.split(" "));
  const cur = ELEMENTS[z - 1];
  const go = (e: El) => { setZ(e.z); grid.current?.querySelector<HTMLElement>(`[data-z="${e.z}"]`)?.focus(); };
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Làm nổi nguyên tố theo chương">
        {CHAPTERS.map((c, i) => (
          <button key={c.title} type="button" aria-pressed={ch === i} onClick={() => setCh(ch === i ? null : i)}
            className={`rounded-lg border px-3 py-1.5 text-sm ${ch === i ? "border-cu-deep bg-cu-deep font-semibold text-white" : "border-line bg-white hover:border-cu"}`}>{i + 1}. {c.title}</button>
        ))}
      </div>
      <Detail e={cur} className="mb-3 flex md:hidden" />
      <p className="hint mb-2 md:hidden">Vuốt ngang để xem hết bảng.</p>
      <div className="overflow-x-auto pb-2">
        <div ref={grid} className="relative grid min-w-[700px] grid-cols-[repeat(18,minmax(0,1fr))] gap-[3px]" role="group" aria-label="Bảng tuần hoàn các nguyên tố hóa học. Dùng phím mũi tên để di chuyển."
          onKeyDown={(ev) => {
            const m = MOVE[ev.key];
            if (!m) return;
            ev.preventDefault();
            for (let r = cur.row + m[0], c = cur.col + m[1]; r >= 1 && r <= 9 && c >= 1 && c <= 18; r += m[0], c += m[1]) { const n = at.get(`${r}/${c}`); if (n) return go(n); }
          }}>
          <Detail e={cur} className="col-[4/13] row-[1/4] hidden md:flex" />
          {ELEMENTS.map((e) => (
            <button key={e.z} type="button" data-z={e.z} tabIndex={e.z === z ? 0 : -1} aria-label={`${e.name}, số hiệu ${e.z}`} onMouseEnter={() => setZ(e.z)} onFocus={() => setZ(e.z)} onClick={() => setZ(e.z)}
              style={{ gridRow: e.row, gridColumn: e.col, background: KIND[e.kind].bg, marginTop: e.row === 8 ? 10 : 0 }}
              className={`flex aspect-square flex-col items-start justify-between rounded-[4px] p-[3px] text-ink transition-opacity lg:p-1 ${lit && !lit.has(e.sym) ? "opacity-20" : ""} ${e.z === z ? "ring-2 ring-ink" : ""}`}>
              <span className="text-[10px] leading-none tabular-nums">{e.z}</span><span className="text-[15px] leading-none font-bold lg:text-lg">{e.sym}</span><span className="hidden w-full truncate text-left text-[10px] leading-tight xl:block">{e.name}</span>
            </button>
          ))}
        </div>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-mute">
        {Object.values(KIND).map((k) => <li key={k.label} className="flex items-center gap-1.5"><span className="size-3 rounded-sm" style={{ background: k.bg }} />{k.label}</li>)}
      </ul>
    </div>
  );
}
