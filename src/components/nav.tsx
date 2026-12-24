"use client";
import { BarChart3, BookOpen, ClipboardCheck, ClipboardList, FileText, FlaskConical, GraduationCap, Home, Library, Menu, MessageCircleQuestion, Settings, Target, Trophy, UserCheck, UserRound, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const ICON: Record<string, LucideIcon> = { home: Home, classes: GraduationCap, approve: UserCheck, materials: Library, bank: FlaskConical, assign: ClipboardList, grade: ClipboardCheck, sheet: FileText, chart: BarChart3, settings: Settings, book: BookOpen, result: Trophy, profile: UserRound, practice: Target, chat: MessageCircleQuestion };
export type Item = { href: string; label: string; icon: string; count?: number; group?: string };

export function Brand({ light }: { light?: boolean }) {
  return (
    <Link href="/" className={`flex items-center gap-3 font-bold ${light ? "text-white" : "text-cu-deep"}`}>
      <span className={`relative flex size-10 shrink-0 items-end justify-center rounded-lg pb-1 text-lg leading-none ${light ? "bg-white text-cu-deep" : "bg-cu-deep text-white"}`} aria-hidden><span className="absolute top-1 left-1 text-[9px] leading-none">12</span>Ch</span>
      <span className="leading-tight">Chemistry 12<span className={`block text-[13px] font-normal ${light ? "text-[#b9cde2]" : "text-mute"}`}>Liên Chiểu</span></span>
    </Link>
  );
}

function List({ items, label }: { items: Item[]; label: string }) {
  const path = usePathname();
  const current = [...items].sort((a, b) => b.href.length - a.href.length).find((i) => path === i.href || path.startsWith(i.href + "/"));
  return (
    <nav aria-label={label}><ul className="space-y-0.5">
      {items.map((i, k) => {
        const Icon = ICON[i.icon], on = i === current;
        return (
          <li key={i.href} className={k > 0 && i.group !== items[k - 1].group ? "mt-3 border-t border-white/12 pt-3" : ""}>
            <Link href={i.href} aria-current={on ? "page" : undefined} className={`flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-[15px] ${on ? "bg-white font-semibold text-cu-deep" : "text-[#d5e2ef] hover:bg-white/10 hover:text-white"}`}>
              <Icon size={18} strokeWidth={on ? 2.2 : 1.8} aria-hidden className="shrink-0" /><span className="flex-1">{i.label}</span>
              {!!i.count && <span className="rounded-md bg-phph px-1.5 text-[13px] font-semibold text-white tabular-nums">{i.count}</span>}
            </Link>
          </li>
        );
      })}
    </ul></nav>
  );
}

export const Sidebar = ({ items }: { items: Item[] }) => (
  <aside className="no-print sticky top-0 hidden h-dvh w-62 shrink-0 flex-col gap-7 overflow-y-auto bg-night px-3 py-5 lg:flex"><div className="px-2"><Brand light /></div><List items={items} label="Danh mục" /></aside>
);
export function MobileNav({ items }: { items: Item[] }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);
  return (
    <div className="lg:hidden">
      <button type="button" className="btn size-10 !p-0" aria-label="Mở danh mục" aria-expanded={open} onClick={() => setOpen(true)}><Menu size={20} aria-hidden /></button>
      {open && <div className="fixed inset-0 z-40 bg-night/60" onClick={() => setOpen(false)}>
        <div role="dialog" aria-modal="true" aria-label="Danh mục" className="flex h-full w-72 flex-col gap-6 overflow-y-auto bg-night px-3 py-4" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between px-2"><Brand light /><button type="button" autoFocus aria-label="Đóng danh mục" className="flex size-10 items-center justify-center rounded-lg text-white hover:bg-white/10" onClick={() => setOpen(false)}><X size={20} aria-hidden /></button></div>
          <List items={items} label="Danh mục" />
        </div></div>}
    </div>
  );
}
