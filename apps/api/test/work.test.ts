import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { Hono } from "hono";
import { cluster } from "../../../packages/db/test/cluster.ts";
import { createSdk } from "../../../packages/sdk/index.ts";
import { mountAuth } from "../src/app.ts";

test("OpenAPI and SDK: scoped projects, changes, history and live membership", async (t) => {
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
  async function account(name: string) {
    const response = await app.request(`${base}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({
        name,
        email: `${name}@example.test`,
        password: randomUUID(),
      }),
    });
    assert.equal(response.status, 200);
    const { user } = await response.json();
    const cookie = response.headers.get("set-cookie")?.split(";")[0];
    assert.ok(cookie);
    const request = (url: string, init?: RequestInit) =>
      app.request(url, {
        ...init,
        headers: { ...init?.headers, cookie, origin },
      });
    const sdk = createSdk(base, request);
    const org = async (path: string, body: object) => {
      const r = await request(`${base}/api/auth/organization/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      assert.equal(r.status, 200);
      return r.json();
    };
    return { user, sdk, org };
  }
  try {
    const { paths } = await (await app.request("/openapi.json")).json();
    const root = "/api/v1/workspaces/{workspaceId}";
    const items = `${root}/work-items`;
    const single = `${items}/{workItemId}`;
    for (const [path, methods] of [
      [`${root}/projects`, ["get", "post"]],
      [items, ["get", "post"]],
      [single, ["get"]],
      [`${single}/status`, ["post"]],
      ["/api/v1/me/work-items", ["get"]],
    ] as const) {
      for (const method of methods) {
        const op = paths[path][method];
        assert.ok(op.responses[401]);
        assert.ok(
          op.responses[
            method === "post" && !path.endsWith("/status") ? 201 : 200
          ],
        );
        if (method === "post") assert.ok(op.requestBody.required);
      }
    }
    assert.equal(
      (await app.request("/api/v1/workspaces/x/work-items")).status,
      401,
    );
    const a = await account("alice"),
      b = await account("bob");
    const { id: w } = await a.org("create", { name: "A", slug: "team-a" });
    const project = await a.sdk.createProject(w, { name: "P" });
    assert.equal(project.status, 201);
    const input = {
      projectId: project.data.id,
      title: "T",
      assigneeId: b.user.id,
    };
    assert.equal((await a.sdk.createWorkItem(w, input)).status, 422);
    const invitation = await a.org("invite-member", {
      organizationId: w,
      role: "member",
      email: b.user.email,
    });
    const { member } = await b.org("accept-invitation", {
      invitationId: invitation.id,
    });
    assert.equal(
      (await b.sdk.createProject(w, { name: "denied" })).status,
      403,
    );
    assert.deepEqual((await b.sdk.listProjects(w)).data, [project.data]);
    const created = await a.sdk.createWorkItem(w, input);
    assert.equal(created.status, 201);
    const { id } = created.data;
    assert.equal(created.data.version, 1);
    assert.equal(created.data.status, "Ready");
    assert.deepEqual((await b.sdk.myWork()).data, [created.data]);
    assert.deepEqual((await b.sdk.listWorkItems(w)).data, [created.data]);
    const command = {
      operationId: "move",
      expectedVersion: 1,
      status: "In Progress",
    } as const;
    assert.equal(
      (await b.sdk.changeStatus(w, id, { ...command, status: "Ready" })).status,
      422,
    );
    const changed = await b.sdk.changeStatus(w, id, command);
    assert.equal(changed.status, 200);
    assert.equal(changed.data.version, 2);
    assert.deepEqual(await b.sdk.changeStatus(w, id, command), changed);
    assert.equal(
      (await b.sdk.changeStatus(w, id, { ...command, operationId: "stale" }))
        .status,
      409,
    );
    const before = await a.sdk.getWorkItem(w, id);
    assert.equal(before.status, 200);
    assert.equal(before.data.history.length, 1);
    assert.equal(before.data.history[0]?.actorId, b.user.id);
    const event = before.data.history[0];
    assert.ok(event);
    assert.equal(event.fromStatus, "Ready");
    assert.equal(event.toStatus, command.status);
    assert.equal(event.operationId, command.operationId);
    assert.equal(
      db.sql(`select actor_id, from_status, to_status, operation_id,
        (extract(epoch from occurred_at)*1000)::bigint
        from platform.status_transition where work_item_id='${id}'`),
      [
        b.user.id,
        "Ready",
        command.status,
        command.operationId,
        Date.parse(event.occurredAt),
      ].join("|"),
    );
    const c = await account("carol");
    const other = await c.org("create", { name: "Other", slug: "other" });
    assert.deepEqual(await c.sdk.listWorkItems(other.id), {
      status: 200,
      data: [],
    });
    const denied = { status: 404, data: { error: "Not Found" } };
    assert.deepEqual(await c.sdk.listWorkItems(w), denied);
    assert.deepEqual(
      await c.sdk.createWorkItem(other.id, {
        projectId: project.data.id,
        title: "Cross",
      }),
      denied,
    );
    for (const workspace of [w, other.id]) {
      assert.deepEqual(await c.sdk.getWorkItem(workspace, id), denied);
      assert.deepEqual(
        await c.sdk.changeStatus(workspace, id, {
          operationId: randomUUID(),
          expectedVersion: 2,
          status: "Done",
        }),
        denied,
      );
    }
    assert.deepEqual(await a.sdk.getWorkItem(w, id), before);
    assert.equal(
      db.sql(
        `select (select count(*) from platform.operation), (select count(*) from platform.outbox_event)`,
      ),
      "1|1",
    );
    await a.org("remove-member", {
      organizationId: w,
      memberIdOrEmail: member.id,
    });
    assert.equal((await b.sdk.getMe()).status, 200);
    assert.deepEqual((await b.sdk.myWork()).data, []);
    for (const result of await Promise.all([
      b.sdk.listProjects(w),
      b.sdk.createProject(w, { name: "P" }),
      b.sdk.createWorkItem(w, input),
      b.sdk.listWorkItems(w),
      b.sdk.getWorkItem(w, id),
      b.sdk.changeStatus(w, id, command),
      b.sdk.changeStatus(w, id, {
        operationId: "new",
        expectedVersion: 2,
        status: "Done",
      }),
    ]))
      assert.deepEqual(result, { status: 404, data: { error: "Not Found" } });
    assert.deepEqual(await a.sdk.getWorkItem(w, id), before);
  } finally {
    await pool.end();
  }
});
