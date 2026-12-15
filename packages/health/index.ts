export async function checkHealth(apiUrl: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`${apiUrl.replace(/\/+$/, "")}/health`, {
      signal: controller.signal,
    });
    if (response.status !== 200)
      return `เชื่อมต่อไม่สำเร็จ · HTTP ${response.status}`;
    const body = await response.json();
    return body?.status === "ok"
      ? `HTTP ${response.status} · ok`
      : "ข้อมูลตอบกลับไม่ถูกต้อง";
  } catch {
    return "ตรวจสอบ API ไม่สำเร็จ";
  } finally {
    clearTimeout(timer);
  }
}
