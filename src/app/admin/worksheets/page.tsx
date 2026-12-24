import Link from "next/link";
import { Head } from "@/components/ui";
import { AssignmentList } from "../assignments/list";

export const metadata = { title: "Phiếu học tập" };
export default async function Page({ searchParams }: { searchParams: Promise<{ year?: string; class?: string }> }) {
  return <><Head title="Phiếu học tập" sub="Soạn phiếu, giao cho lớp hoặc in ra giấy. Mở một phiếu để in."><Link className="btn btn-main" href="/admin/assignments/new?type=worksheet">Soạn phiếu mới</Link></Head><AssignmentList sp={await searchParams} type="worksheet" /></>;
}
