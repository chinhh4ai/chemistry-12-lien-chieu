const TZ = "Asia/Ho_Chi_Minh";
const dt = new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });
const d = new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });

export const fmtDateTime = (v: Date | string | null | undefined) => (v ? dt.format(new Date(v)) : "Không đặt");
export const fmtDate = (v: Date | string | null | undefined) => (v ? d.format(new Date(v)) : "");
export const fmtScore = (n: number | null | undefined) => (n == null ? "–" : n.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));
export const fmtSize = (b: number) => (b > 1048576 ? `${(b / 1048576).toFixed(1).replace(".", ",")} MB` : `${Math.ceil(b / 1024)} KB`);

/** Giá trị cho <input type="datetime-local">, luôn theo giờ Việt Nam. */
export const toLocalInput = (v: Date | string | null) => (v ? new Date(new Date(v).getTime() + 7 * 3600e3).toISOString().slice(0, 16) : "");
export function fromLocalInput(v: FormDataEntryValue | null): Date | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const x = new Date(`${s.slice(0, 16)}:00+07:00`);
  return isNaN(+x) ? null : x;
}

export const CLASS_STATUS: Record<string, string> = { active: "Đang hoạt động", locked: "Đã khóa", archived: "Đã lưu trữ" };
export const MEMBER_STATUS: Record<string, string> = { incomplete: "Chưa hoàn thiện", pending: "Chờ duyệt", approved: "Đã duyệt", rejected: "Bị từ chối", suspended: "Tạm khóa" };
export const TYPE_LABEL: Record<string, string> = { homework: "Bài tập", worksheet: "Phiếu học tập", exam: "Đề kiểm tra" };
export const KIND_LABEL: Record<string, string> = { mcq: "Trắc nghiệm", true_false: "Đúng/sai", short: "Trả lời ngắn" };
export const MATERIAL_LABEL: Record<string, string> = { theory: "Lý thuyết", exercise: "Bộ câu hỏi", worksheet: "Phiếu học tập", plan: "Kế hoạch dạy học", other: "Khác" };
export const RECIPIENT_STATUS: Record<string, string> = { assigned: "Chưa nộp", submitted: "Chờ chấm", graded: "Đã chấm" };

/** Chuẩn hóa đáp án theo dạng câu; trả null nếu không hợp lệ. */
export function normalizeAnswer(kind: string, raw: string): string | null {
  const s = raw.trim();
  if (kind === "mcq") return /^[ABCD]$/i.test(s) ? s.toUpperCase() : null;
  if (kind === "true_false") {
    const t = s.toUpperCase().replace(/Đ/g, "D").replace(/[\s,;-]/g, "");
    return /^[DS]{4}$/.test(t) ? t : null;
  }
  return s.length >= 1 && s.length <= 60 ? s : null;
}
export const showAnswer = (kind: string, a: string) => (kind === "true_false" ? a.replace(/D/g, "Đ").split("").join(" ") : a);
