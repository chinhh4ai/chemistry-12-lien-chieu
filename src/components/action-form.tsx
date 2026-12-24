"use client";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, useTransition } from "react";
import type { Result } from "@/lib/action";

const Pending = createContext(false);
type Props = {
  action: (prev: unknown, f: FormData) => Promise<Result>;
  children: React.ReactNode; className?: string; confirm?: string; reset?: boolean; goto?: string; onDone?: () => void;
};
/** Form gọi server action: giữ dữ liệu đã nhập khi lỗi. Lỗi hiện tại chỗ, thành công hiện ở Toaster. */
export function ActionForm({ action, children, className, confirm: ask, reset, goto, onDone }: Props) {
  const [res, setRes] = useState<Result | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form className={className} onSubmit={(e) => {
      e.preventDefault();
      const form = e.currentTarget, btn = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      const q = btn?.dataset.confirm ?? ask;
      if (q && !window.confirm(q)) return;
      const data = new FormData(form, btn);
      start(async () => {
        const r = await action(null, data).catch((): Result => ({ ok: false, msg: "Mất kết nối. Vui lòng thử lại.", t: Date.now() }));
        setRes(r);
        if (r.ok) {
          window.dispatchEvent(new CustomEvent("toast", { detail: r.msg }));
          if (reset) form.reset();
          onDone?.();
          if (goto) router.push(goto.replace(":id", r.id ?? ""));
        }
      });
    }}>
      <Pending value={pending}>{children}</Pending>
      <div aria-live="polite" className="contents">
        {res && !res.ok && <p className="col-span-full mt-2 w-full rounded-lg px-3 py-2 text-sm bg-phph-soft text-phph">{res.msg}</p>}
      </div>
    </form>
  );
}
export function Submit({ children, className = "btn btn-main", confirm: ask, ...rest }: { children: React.ReactNode; className?: string; confirm?: string; name?: string; value?: string; disabled?: boolean }) {
  const pending = useContext(Pending);
  return <button type="submit" {...rest} data-confirm={ask} className={className} disabled={pending || rest.disabled} aria-busy={pending}>{children}</button>;
}
export function SelectAll({ name, label }: { name: string; label: string }) {
  return (
    <input type="checkbox" aria-label={label} className="size-4 accent-cu" onChange={(e) => {
      e.target.form?.querySelectorAll<HTMLInputElement>(`input[name="${name}"]:not(:disabled)`).forEach((x) => { x.checked = e.target.checked; });
    }} />
  );
}
export function PrintButton() {
  return <button className="btn btn-main" onClick={() => window.print()}>In hoặc lưu PDF</button>;
}

/** Đặt ở layout gốc để thông báo còn hiện khi form vừa gửi đã biến mất khỏi trang. */
export function Toaster() {
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const show = (e: Event) => { setMsg((e as CustomEvent<string>).detail); clearTimeout(t); t = setTimeout(() => setMsg(""), 8000); };
    window.addEventListener("toast", show);
    return () => { window.removeEventListener("toast", show); clearTimeout(t); };
  }, []);
  return (
    <div role="status" className="no-print pointer-events-none fixed inset-x-4 top-4 z-50 flex justify-center">
      {msg && <p className="pointer-events-auto flex max-w-xl items-center gap-4 rounded-xl bg-ok px-5 py-3 font-semibold text-white">{msg}<button type="button" className="text-sm underline" onClick={() => setMsg("")}>Đóng</button></p>}
    </div>
  );
}
