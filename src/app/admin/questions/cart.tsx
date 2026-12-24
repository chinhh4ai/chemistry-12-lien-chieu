"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";

const KEY = "question-cart";
const EMPTY = "[]";
export function readCart(): string[] { try { return JSON.parse(localStorage.getItem(KEY) ?? EMPTY); } catch { return []; } }
export function writeCart(v: string[]) { localStorage.setItem(KEY, JSON.stringify(v)); window.dispatchEvent(new Event("cart")); }
const sub = (f: () => void) => { window.addEventListener("cart", f); window.addEventListener("storage", f); return () => { window.removeEventListener("cart", f); window.removeEventListener("storage", f); }; };
export const useCart = (): string[] => JSON.parse(useSyncExternalStore(sub, () => localStorage.getItem(KEY) ?? EMPTY, () => EMPTY));

export function Pick({ id, label }: { id: string; label: string }) {
  const cart = useCart(), on = cart.includes(id);
  return <button type="button" aria-pressed={on} aria-label={`${on ? "Bỏ" : "Chọn"} ${label}`} className={`btn btn-sm ${on ? "border-cu bg-cu-soft text-cu-deep" : ""}`} onClick={() => writeCart(on ? cart.filter((x) => x !== id) : [...cart, id])}>{on ? "Đã chọn" : "Chọn vào đề"}</button>;
}
export function CartBar() {
  const n = useCart().length;
  return n === 0 ? null : (
    <div className="sticky bottom-3 z-10 mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-cu-deep px-5 py-3 text-white">
      <b className="tabular-nums">Đã chọn {n} câu</b>
      <span className="flex gap-2"><button className="btn btn-sm" onClick={() => writeCart([])}>Bỏ chọn hết</button><Link href="/admin/assignments/new" className="btn btn-sm">Tạo bài từ các câu này</Link></span>
    </div>
  );
}
