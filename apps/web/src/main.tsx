import { checkHealth } from "@platform/health";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");

const apiUrl = import.meta.env.VITE_API_URL?.trim();

function App() {
  const [status, setStatus] = useState("กำลังตรวจสอบ…");
  useEffect(() => {
    let active = true;
    if (apiUrl)
      checkHealth(apiUrl).then((result) => {
        if (active) setStatus(result);
      });
    return () => {
      active = false;
    };
  }, []);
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
    </main>
  );
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
