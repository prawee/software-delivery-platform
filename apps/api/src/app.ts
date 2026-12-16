import { Hono } from "hono";
import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { getMe } from "@platform/contracts";
import { cors } from "hono/cors";
import { betterAuth } from "better-auth";
import { bearer } from "better-auth/plugins/bearer";
import { organization } from "better-auth/plugins/organization";
import { Pool } from "pg";
import { mountWork } from "./work.ts";

export const app = new Hono();

export function mountAuth(
  target: Hono,
  connectionString: string,
  secret: string,
  baseURL: string,
  webOrigin: string,
  localDevelopment = false,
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
    plugins: [
      bearer({ requireSignature: true }),
      ...(localDevelopment ? [organization()] : []),
    ],
    // Local fixtures only: this does not prove ownership of an email address.
    databaseHooks: localDevelopment
      ? {
          user: {
            create: {
              before: async (user) => ({
                data: { ...user, emailVerified: true },
              }),
            },
          },
        }
      : undefined,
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
  const api = new OpenAPIHono();
  api.openAPIRegistry.registerComponent("securitySchemes", "session", {
    type: "apiKey",
    in: "cookie",
    name:
      new URL(baseURL).protocol === "https:"
        ? "__Secure-better-auth.session_token"
        : "better-auth.session_token",
  });
  api.openAPIRegistry.registerComponent("securitySchemes", "bearer", {
    type: "http",
    scheme: "bearer",
  });
  api.openapi(
    createRoute({ ...getMe, security: [{ session: [] }, { bearer: [] }] }),
    async (c) => {
      const session = await auth.api.getSession({ headers: c.req.raw.headers });
      if (!session) return c.json({ error: "Unauthorized" as const }, 401);
      const { id, email } = session.user;
      return c.json({ id, email }, 200);
    },
  );
  mountWork(
    api,
    database,
    async (headers) => (await auth.api.getSession({ headers }))?.user.id,
  );
  api.doc("/openapi.json", {
    openapi: "3.0.3",
    info: { title: "Software Delivery Platform", version: "1.0.0" },
  });
  target.route("/", api);
  return database;
}

app.use("/health", cors({ origin: "*", allowMethods: ["GET"] }));
app.get("/health", (c) => {
  c.header("Cache-Control", "no-store");
  return c.json({ status: "ok" });
});
