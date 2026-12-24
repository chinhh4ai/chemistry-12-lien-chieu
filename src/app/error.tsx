"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="mx-auto max-w-md px-4 py-24 text-center"><h1>Trang chưa tải được</h1><p className="mt-2 text-mute">Máy chủ đang gặp sự cố. Vui lòng thử lại sau ít phút.</p><button onClick={reset} className="btn btn-main mt-6">Thử lại</button></main>;
}
