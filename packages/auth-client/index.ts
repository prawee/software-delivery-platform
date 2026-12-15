type Store = {
  read: () => Promise<string | null>;
  write: (value: string) => Promise<void>;
  clear: () => Promise<void>;
};
export function authClient(url: string, store?: Store) {
  const base = url.replace(/\/+$/, "");
  async function request(path: string, body?: object) {
    const token = await store?.read();
    const headers: Record<string, string> = {};
    if (store) headers.Origin = "platform://app";
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body) headers["Content-Type"] = "application/json";
    return fetch(`${base}/api/${path}`, {
      credentials: store ? "omit" : "include",
      headers,
      ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
    });
  }
  return {
    async me() {
      const response = await request("v1/me");
      if (response.status === 401) {
        await store?.clear();
        return null;
      }
      if (response.status !== 200) throw new Error("ตรวจ session ไม่สำเร็จ");
      const data = await response.json();
      if (typeof data?.id !== "string" || typeof data.email !== "string")
        throw new Error("ข้อมูลผู้ใช้ไม่ถูกต้อง");
      return { id: String(data.id), email: String(data.email) };
    },
    async login(email: string, password: string, register = false) {
      const response = await request(
        register ? "auth/sign-up/email" : "auth/sign-in/email",
        { email, password, ...(register ? { name: email.split("@")[0] } : {}) },
      );
      if (!response.ok) throw new Error("เข้าสู่ระบบไม่สำเร็จ");
      if (store) {
        const token = response.headers.get("set-auth-token");
        if (!token) throw new Error("ไม่พบ session");
        await store.write(token);
      }
    },
    async logout() {
      const response = await request("auth/sign-out", {});
      if (!response.ok) throw new Error("ออกจากระบบไม่สำเร็จ");
      await store?.clear();
    },
  };
}
