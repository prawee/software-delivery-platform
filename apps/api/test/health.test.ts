import assert from "node:assert/strict";
import test from "node:test";
import { app } from "../src/app.ts";

test("health is readable cross-origin and never cached", async () => {
  const headers = { Origin: "http://localhost:5173" };
  const response = await app.request("/health", { headers });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("access-control-allow-origin"), "*");
  const other = await app.request("/other", { headers });
  assert.equal(other.status, 404);
  assert.equal(other.headers.has("access-control-allow-origin"), false);
});
