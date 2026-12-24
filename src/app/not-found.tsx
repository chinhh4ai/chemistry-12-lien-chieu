import Link from "next/link";
export default function NotFound() {
  return <main className="mx-auto max-w-md px-4 py-24 text-center"><h1>Không tìm thấy trang</h1><p className="mt-2 text-mute">Trang không tồn tại hoặc bạn không có quyền xem.</p><Link href="/" className="btn btn-main mt-6">Về trang chính</Link></main>;
}
