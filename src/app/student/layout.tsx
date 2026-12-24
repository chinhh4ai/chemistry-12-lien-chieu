import { Shell } from "@/components/shell";
import { withUser } from "@/lib/db";
import { studentPage } from "@/lib/session";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await studentPage();
  const ok = await withUser(u.id, (tx) => tx.one("select 1 from class_members where status='approved' and app.has_class(class_id) limit 1"));
  const items = ok ? [{ href: "/student", label: "Bài được giao", icon: "assign" }, { href: "/student/practice", label: "Luyện tập", icon: "practice" }, { href: "/student/materials", label: "Tài liệu", icon: "book" }, { href: "/student/results", label: "Kết quả", icon: "result" }, { href: "/student/join", label: "Hồ sơ và lớp", icon: "profile" }]
    : [{ href: "/student/join", label: "Hồ sơ và lớp", icon: "profile" }];
  return <Shell user={u} items={items} who="Học sinh" assistant={!!ok}>{children}</Shell>;
}
