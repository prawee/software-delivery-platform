import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");

const apiUrl = import.meta.env.VITE_API_URL?.trim();

function App() {
  return (
    <main>
      <header>Software Delivery Platform</header>
      <h1>เว็บพร้อมใช้งาน</h1>
      <p>ตรวจสอบปลายทาง API ก่อนทดสอบการเชื่อมต่อ</p>
      <section>
        <strong>API URL</strong>
        <code>{apiUrl || "ยังไม่ได้ตั้งค่า VITE_API_URL"}</code>
      </section>
    </main>
  );
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
