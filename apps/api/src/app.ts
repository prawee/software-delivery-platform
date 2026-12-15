import { Hono } from "hono";
import { cors } from "hono/cors";
import { betterAuth } from "better-auth";
import { bearer } from "better-auth/plugins/bearer";
import { Pool } from "pg";

export const app = new Hono();

export function mountAuth(
  target: Hono,
  connectionString: string,
  secret: string,
  baseURL: string,
  webOrigin: string,
) {
  if (!connectionString.trim() || secret.length < 32)
    throw new Error(
      "ตรวจ DATABASE_URL และ BETTER_AUTH_SECRET (อย่างน้อย 32 ตัวอักษร)",
    );
  const database = new Pool({
    connectionString,
    options: "-c search_path=platform",
  });
  const auth = betterAuth({
    database,
    secret,
    baseURL,
    trustedOrigins: [webOrigin, "platform://app"],
    emailAndPassword: { enabled: true },
    plugins: [bearer({ requireSignature: true })],
  });
  target.use(
    "/api/*",
    cors({
      origin: webOrigin,
      credentials: true,
      allowMethods: ["GET", "POST"],
      allowHeaders: ["Content-Type", "Authorization"],
    }),
  );
  target.use("/api/*", async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });
  target.on(["POST", "GET"], "/api/auth/*", async (c) => {
    const response = await auth.handler(c.req.raw);
    if (c.req.header("Origin") === "platform://app")
      response.headers.delete("set-cookie");
    else response.headers.delete("set-auth-token");
    return response;
  });
  target.get("/api/v1/me", async (c) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) return c.json({ error: "Unauthorized" }, 401);
    const { id, email } = session.user;
    return c.json({ id, email });
  });
  return database;
}

app.use("/health", cors({ origin: "*", allowMethods: ["GET"] }));
app.get("/health", (c) => {
  c.header("Cache-Control", "no-store");
  return c.json({ status: "ok" });
});
