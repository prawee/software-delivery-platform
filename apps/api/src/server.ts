import { serve } from "@hono/node-server";
import { app } from "./app.ts";

const hostname = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 3000);
serve({ fetch: app.fetch, hostname, port }, (info) => {
  console.log(`API listening on ${info.address}:${info.port}`);
});
