import { createSdk } from "@platform/sdk";
import { workspaceClient } from "./workspace.ts";
export { WorkspaceError } from "./workspace.ts";
type Store = {
  read: () => Promise<string | null>;
  write: (value: string) => Promise<void>;
  clear: () => Promise<void>;
};
export function authClient(url: string, store?: Store) {
  const base = url.replace(/\/+$/, "");
  const transport: typeof fetch = async (input, init) => {
    const token = await store?.read();
    const headers: Record<string, string> = {};
    if (store) headers.Origin = "platform://app";
    if (token) headers.Authorization = `Bearer ${token}`;
    if (init?.body) headers["Content-Type"] = "application/json";
    return fetch(input, {
      ...init,
      credentials: store ? "omit" : "include",
      headers,
    });
  };
  const sdk = createSdk(base, transport);
  const request = (path: string, body: object) =>
    transport(`${base}/api/${path}`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  return {
    sdk,
    workspace: workspaceClient(base, transport, store?.clear),
    async me() {
      const response = await sdk.getMe();
      if (response.status === 401) {
        await store?.clear();
        return null;
      }
      return response.data;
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
