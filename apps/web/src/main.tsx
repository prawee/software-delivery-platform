import { authClient } from "@platform/auth-client";
import { checkHealth } from "@platform/health";
import { StrictMode, useEffect, useState, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { Workspaces } from "./workspace.tsx";
import "./style.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");

const apiUrl = import.meta.env.VITE_API_URL?.trim();

const auth = apiUrl ? authClient(apiUrl) : null;
function App() {
  const [user, setUser] = useState<{ id: string; email: string } | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const check = useCallback(async (action?: () => Promise<void>) => {
    if (!auth) return;
    setBusy(true);
    setError("");
    try {
      await action?.();
      const me = await auth.me();
      setUser(me ?? null);
    } catch {
      setError("ตรวจบัญชีไม่สำเร็จ ลองอีกครั้ง");
    } finally {
      setBusy(false);
    }
  }, []);
  const [status, setStatus] = useState("กำลังตรวจสอบ…");
  useEffect(() => {
    let active = true;
    void check();
    if (apiUrl)
      checkHealth(apiUrl).then((result) => {
        if (active) setStatus(result);
      });
    return () => {
      active = false;
    };
  }, [check]);
  return (
    <main>
      <header>Software Delivery Platform</header>
      <h1>เว็บพร้อมใช้งาน</h1>
      <p>สถานะการเชื่อมต่อ API</p>
      <section>
        <strong>API URL</strong>
        <code>{apiUrl || "ยังไม่ได้ตั้งค่า VITE_API_URL"}</code>
        {apiUrl && <output>GET /health · {status}</output>}
      </section>
      {auth && (
        <section>
          <output>
            {error ||
              (busy
                ? "กำลังตรวจสอบ…"
                : `GET /api/v1/me · ${user ? `200 · ${user.email}` : "401 · กรุณาเข้าสู่ระบบ"}`)}
          </output>
          {user ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => check(auth.logout)}
            >
              ออกจากระบบ
            </button>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                const register =
                  (event.nativeEvent as SubmitEvent).submitter?.id ===
                  "register";
                void check(() =>
                  auth.login(
                    String(data.get("email")).trim(),
                    String(data.get("password")),
                    register,
                  ),
                );
              }}
            >
              <input
                type="email"
                aria-label="อีเมล"
                name="email"
                placeholder="อีเมล"
                required
              />
              <input
                type="password"
                aria-label="รหัสผ่าน"
                name="password"
                placeholder="รหัสผ่าน (อย่างน้อย 8 ตัว)"
                minLength={8}
                required
              />
              <button type="submit" disabled={busy}>
                เข้าสู่ระบบ
              </button>
              <button type="submit" id="register" disabled={busy}>
                สมัครบัญชี
              </button>
            </form>
          )}
        </section>
      )}
      {auth && user && !busy && <Workspaces auth={auth} me={user} />}
    </main>
  );
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
