import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { Hono } from "hono";
import { authClient } from "../../../packages/auth-client/index.ts";
import { cluster } from "../../../packages/db/test/cluster.ts";
import { mountAuth } from "../src/app.ts";

test("workspace client: cookie and signed bearer exchange invitations", async (t) => {
  const db = cluster(t);
  db.migrate();
  const app = new Hono();
  const base = "http://127.0.0.1:3000";
  const origin = "http://127.0.0.1:5173";
  const pool = mountAuth(
    app,
    db.connectionString,
    randomBytes(32).toString("hex"),
    base,
    origin,
    true,
  );
  let cookie = "";
  let token: string | null = null;
  // Emulate browser cookie handling at the fetch boundary; Hono signs real sessions.
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    const browser = init.credentials === "include";
    assert.equal(headers.has("cookie"), false);
    if (browser) {
      assert.equal(headers.has("authorization"), false);
      headers.set("origin", origin);
      if (cookie) headers.set("cookie", cookie);
    } else {
      assert.equal(init.credentials, "omit");
      assert.equal(headers.get("origin"), "platform://app");
      if (token) assert.ok(headers.get("authorization") === `Bearer ${token}`);
    }
    const response = await app.request(url, { ...init, headers });
    if (browser) {
      assert.equal(response.headers.has("set-auth-token"), false);
      const session = response.headers
        .getSetCookie()
        .find((s) => s.startsWith("better-auth.session_token="));
      if (session) {
        assert.ok(/HttpOnly/i.test(session));
        cookie = session.split(";")[0] ?? "";
      }
      response.headers.delete("set-cookie");
    } else assert.equal(response.headers.has("set-cookie"), false);
    return response;
  });
  const web = authClient(base);
  const read = async (): Promise<string | null> => token;
  const mobile = authClient(base, {
    read,
    write: async (value) => {
      token = value;
    },
    clear: async () => {
      token = null;
    },
  });
  try {
    await web.login("web@example.test", randomUUID(), true);
    await mobile.login("mobile@example.test", randomUUID(), true);
    assert.ok(token && cookie);
    for (const [owner, guest] of [
      [web, mobile],
      [mobile, web],
    ] as const) {
      const a = owner.workspace;
      const b = guest.workspace;
      const user = await guest.me();
      assert.ok(user);
      const { id } = await a.create("Team", randomUUID());
      assert.equal((await a.getActiveMember()).role, "owner");
      const invite = await a.inviteMember(id, user.email);
      await assert.rejects(a.acceptInvitation(invite.id), {
        status: 403,
        code: "YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION",
      });
      assert.deepEqual(
        (await b.listInvitations()).map((i) => i.id),
        [invite.id],
      );
      const { member } = await b.acceptInvitation(invite.id);
      assert.equal(member.userId, user.id);
      assert.ok((await b.list()).some((item) => item.id === id));
      assert.equal((await b.get(id)).members.length, 2);
      assert.equal((await a.listMembers(id)).total, 2);
      await a.removeMember(id, member.id);
      assert.equal(
        (await b.list()).some((item) => item.id === id),
        false,
      );
      const next = await a.inviteMember(id, user.email);
      assert.equal(
        (await b.rejectInvitation(next.id)).invitation.status,
        "rejected",
      );
      assert.equal((await a.listMembers(id)).total, 1);
    }
    const signed = await read();
    assert.ok(signed);
    token = signed.split(".")[0] ?? "";
    assert.ok(token !== signed);
    await assert.rejects(mobile.workspace.list(), { status: 401 });
    assert.equal(token, null);
  } finally {
    await pool.end();
  }
});
