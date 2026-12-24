import "server-only";

export const ADMIN_EMAIL = "lehien.11chd.dhsp@gmail.com";
export const APP_URL = (process.env.APP_URL || "http://localhost:3080").replace(/\/$/, "");
export const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "";
export const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || "";
export const googleReady = Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);
/** Demo chỉ bật khi yêu cầu rõ ràng. Database cũng tự kiểm tra lại cờ "environment". */
export const demoMode = process.env.DEMO_MODE === "true";
/** Tài khoản quản trị tạm để test. Xóa hai biến này là tài khoản và mọi phiên của nó hết hiệu lực. */
export const TEST_LOGIN_USER = process.env.TEST_LOGIN_USER || "";
export const TEST_LOGIN_PASSWORD = process.env.TEST_LOGIN_PASSWORD || "";
export const testLogin = Boolean(TEST_LOGIN_USER && TEST_LOGIN_PASSWORD);
export const secureCookies = APP_URL.startsWith("https://");
