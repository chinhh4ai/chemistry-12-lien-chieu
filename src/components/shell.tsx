import { Bell, LogOut } from "lucide-react";
import Link from "next/link";
import { withUser } from "@/lib/db";
import type { User } from "@/lib/session";
import { Assistant } from "./assistant";
import { Brand, MobileNav, Sidebar, type Item } from "./nav";

export async function Shell({ user, items, who, assistant, children }: { user: User; items: Item[]; who: string; assistant?: boolean; children: React.ReactNode }) {
  const unread = (await withUser(user.id, (tx) => tx.one<{ n: number }>("select count(*) n from notifications where not is_read")))!.n;
  const name = user.full_name || user.email;
  return (
    <div className="flex min-h-dvh print:block">
      <Sidebar items={items} />
      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-20 border-b border-line bg-white">
          <div className="flex h-16 items-center justify-between gap-3 px-4 lg:px-8">
            <div className="flex items-center gap-3 lg:hidden"><MobileNav items={items} /><span className="max-sm:hidden"><Brand /></span></div>
            <div className="ml-auto flex items-center gap-2">
              {assistant && <Assistant />}
              <Link href="/notifications" className="btn relative size-10 !p-0" aria-label={unread ? `Thông báo, ${unread} chưa đọc` : "Thông báo"}><Bell size={18} aria-hidden />{unread > 0 && <span className="absolute -top-1.5 -right-1.5 min-w-5 rounded-md bg-phph px-1 text-center text-xs leading-5 text-white tabular-nums">{unread}</span>}</Link>
              <span className="mx-2 flex items-center gap-2.5"><span className="flex size-9 items-center justify-center rounded-full bg-cu-soft font-semibold text-cu-deep" aria-hidden>{name.trim().split(" ").pop()![0]?.toUpperCase()}</span>
                <span className="text-sm leading-tight max-sm:sr-only"><b className="block">{name}</b><span className="text-mute">{who}</span></span></span>
              <form action="/api/auth/logout" method="post"><button className="btn size-10 !p-0" aria-label="Đăng xuất" title="Đăng xuất"><LogOut size={18} aria-hidden /></button></form>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-[1240px] px-4 py-7 lg:px-8 print:p-0">{children}</main>
      </div>
    </div>
  );
}
