import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { Hono } from "hono";
import { cluster } from "../../../packages/db/test/cluster.ts";
import { createSdk } from "../../../packages/sdk/index.ts";
import { mountAuth } from "../src/app.ts";

test("operation rows written by Sprint 1 replay with the same result", async (t) => {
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
  try {
    const response = await app.request(`${base}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({
        name: "alice",
        email: "alice@example.test",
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
    const created = await request(`${base}/api/auth/organization/create`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "A", slug: "a" }),
    });
    const { id: w } = await created.json();
    const project = await sdk.createProject(w, { name: "P" });
    assert.ok(project.status === 201);
    const made = await sdk.createWorkItem(w, {
      projectId: project.data.id,
      title: "T",
      assigneeId: user.id,
    });
    assert.ok(made.status === 201);
    const id = made.data.id;
    // แถวที่โค้ด Sprint 1 เขียน: hash สูตรเดิม, response_status 200, body = item ไม่มี wipWarning
    const stored = {
      ...made.data,
      status: "In Progress",
      version: 2,
    };
    const hash = createHash("sha256")
      .update(JSON.stringify([id, "In Progress", 1]))
      .digest("hex");
    db.sql(
      `update platform.work_item set status='In Progress', version=2 where id='${id}';
       insert into platform.operation(workspace_id,actor_id,operation_id,request_hash,response_status,response_body)
       values ('${w}','${user.id}','legacy','${hash}',200,'${JSON.stringify(stored)}')`,
    );
    const replay = await sdk.changeStatus(w, id, {
      operationId: "legacy",
      expectedVersion: 1,
      status: "In Progress",
    });
    assert.deepEqual(replay, { status: 200, data: stored });
    // ID เดิมต่างเนื้อหา หรือต่างชนิดคำขอ: 409 และไม่เขียนเพิ่ม
    assert.equal(
      (
        await sdk.changeStatus(w, id, {
          operationId: "legacy",
          expectedVersion: 1,
          status: "Done",
        })
      ).status,
      409,
    );
    assert.equal(
      (await sdk.addComment(w, id, { operationId: "legacy", body: "x" }))
        .status,
      409,
    );
    assert.equal(
      db.sql(
        `select (select count(*) from platform.outbox_event), (select count(*) from platform.comment), (select count(*) from platform.status_transition)`,
      ),
      "0|0|0",
    );
  } finally {
    await pool.end();
  }
});
