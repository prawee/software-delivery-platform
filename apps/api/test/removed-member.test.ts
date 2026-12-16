import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { Hono } from "hono";
import { cluster } from "../../../packages/db/test/cluster.ts";
import { mountAuth } from "../src/app.ts";

// WFI-008 / tenant-isolation "Access revoked": a removed member keeps a valid
// session but must get 404 from every /api/v1 route of that workspace.
// Request shapes follow design.md §5 and §7; align them with the WFI-007 contract.
test("removed member keeps a session but gets 404 from workspace routes", async (t) => {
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
    true,
  );
  const cookies: Record<string, string> = {};
  const call = async (path: string, email: string, body?: object) => {
    const response = await app.request(`${base}${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        origin: web,
        "content-type": "application/json",
        cookie: cookies[email],
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    const json = response.headers
      .get("content-type")
      ?.includes("application/json");
    return { status: response.status, body: json ? JSON.parse(text) : text };
  };
  const signUp = async (name: string) => {
    const email = `${name}.${randomUUID().slice(0, 8)}@example.test`;
    const response = await app.request(`${base}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { origin: web, "content-type": "application/json" },
      body: JSON.stringify({ name, email, password: randomUUID() }),
    });
    assert.equal(response.status, 200);
    const cookie = response.headers.get("set-cookie");
    assert.ok(cookie);
    cookies[email] = cookie.split(";")[0];
    return email;
  };
  try {
    const a = await signUp("alice");
    const b = await signUp("bob");
    const created = await call("/api/auth/organization/create", a, {
      name: "Acme",
      slug: `acme-${randomUUID().slice(0, 8)}`,
    });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    const ws = created.body.id;
    const invited = await call("/api/auth/organization/invite-member", a, {
      email: b,
      role: "member",
      organizationId: ws,
    });
    assert.equal(invited.status, 200, JSON.stringify(invited.body));
    const accepted = await call("/api/auth/organization/accept-invitation", b, {
      invitationId: invited.body.id,
    });
    assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
    const bId = accepted.body.member.userId;

    const spec = await (await app.request("/openapi.json")).json();
    const route = "/api/v1/workspaces/{workspaceId}/work-items";
    assert.ok(spec.paths[route].get.responses[404]);
    assert.ok(spec.paths[`${route}/{workItemId}`].get.responses[404]);
    assert.ok(spec.paths[`${route}/{workItemId}/status`].post.responses[404]);
    // Control: the owner must reach the route, otherwise a 404 for B proves nothing.
    const listPath = `/api/v1/workspaces/${ws}/work-items`;
    const ownerList = await call(listPath, a);
    assert.equal(ownerList.status, 200, JSON.stringify(ownerList.body));

    const project = await call(`/api/v1/workspaces/${ws}/projects`, a, {
      name: "Mobile",
    });
    assert.equal(project.status, 201, JSON.stringify(project.body));
    const item = await call(listPath, a, {
      projectId: project.body.id,
      title: "Fix login",
      assigneeId: bId,
    });
    assert.equal(item.status, 201, JSON.stringify(item.body));
    const itemPath = `${listPath}/${item.body.id}`;
    assert.equal((await call(itemPath, b)).status, 200);

    const removed = await call("/api/auth/organization/remove-member", a, {
      organizationId: ws,
      memberIdOrEmail: accepted.body.member.id,
    });
    assert.equal(removed.status, 200, JSON.stringify(removed.body));

    const session = await call("/api/auth/get-session", b);
    assert.equal(session.status, 200);
    assert.ok(session.body?.user, "B session must still be valid");
    assert.equal((await call("/api/v1/me", b)).status, 200);

    const before = sql(
      `select status || ':' || version from platform.work_item where id = '${item.body.id}'`,
    );
    const historyBefore = sql(
      `select count(*) from platform.status_transition where work_item_id = '${item.body.id}'`,
    );
    assert.equal(before, "Ready:1");
    assert.equal(historyBefore, "0");
    for (const [label, res] of [
      ["list", await call(listPath, b)],
      ["read", await call(itemPath, b)],
      [
        "status",
        await call(`${itemPath}/status`, b, {
          operationId: randomUUID(),
          expectedVersion: 1,
          status: "In Progress",
        }),
      ],
    ] as const) {
      assert.equal(res.status, 404, `${label}: ${JSON.stringify(res.body)}`);
      assert.deepEqual(res.body, { error: "Not Found" });
    }
    assert.equal(
      sql(
        `select status || ':' || version from platform.work_item where id = '${item.body.id}'`,
      ),
      before,
    );
    assert.equal(
      sql(
        `select count(*) from platform.status_transition where work_item_id = '${item.body.id}'`,
      ),
      historyBefore,
    );
    assert.equal((await call(itemPath, a)).status, 200);
  } finally {
    await pool.end();
  }
});
