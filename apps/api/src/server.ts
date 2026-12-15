import { serve } from "@hono/node-server";
import { app, mountAuth } from "./app.ts";

const hostname = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 3000);
if (process.env.DATABASE_URL || process.env.BETTER_AUTH_SECRET) {
  mountAuth(
    app,
    process.env.DATABASE_URL ?? "",
    process.env.BETTER_AUTH_SECRET ?? "",
    process.env.BETTER_AUTH_URL || `http://${hostname}:${port}`,
    process.env.WEB_ORIGIN || "http://127.0.0.1:5173",
    process.env.NODE_ENV === "development" &&
      ["127.0.0.1", "localhost", "::1"].includes(hostname),
  );
}
serve({ fetch: app.fetch, hostname, port }, (info) => {
  console.log(`API listening on ${info.address}:${info.port}`);
});
