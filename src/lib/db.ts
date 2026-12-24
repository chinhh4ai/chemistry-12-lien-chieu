import "server-only";
import pg from "pg";

pg.types.setTypeParser(1700, Number); // numeric
pg.types.setTypeParser(20, Number); // bigint (count)

const g = globalThis as unknown as { __pool?: pg.Pool };
function pool() {
  if (!process.env.DATABASE_URL) throw new Error("Thiếu DATABASE_URL");
  return (g.__pool ??= new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.DATABASE_POOL_MAX || 10),
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: process.env.DATABASE_SSL_INSECURE !== "true" } : undefined,
  }));
}

export type Row = Record<string, any>;
export type Tx = {
  rows: <T = Row>(sql: string, params?: unknown[]) => Promise<T[]>;
  one: <T = Row>(sql: string, params?: unknown[]) => Promise<T | undefined>;
  run: (sql: string, params?: unknown[]) => Promise<number>;
};

/** Mọi truy vấn chạy trong transaction gắn với một người dùng, RLS lọc theo app.user_id. */
export async function withUser<T>(userId: string | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  let broken: Error | undefined;
  try {
    await c.query("begin");
    await c.query("select set_config('app.user_id', $1, true)", [userId ?? ""]);
    const out = await fn({
      rows: async (s, p) => (await c.query(s, p)).rows as any,
      one: async (s, p) => (await c.query(s, p)).rows[0] as any,
      run: async (s, p) => (await c.query(s, p)).rowCount ?? 0,
    });
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query("rollback").catch((x) => { broken = x; });
    throw e;
  } finally {
    c.release(broken);
  }
}

/** Lỗi nghiệp vụ (raise exception trong SQL, UserError) được hiện nguyên văn; lỗi khác thì che đi. */
export class UserError extends Error {}
export function errorMessage(e: unknown): string {
  const x = e as { code?: string; message?: string; constraint?: string };
  if (e instanceof UserError || x?.code === "P0001") return x.message!;
  if (x?.code === "42501") return "Bạn không có quyền thực hiện thao tác này.";
  if (x?.code === "23505") return "Dữ liệu bị trùng với bản ghi đã có.";
  if (x?.code === "23503" || x?.code === "23001") return "Không thể xóa vì đang có dữ liệu liên quan (bài nộp, lớp hoặc đề đã giao).";
  if (x?.code === "23514" || x?.code === "22P02") return "Dữ liệu nhập chưa hợp lệ.";
  console.error(e);
  return "Có lỗi hệ thống. Vui lòng thử lại.";
}
