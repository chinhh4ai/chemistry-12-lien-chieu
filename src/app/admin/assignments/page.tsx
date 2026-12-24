import Link from "next/link";
import { Head } from "@/components/ui";
import { AssignmentList } from "./list";

export const metadata = { title: "Giao bài tập" };
export default async function Page({ searchParams }: { searchParams: Promise<{ year?: string; class?: string }> }) {
  return <><Head title="Giao bài tập" sub="Một bài giao cho nhiều lớp, mỗi lớp có hạn nộp riêng."><Link className="btn btn-main" href="/admin/assignments/new">Tạo bài mới</Link></Head><AssignmentList sp={await searchParams} /></>;
}
