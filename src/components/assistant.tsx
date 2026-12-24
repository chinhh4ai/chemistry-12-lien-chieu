"use client";
import { MessageCircleQuestion, Plus, Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { forwardQuestion } from "@/app/student/actions";
import { Chem } from "./chem";

type Msg = { id?: string; role: "user" | "assistant"; content: string; category?: string | null; forwarded?: boolean };
type Ctx = { session: string; question: string; label: string };
const SUGGEST = ["Vì sao phản ứng xà phòng hóa là một chiều?", "Phân biệt glucose và fructose thế nào?", "Cách tính sức điện động chuẩn của pin?"];
export const askAssistant = (c: Ctx) => window.dispatchEvent(new CustomEvent("assistant", { detail: c }));

function Rich({ text }: { text: string }) {
  return <>{text.split("\n").map((l, i) => {
    const li = /^\s*[-•*] /.test(l), body = l.replace(/^\s*[-•*] /, "").replace(/^#+ /, "");
    const parts = body.split(/\*\*(.+?)\*\*/g).map((p, k) => (k % 2 ? <b key={k}><Chem>{p}</Chem></b> : <Chem key={k}>{p}</Chem>));
    return body.trim() ? <p key={i} className={li ? "relative pl-4 before:absolute before:left-1 before:content-['•']" : ""}>{parts}</p> : null;
  })}</>;
}

export function Assistant() {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState<boolean | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const conv = useRef(""), list = useRef<HTMLDivElement>(null), input = useRef<HTMLTextAreaElement>(null), trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const f = (e: Event) => { setCtx((e as CustomEvent<Ctx>).detail); setOpen(true); };
    window.addEventListener("assistant", f);
    return () => window.removeEventListener("assistant", f);
  }, []);
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    if (ready !== null) return;
    fetch("/api/chat").then((r) => r.json()).then((d) => { conv.current = d.messages[0]?.conversation_id ?? crypto.randomUUID(); setMsgs((m) => (m.length ? m : d.messages)); setReady(d.ready); }).catch(() => setErr("Không tải được trợ lý. Em mở lại sau nhé."));
  }, [open, ready]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [msgs, open]);
  const close = () => { setOpen(false); trigger.current?.focus(); };

  async function send(q: string) {
    q = q.trim();
    if (!q || busy || !ready) return;
    setBusy(true); setErr(""); setText("");
    setMsgs((m) => [...m, { role: "user", content: q }, { role: "assistant", content: "" }]);
    const patch = (f: (m: Msg) => Msg, back = 1) => setMsgs((m) => m.map((x, i) => (i === m.length - back ? f(x) : x)));
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversation: conv.current, message: q, session: ctx?.session, question: ctx?.question }) });
      if (!r.ok) { setMsgs((m) => m.slice(0, -2)); setText(q); setErr((await r.json()).error); return; }
      const category = r.headers.get("X-Category"), id = r.headers.get("X-Message-Id") ?? undefined;
      patch((x) => ({ ...x, id, category }), 2);
      const rd = r.body!.getReader(), dec = new TextDecoder();
      for (;;) { const { done, value } = await rd.read(); if (done) break; const t = dec.decode(value, { stream: true }); patch((x) => ({ ...x, category, content: x.content + t })); }
    } catch { setErr("Mất kết nối. Em thử lại nhé."); } finally { setBusy(false); }
  }

  return (
    <>
      <button ref={trigger} type="button" className="btn h-10 !px-3" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}><MessageCircleQuestion size={18} aria-hidden /><span className="max-sm:sr-only">Trợ lý hóa học</span></button>
      {open && (
        <section role="dialog" aria-label="Trợ lý hóa học" onKeyDown={(e) => e.key === "Escape" && close()} className="fixed inset-0 z-40 flex flex-col border-line bg-white sm:inset-y-0 sm:right-0 sm:left-auto sm:w-[26rem] sm:border-l sm:shadow-[0_0_40px_rgb(11_35_65/0.18)]">
          <header className="flex items-center justify-between gap-2 bg-night px-4 py-3 text-white">
            <div><h2 className="text-base">Trợ lý hóa học</h2><p className="text-[13px] text-[#c9d8e8]">AI có thể nhầm. Em kiểm tra lại nhé.</p></div>
            <span className="flex">
              <button type="button" title="Cuộc trò chuyện mới" aria-label="Cuộc trò chuyện mới" disabled={busy} className="flex size-10 items-center justify-center rounded-lg hover:bg-white/10" onClick={() => { conv.current = crypto.randomUUID(); setMsgs([]); setCtx(null); setErr(""); input.current?.focus(); }}><Plus size={20} aria-hidden /></button>
              <button type="button" aria-label="Đóng trợ lý" className="flex size-10 items-center justify-center rounded-lg hover:bg-white/10" onClick={close}><X size={20} aria-hidden /></button></span>
          </header>
          <div ref={list} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
            {!msgs.length && <div>
              <p className="font-semibold">Em đang vướng chỗ nào?</p>
              <p className="mt-1 text-sm text-mute">Mình chỉ hỗ trợ môn Hóa học. Cô Hiền có thể xem lại các cuộc trò chuyện ở đây. Em đừng gửi thông tin riêng tư nhé.</p>
              {ready && <ul className="mt-4 space-y-2">{SUGGEST.map((s) => <li key={s}><button type="button" className="w-full rounded-lg border border-line px-3 py-2 text-left text-sm hover:border-cu hover:text-cu" onClick={() => send(s)}>{s}</button></li>)}</ul>}
            </div>}
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
                <div className={`max-w-[92%] space-y-1.5 rounded-xl px-3.5 py-2.5 text-[15px] break-words ${m.role === "user" ? "bg-cu text-white" : "w-fit bg-paper"}`}>
                  {m.content ? <Rich text={m.content} /> : <p className="text-mute">Đang suy nghĩ</p>}
                  {m.role === "assistant" && m.category === "off_topic" && msgs[i - 1]?.id && (msgs[i - 1].forwarded ? <p className="text-sm font-semibold text-ok">Đã gửi cho cô Hiền.</p>
                    : <button type="button" className="btn btn-sm" onClick={async () => { const r = await forwardQuestion(msgs[i - 1].id!); if (r.ok) setMsgs((a) => a.map((x, k) => (k === i - 1 ? { ...x, forwarded: true } : x))); else setErr(r.msg); }}>Gửi câu hỏi cho cô Hiền</button>)}
                </div></div>))}
          </div>
          <form className="border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); send(text); }}>
            {err && <p role="alert" className="mb-2 rounded-lg bg-phph-soft px-3 py-2 text-sm text-phph">{err}</p>}
            {ready === false && <p className="mb-2 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">Trợ lý chưa được bật. Em hỏi trực tiếp cô Hiền nhé.</p>}
            {ctx && <p className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-cu-soft px-3 py-1.5 text-sm text-cu-deep">Đang hỏi về: {ctx.label}<button type="button" className="font-semibold underline" onClick={() => setCtx(null)}>Bỏ</button></p>}
            <div className="flex items-end gap-2">
              <textarea ref={input} className="field max-h-40 min-h-11 flex-1 resize-none field-sizing-content" rows={1} maxLength={2000} aria-label="Câu hỏi" placeholder="Hỏi về Hóa học" value={text} disabled={!ready} onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }} />
              <button className="btn btn-main size-11 !p-0" aria-label="Gửi" disabled={busy || !ready || !text.trim()}><Send size={18} aria-hidden /></button></div>
          </form>
        </section>
      )}
    </>
  );
}
