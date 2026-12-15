import { Hono } from "hono";
import { cors } from "hono/cors";

export const app = new Hono();

app.use("/health", cors({ origin: "*", allowMethods: ["GET"] }));
app.get("/health", (c) => {
  c.header("Cache-Control", "no-store");
  return c.json({ status: "ok" });
});
