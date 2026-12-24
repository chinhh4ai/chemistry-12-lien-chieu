import { redirect } from "next/navigation";
import { PeriodicTable } from "@/components/periodic-table";
import { ADMIN_EMAIL, demoMode, googleReady, testLogin } from "@/lib/env";
import { getUser, homeOf } from "@/lib/session";

const ERR: Record<string, string> = {
  google_not_configured: "Máy chủ chưa cấu hình Google OAuth. Xem hướng dẫn trong README.",
  login_cancelled: "Phiên đăng nhập đã hủy hoặc hết hạn. Vui lòng thử lại.",
  test_failed: "Tên đăng nhập hoặc mật khẩu chưa đúng.",
  test_locked: "Sai quá nhiều lần. Thử lại sau 15 phút.",
  login_failed: "Google chưa xác thực được tài khoản. Vui lòng thử lại.",
};
const DEMO = [["teacher", "Cô Hiền (quản trị)"], ["approved", "Học sinh đã duyệt"], ["pending", "Học sinh chờ duyệt"], ["rejected", "Học sinh bị từ chối"], ["new", "Học sinh mới"]];
const PREDICTED = [["Eka-aluminium", "Gallium (Ga)", "1875"], ["Eka-boron", "Scandium (Sc)", "1879"], ["Eka-silicon", "Germanium (Ge)", "1886"]];

export default async function Landing({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const u = await getUser();
  if (u) redirect(homeOf(u));
  const { error } = await searchParams;
  return (
    <main>
      <section className="relative overflow-hidden bg-night text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/mendeleev-1897.jpg" alt="Dmitri Mendeleev trong phòng làm việc, năm 1897" width={997} height={1400}
          className="absolute inset-y-0 left-[24%] h-full w-[48%] object-cover object-[50%_28%] opacity-90 max-lg:left-0 max-lg:h-[25rem] max-lg:w-full max-sm:object-[50%_22%]" />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,var(--color-night)_26%,transparent_50%,var(--color-night)_71%)] max-lg:bg-[linear-gradient(0deg,var(--color-night)_calc(100%-25rem),transparent_calc(100%-13rem))]" />
        <div className="relative mx-auto grid max-w-[1280px] grid-cols-[minmax(0,1fr)] items-center gap-10 px-5 py-12 lg:min-h-[35rem] lg:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="max-lg:pt-56">
            <h1 className="text-[clamp(2.6rem,5.4vw,4.4rem)] leading-[1.02] font-bold tracking-[-0.03em]">Chemistry 12<br />Liên Chiểu</h1>
            <p className="mt-5 max-w-[22rem] text-lg text-balance text-[#c9d8e8]">Học tập chủ động – Chinh phục Hóa học</p>
            <p className="mt-10 text-sm leading-snug text-[#c9d8e8] lg:mt-32"><b className="block text-white">Dmitri Mendeleev (1834–1907)</b>Người công bố bảng tuần hoàn năm 1869</p>
          </div>
          <div className="rounded-2xl bg-white p-6 text-ink" id="dang-nhap">
            <h2 className="text-xl">Đăng nhập lớp học</h2>
            <p className="mt-1 text-sm text-mute">Dùng tài khoản Google. Hệ thống tự nhận biết giáo viên và học sinh.</p>
            {error && <p role="alert" className="mt-4 rounded-lg bg-phph-soft px-3 py-2 text-sm text-phph">{ERR[error] ?? ERR.login_failed}</p>}
            {googleReady && !demoMode ? <a href="/api/auth/google" className="btn btn-main mt-5 min-h-12 w-full text-base">Đăng nhập bằng Google</a> : <>
              <button disabled className="btn mt-5 min-h-12 w-full text-base">Đăng nhập bằng Google</button>
              <p className="hint mt-2">{demoMode ? "Đăng nhập Google tắt trong chế độ demo." : ERR.google_not_configured}</p></>}
            {testLogin && (
              <form action="/api/auth/test" method="post" className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4">
                <h3 className="col-span-2 text-[15px]">Tài khoản thử nghiệm</h3>
                <label><span className="label">Tên đăng nhập</span><input className="field" name="username" required autoComplete="username" /></label>
                <label><span className="label">Mật khẩu</span><input className="field" type="password" name="password" required autoComplete="current-password" /></label>
                <button className="btn btn-main col-span-2">Đăng nhập thử</button>
              </form>
            )}
            {demoMode && (
              <details className="mt-4 border-t border-line pt-4"><summary className="text-sm font-semibold text-cu">Xem thử với tài khoản mẫu</summary>
                <form action="/api/auth/demo" method="post" className="mt-3 flex flex-wrap gap-2">{DEMO.map(([k, l]) => <button key={k} name="account" value={k} className="btn btn-sm">{l}</button>)}</form></details>
            )}
            <p className="hint mt-4 border-t border-line pt-4">Quản trị viên duy nhất:<br /><b className="font-semibold text-ink">{ADMIN_EMAIL}</b><br />Email Google khác là học sinh, vào học sau khi cô Hiền duyệt.</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1280px] px-5 py-12">
        <h2 className="text-3xl font-bold tracking-tight">Bảng tuần hoàn các nguyên tố hóa học</h2>
        <p className="mt-2 mb-6 max-w-[65ch] text-mute">Rê chuột hoặc chạm vào một nguyên tố để xem thông tin. Chọn một chương để thấy các nguyên tố em sẽ gặp trong Hóa học 12.</p>
        <PeriodicTable />
      </section>

      <section className="border-t border-line bg-white">
        <div className="mx-auto grid max-w-[1280px] grid-cols-[minmax(0,1fr)] items-center gap-10 px-5 py-14 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-16">
          <figure>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/bang-tuan-hoan-1869.jpg" alt="Bản in bảng tuần hoàn đầu tiên của Mendeleev, năm 1869" width={732} height={900} loading="lazy" className="w-full rounded-lg border border-line" />
            <figcaption className="hint mt-2">Bản in năm 1869. Các dòng bắt đầu bằng “? =” là nguyên tố ông tin là còn thiếu.</figcaption>
          </figure>
          <div>
            <h2 className="text-3xl font-bold tracking-tight">Những ô trống biết trước tương lai</h2>
            <p className="mt-4 max-w-[62ch] text-lg">Năm 1869, khi mới biết 63 nguyên tố, Mendeleev xếp chúng theo khối lượng nguyên tử và nhận ra tính chất lặp lại theo chu kì. Chỗ nào chưa có nguyên tố phù hợp, ông để trống và dự đoán tính chất của nguyên tố còn thiếu.</p>
            <div className="table-wrap mt-6 max-w-xl"><table><thead><tr><th>Mendeleev dự đoán</th><th>Nguyên tố tìm thấy</th><th className="num">Năm</th></tr></thead>
              <tbody>{PREDICTED.map((r) => <tr key={r[0]}><td>{r[0]}</td><td className="font-semibold">{r[1]}</td><td className="num">{r[2]}</td></tr>)}</tbody></table></div>
            <p className="mt-5 max-w-[62ch] text-mute">Nguyên tố số 101, mendelevium (Md), được đặt theo tên ông.</p>
          </div>
        </div>
      </section>
      <footer className="bg-night px-5 py-6 text-sm text-[#c9d8e8]"><div className="mx-auto flex max-w-[1280px] flex-wrap justify-between gap-2"><span>Chemistry 12 Liên Chiểu, Trường THPT Liên Chiểu</span><span>Ảnh tư liệu: Wikimedia Commons, phạm vi công cộng</span></div></footer>
    </main>
  );
}
