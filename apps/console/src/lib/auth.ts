import { API_URL } from "./api";

export type AuthResult = { ok: true } | { ok: false; status: number };

async function post(path: string, body: unknown): Promise<AuthResult> {
  const res = await fetch(`${API_URL}/v1/auth${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.ok ? { ok: true } : { ok: false, status: res.status };
}

export const sendOtp = (email: string) =>
  post("/email-otp/send-verification-otp", { email, type: "sign-in" });
export const verifyOtp = (email: string, otp: string) => post("/sign-in/email-otp", { email, otp });
export const signOut = () => post("/sign-out", {});
