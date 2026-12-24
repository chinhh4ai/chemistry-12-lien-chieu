"use client";
import { useEffect, useRef, useState } from "react";
import { ActionForm, Submit } from "@/components/action-form";
import { submitWork } from "../../actions";

/** Giữ bản nháp trên máy để tải lại trang không mất bài. */
export function WorkForm({ recipient, submitted, total, children }: { recipient: string; submitted: boolean; total: number; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const key = `work:${recipient}`;
  const [done, setDone] = useState(0);
  const fields = () => [...(box.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input[name],textarea[name]") ?? [])];
  const count = () => {
    const names = new Set<string>();
    for (const f of new FormData(box.current!.closest("form")!).entries()) if ((f[0].startsWith("q_") || f[0].startsWith("tf_")) && String(f[1]).trim()) names.add(f[0].split(".")[0].replace("tf_", "q_"));
    setDone(names.size);
  };
  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem(key) ?? "null") as Record<string, string> | null;
      if (d) for (const f of fields()) {
        if (!(f.name in d)) continue;
        if (f instanceof HTMLInputElement && f.type === "radio") f.checked = f.value === d[f.name]; else f.value = d[f.name];
      }
    } catch { /* bản nháp hỏng thì bỏ qua */ }
    count();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const save = () => {
    const d: Record<string, string> = {};
    for (const f of fields()) if (f instanceof HTMLInputElement && f.type === "radio" ? f.checked : f.value) d[f.name] = f.value;
    try { localStorage.setItem(key, JSON.stringify(d)); } catch { /* hết dung lượng */ }
    count();
  };
  return (
    <ActionForm onDone={() => localStorage.removeItem(key)} action={async (p, f) => {
      // Ghép bốn ý đúng/sai thành một chuỗi, ý bỏ trống là "-".
      const tf = new Map<string, string[]>();
      for (const [k, v] of [...f.entries()]) if (k.startsWith("tf_")) { const [id, i] = k.slice(3).split("."); tf.set(id, Object.assign(tf.get(id) ?? ["-", "-", "-", "-"], { [i]: String(v) })); f.delete(k); }
      for (const [id, a] of tf) f.set(`q_${id}`, a.join(""));
      return submitWork(p, f);
    }}>
      <input type="hidden" name="recipient" value={recipient} />
      <div ref={box} onChange={save}>{children}</div>
      <div className="sticky bottom-0 -mx-1 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-paper px-1 py-3">
        <span className="text-sm text-mute">{total > 0 && `Đã trả lời ${done}/${total} câu. `}Bản nháp được lưu trên máy này.</span>
        <Submit confirm={total > done ? `Còn ${total - done} câu chưa trả lời. Em vẫn nộp?` : undefined}>{submitted ? "Nộp lại" : "Nộp bài"}</Submit>
      </div>
    </ActionForm>
  );
}
