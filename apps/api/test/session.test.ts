import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { Hono } from "hono";
import { cluster } from "../../../packages/db/test/cluster.ts";
import { mountAuth } from "../src/app.ts";

test("cookie and signed bearer identify the same account until revoked", async (t) => {
  const { connectionString, migrate, sql } = cluster(t);
  migrate();
  const app = new Hono();
  const base = "http://127.0.0.1:3000",
    web = "http://127.0.0.1:5173";
  const pool = mountAuth(
    app,
    connectionString,
    randomBytes(32).toString("hex"),
    base,
    web,
  );
  const email = "test@example.test",
    password = randomUUID();
  const post = (path: string, origin: string, body: object, headers = {}) =>
    app.request(`${base}/api/auth/${path}`, {
      method: "POST",
      headers: { origin, "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  const me = (headers = {}) => app.request(`${base}/api/v1/me`, { headers });
  try {
    const doc = await app.request("/openapi.json");
    assert.equal(doc.status, 200);
    const spec = await doc.json();
    const meRoute = spec.paths["/api/v1/me"].get;
    assert.deepEqual(meRoute.security, [{ session: [] }, { bearer: [] }]);
    assert.equal(spec.components.securitySchemes.session.in, "cookie");
    assert.equal(spec.components.securitySchemes.bearer.scheme, "bearer");
    const schema = (status: number) =>
      meRoute.responses[status].content["application/json"].schema;
    assert.deepEqual(schema(200).required, ["id", "email"]);
    assert.equal(schema(401).additionalProperties, false);
    assert.deepEqual(schema(401).properties.error.enum, ["Unauthorized"]);
    const denied = await me();
    assert.equal(denied.status, 401);
    assert.deepEqual(await denied.json(), { error: "Unauthorized" });
    const signup = await post("sign-up/email", web, {
      name: "Test",
      email,
      password,
    });
    assert.equal(signup.status, 200);
    assert.equal(sql('select "emailVerified" from platform."user"'), "f");
    assert.equal(signup.headers.has("set-auth-token"), false);
    const cookie = signup.headers.get("set-cookie");
    assert.match(cookie ?? "", /httponly/i);
    assert.ok(
      cookie?.startsWith(`${spec.components.securitySchemes.session.name}=`),
    );
    const id = sql('select id from platform."user"');
    assert.ok(id);
    for (const origin of [web, "platform://app"]) {
      const login = await post("sign-in/email", origin, { email, password });
      assert.equal(login.status, 200);
      const headers: Record<string, string> =
        origin === web
          ? { cookie: login.headers.get("set-cookie").split(";")[0] }
          : { authorization: `Bearer ${login.headers.get("set-auth-token")}` };
      const result = await me(headers);
      assert.equal(result.status, 200);
      assert.deepEqual(await result.json(), { id, email });
      assert.equal((await post("sign-out", origin, {}, headers)).status, 200);
      assert.equal((await me(headers)).status, 401);
    }
  } finally {
    await pool.end();
  }
});
