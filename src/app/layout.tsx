import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "./globals.css";
import type { Metadata } from "next";
import { Toaster } from "@/components/action-form";
import { demoMode } from "@/lib/env";

export const metadata: Metadata = { title: { default: "Chemistry 12 Liên Chiểu", template: "%s | Chemistry 12 Liên Chiểu" }, description: "Nền tảng học tập Hóa học 12, THPT Liên Chiểu" };
export const dynamic = "force-dynamic";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>
        {demoMode && <p className="no-print bg-warn-soft px-4 py-1.5 text-center text-[13px] text-warn">Chế độ demo: dữ liệu minh họa, tách riêng khỏi dữ liệu thật.</p>}
        {children}
        <Toaster />
      </body>
    </html>
  );
}
