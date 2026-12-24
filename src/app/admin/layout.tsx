import { Shell } from "@/components/shell";
import { withUser } from "@/lib/db";
import { adminPage } from "@/lib/session";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await adminPage();
  const n = (await withUser(u.id, (tx) => tx.one("select (select count(*) from join_requests where status='pending') req,(select count(*) from submissions where graded_at is null) sub")))!;
  return (
    <Shell user={u} who="Quản trị viên hệ thống" assistant items={[
      { href: "/admin", label: "Tổng quan", icon: "home", group: "a" }, { href: "/admin/classes", label: "Quản lý lớp", icon: "classes", group: "a" }, { href: "/admin/approvals", label: "Duyệt học sinh", icon: "approve", group: "a", count: n.req },
      { href: "/admin/materials", label: "Kho học liệu", icon: "materials", group: "b" }, { href: "/admin/questions", label: "Ngân hàng đề", icon: "bank", group: "b" }, { href: "/admin/assignments", label: "Giao bài tập", icon: "assign", group: "b" },
      { href: "/admin/grading", label: "Chấm bài", icon: "grade", group: "b", count: n.sub }, { href: "/admin/worksheets", label: "Phiếu học tập", icon: "sheet", group: "b" }, { href: "/admin/analytics", label: "Phân tích năng lực", icon: "chart", group: "c" }, { href: "/admin/assistant", label: "Trợ lý hóa học", icon: "chat", group: "c" }, { href: "/admin/settings", label: "Cài đặt", icon: "settings", group: "c" },
    ]}>{children}</Shell>
  );
}
