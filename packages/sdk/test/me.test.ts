import assert from "node:assert/strict";
import test from "node:test";
import { createSdk } from "../index.ts";

test("SDK returns only the documented identity and recognizes missing sessions", async () => {
  const user = { id: "1", email: "test@example.test" };
  const sdk = createSdk("https://api.example.test/", async (url, init) => {
    assert.equal(url, "https://api.example.test/api/v1/me");
    assert.equal(init?.method, "GET");
    return Response.json({ ...user, additional: true });
  });
  assert.deepEqual(await sdk.getMe(), { status: 200, data: user });
  const denied = createSdk("", async () =>
    Response.json({ error: "Unauthorized" }, { status: 401 }),
  );
  assert.deepEqual(await denied.getMe(), {
    status: 401,
    data: { error: "Unauthorized" },
  });
});
test("SDK rejects malformed identities, data in 401, non-JSON and unexpected status", async () => {
  for (const response of [
    Response.json({ id: "1" }),
    Response.json({ error: "Unauthorized", id: "1" }, { status: 401 }),
    new Response("{}"),
    Response.json({}, { status: 500 }),
  ]) {
    await assert.rejects(createSdk("", async () => response).getMe());
  }
});
