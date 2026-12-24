import { allClasses } from "@/components/filters";
import { Head } from "@/components/ui";
import { withUser } from "@/lib/db";
import { adminPage } from "@/lib/session";
import { Builder } from "./builder";

export const metadata = { title: "Tạo bài mới" };
export default async function New({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const u = await adminPage();
  const { type } = await searchParams;
  const d = await withUser(u.id, async (tx) => ({
    classes: (await allClasses(tx)).filter((c) => c.status === "active"),
    lessons: await tx.rows<any>("select l.no,l.title,count(q.id) n from lessons l join questions q on q.lesson_no=l.no group by l.no order by l.no"),
  }));
  return <><Head title={type === "worksheet" ? "Soạn phiếu học tập" : "Tạo bài mới"} /><Builder {...d} type={type === "worksheet" || type === "exam" ? type : "homework"} /></>;
}
