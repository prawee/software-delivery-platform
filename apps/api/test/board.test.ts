import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { Hono } from "hono";
import { cluster } from "../../../packages/db/test/cluster.ts";
import { createSdk } from "../../../packages/sdk/index.ts";
import { mountAuth } from "../src/app.ts";

test("team board API: board, WIP, comments, labels, activity and My Work", async (t) => {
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
    const org = async (path: string, body: object) => {
      const r = await request(`${base}/api/auth/organization/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      assert.equal(r.status, 200);
      return r.json();
    };
    // คำขอดิบ: SDK ตรวจ body ก่อนส่ง ค่าผิดที่ต้องไปถึง server ใช้ทางนี้
    const raw = async (path: string, body: unknown) =>
      (
        await request(`${base}${path}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        })
      ).status;
    return { user, sdk: createSdk(base, request), org, raw };
  }
  type Person = Awaited<ReturnType<typeof account>>;
  async function join(owner: Person, workspace: string, who: Person) {
    const invitation = await owner.org("invite-member", {
      organizationId: workspace,
      role: "member",
      email: who.user.email,
    });
    await who.org("accept-invitation", { invitationId: invitation.id });
  }
  const sql = (query: string) => db.sql(query);
  try {
    const { paths } = await (await app.request("/openapi.json")).json();
    const root = "/api/v1/workspaces/{workspaceId}";
    const single = `${root}/work-items/{workItemId}`;
    for (const [path, method, success] of [
      [`${root}/projects/{projectId}/board`, "get", 200],
      [`${root}/projects/{projectId}/wip-limits`, "post", 200],
      [`${root}/labels`, "get", 200],
      [`${root}/labels`, "post", 201],
      [`${single}/labels`, "post", 200],
      [`${single}/comments`, "post", 201],
    ] as const) {
      const op = paths[path][method];
      assert.ok(op.responses[401] && op.responses[success], path);
      if (method === "post") assert.ok(op.requestBody.required);
    }
    for (const path of [`${single}/status`, `${root}/work-items`]) {
      const schema =
        paths[path].post.responses[422].content["application/json"].schema;
      assert.ok(schema.anyOf, `${path} 422 documents WIP_LIMIT_REACHED`);
    }

    const a = await account("alice"),
      b = await account("bob"),
      c = await account("carol"),
      d = await account("dave");
    const { id: w } = await a.org("create", { name: "A", slug: "team-a" });
    await join(a, w, b);
    await join(a, w, d);
    const project = await a.sdk.createProject(w, { name: "P" });
    assert.equal(project.status, 201);
    const p = project.data.id;
    const mk = async (title: string, assigneeId: string | null = null) => {
      const r = await a.sdk.createWorkItem(w, {
        projectId: p,
        title,
        assigneeId,
      });
      assert.equal(r.status, 201);
      return r.data;
    };
    const wipPath = `/api/v1/workspaces/${w}/projects/${p}/wip-limits`;

    // 401 / 404 / 403 / 422 ของ endpoint ใหม่
    for (const path of [
      `/api/v1/workspaces/${w}/projects/${p}/board`,
      `/api/v1/workspaces/${w}/labels`,
    ])
      assert.equal((await app.request(path)).status, 401);
    assert.deepEqual(await c.sdk.getBoard(w, p), {
      status: 404,
      data: { error: "Not Found" },
    });
    assert.deepEqual(await c.sdk.listLabels(w), {
      status: 404,
      data: { error: "Not Found" },
    });
    assert.equal((await a.sdk.getBoard(w, randomUUID())).status, 404);
    assert.equal(
      (
        await b.sdk.setWipLimit(w, p, {
          status: "Ready",
          limit: 1,
          mode: "warn",
        })
      ).status,
      403,
    );
    for (const bad of [
      { status: "Backlog", limit: 1, mode: "warn" },
      { status: "Done", limit: 1, mode: "warn" },
      { status: "Ready", limit: 0, mode: "warn" },
      { status: "Ready", limit: 1 },
      { status: "Ready", limit: 1, mode: "strict" },
      { status: "Ready", limit: 2_147_483_648, mode: "warn" },
      { status: "Ready", limit: 1, mode: "warn", extra: true },
    ])
      assert.equal(await a.raw(wipPath, bad), 422, JSON.stringify(bad));
    assert.equal(
      (
        await a.sdk.setWipLimit(w, randomUUID(), {
          status: "Ready",
          limit: 1,
          mode: "warn",
        })
      ).status,
      404,
    );
    assert.equal(sql(`select count(*) from platform.wip_limit`), "0");

    // บอร์ดเริ่มต้น: หกคอลัมน์ตามลำดับ ไม่มีเพดาน
    const empty = await a.sdk.getBoard(w, p);
    assert.equal(empty.status, 200);
    assert.deepEqual(
      empty.data.columns.map((col) => col.status),
      ["Backlog", "Ready", "In Progress", "Code Review", "Testing", "Done"],
    );
    assert.ok(empty.data.columns.every((col) => col.wipLimit === null));

    // WIP block: สร้างงานเข้า Ready (มีผู้รับผิดชอบ) เกินเพดานได้ 422 ไม่มีงานใหม่
    assert.deepEqual(
      await a.sdk.setWipLimit(w, p, {
        status: "Ready",
        limit: 1,
        mode: "block",
      }),
      { status: 200, data: { status: "Ready", limit: 1, mode: "block" } },
    );
    const first = await mk("first", b.user.id);
    assert.equal(first.status, "Ready");
    assert.deepEqual(
      await a.sdk.createWorkItem(w, {
        projectId: p,
        title: "second",
        assigneeId: b.user.id,
      }),
      {
        status: 422,
        data: {
          error: "Unprocessable Entity",
          code: "WIP_LIMIT_REACHED",
          column: "Ready",
          limit: 1,
          count: 1,
        },
      },
    );
    assert.equal(
      sql(`select count(*) from platform.work_item where title='second'`),
      "0",
    );
    const backlog = await mk("backlog-item");
    assert.equal(backlog.status, "Backlog");

    // ย้ายเข้า Ready ที่เต็ม: 422 ทั้ง transaction (ไม่มีแถว operation) แล้วลองใหม่ได้เมื่อว่าง
    const move = {
      operationId: "to-ready",
      expectedVersion: 1,
      status: "Ready",
    } as const;
    const refused = await a.sdk.changeStatus(w, backlog.id, move);
    assert.deepEqual(refused, {
      status: 422,
      data: {
        error: "Unprocessable Entity",
        code: "WIP_LIMIT_REACHED",
        column: "Ready",
        limit: 1,
        count: 1,
      },
    });
    assert.equal(
      sql(
        `select count(*) from platform.operation where operation_id='to-ready'`,
      ),
      "0",
    );
    assert.equal(
      (
        await b.sdk.changeStatus(w, first.id, {
          operationId: "out",
          expectedVersion: 1,
          status: "In Progress",
        })
      ).status,
      200,
    );
    const moved = await a.sdk.changeStatus(w, backlog.id, move);
    assert.equal(moved.status, 200);
    assert.equal(moved.status === 200 && "wipWarning" in moved.data, false);
    // hash ของ status คงสูตร Sprint 1 และเก็บ response_status 200
    assert.equal(
      sql(
        `select request_hash||'|'||response_status from platform.operation where operation_id='to-ready'`,
      ),
      `${createHash("sha256")
        .update(JSON.stringify([backlog.id, "Ready", 1]))
        .digest("hex")}|200`,
    );

    // warn: สำเร็จพร้อม wipWarning ใน 200 และ replay ได้คำเตือนเดิม
    await a.sdk.setWipLimit(w, p, {
      status: "In Progress",
      limit: 1,
      mode: "warn",
    });
    const warnMove = {
      operationId: "to-progress",
      expectedVersion: 2,
      status: "In Progress",
    } as const;
    const warned = await a.sdk.changeStatus(w, backlog.id, warnMove);
    assert.equal(warned.status, 200);
    assert.deepEqual(warned.status === 200 && warned.data.wipWarning, {
      column: "In Progress",
      limit: 1,
      count: 2,
    });
    assert.deepEqual(await a.sdk.changeStatus(w, backlog.id, warnMove), warned);
    assert.match(
      sql(
        `select payload::text from platform.outbox_event where correlation_id='to-progress'`,
      ),
      /"wipWarning"/,
    );
    // operation ID เดิมต่างชนิดคำขอ: 409
    assert.equal(
      (
        await a.sdk.addComment(w, backlog.id, {
          operationId: "to-progress",
          body: "x",
        })
      ).status,
      409,
    );

    // createWorkItem warn: 201 พร้อม wipWarning (Ready ว่างแล้ว)
    await a.sdk.setWipLimit(w, p, { status: "Ready", limit: 1, mode: "warn" });
    const w1 = await a.sdk.createWorkItem(w, {
      projectId: p,
      title: "w1",
      assigneeId: b.user.id,
    });
    assert.equal(w1.status, 201);
    assert.equal(w1.status === 201 && "wipWarning" in w1.data, false);
    const w2 = await a.sdk.createWorkItem(w, {
      projectId: p,
      title: "w2",
      assigneeId: b.user.id,
    });
    assert.equal(w2.status, 201);
    assert.deepEqual(w2.status === 201 && w2.data.wipWarning, {
      column: "Ready",
      limit: 1,
      count: 2,
    });
    assert.ok(w1.status === 201);
    const item = w1.data.id;
    // ลบเพดาน (limit null) แล้วไม่มีแถว
    assert.deepEqual(
      await a.sdk.setWipLimit(w, p, { status: "Ready", limit: null }),
      { status: 200, data: { status: "Ready", limit: null } },
    );
    assert.equal(
      sql(`select count(*) from platform.wip_limit where status='Ready'`),
      "0",
    );

    // comment: ทุกบทบาท เก็บค่าที่ trim แล้ว ไม่แก้ version replay ได้ 201 เดิม
    const versionOf = () =>
      sql(`select version from platform.work_item where id='${item}'`);
    const note = { operationId: "c1", body: "  \u00a0hello 😀\u3000 " };
    const c1 = await b.sdk.addComment(w, item, note);
    assert.equal(c1.status, 201);
    assert.equal(c1.status === 201 && c1.data.body, "hello 😀");
    assert.deepEqual(await b.sdk.addComment(w, item, note), c1);
    assert.equal(versionOf(), "1");
    assert.equal(
      sql(`select count(*) from platform.comment where work_item_id='${item}'`),
      "1",
    );
    assert.equal(
      (await b.sdk.addComment(w, item, { ...note, body: "other" })).status,
      409,
    );
    assert.equal(
      (await d.sdk.addComment(w, item, { operationId: "c2", body: "d" }))
        .status,
      201,
    );
    const commentPath = `/api/v1/workspaces/${w}/work-items/${item}/comments`;
    for (const body of ["", "   ", "\u3000", "x".repeat(5001), "a\0b"])
      assert.equal(
        await b.raw(commentPath, { operationId: randomUUID(), body }),
        422,
      );
    assert.throws(
      () =>
        b.sdk.addComment(w, item, { operationId: randomUUID(), body: "a\0b" }),
      { name: "ZodError" },
    );
    assert.equal(
      (
        await b.sdk.addComment(w, item, {
          operationId: randomUUID(),
          body: "😀".repeat(5000),
        })
      ).status,
      201,
    );
    assert.deepEqual(
      await c.sdk.addComment(w, item, { operationId: "c9", body: "no" }),
      { status: 404, data: { error: "Not Found" } },
    );
    assert.equal(
      (
        await b.sdk.addComment(w, randomUUID(), {
          operationId: "c8",
          body: "no",
        })
      ).status,
      404,
    );

    // label: เฉพาะ owner/admin ชื่อซ้ำไม่สนตัวพิมพ์ 409 ค่าผิด 422
    assert.equal(
      (await b.sdk.createLabel(w, { name: "bug", color: "#ff0000" })).status,
      403,
    );
    const bug = await a.sdk.createLabel(w, { name: " bug ", color: "#FF0000" });
    assert.ok(bug.status === 201);
    assert.equal(bug.data.name, "bug");
    const ui = await a.sdk.createLabel(w, { name: "ui", color: "#00ff00" });
    assert.ok(ui.status === 201);
    assert.equal(
      (await a.sdk.createLabel(w, { name: "BUG", color: "#000000" })).status,
      409,
    );
    const labelPath = `/api/v1/workspaces/${w}/labels`;
    for (const bad of [
      { name: "x", color: "red" },
      { name: "x", color: "#12345" },
      { name: "  ", color: "#000000" },
      { name: "a\0b", color: "#000000" },
      { name: "n".repeat(51), color: "#000000" },
      { name: "x", color: "#000000", extra: 1 },
    ])
      assert.equal(await a.raw(labelPath, bad), 422, JSON.stringify(bad));
    const listed = await d.sdk.listLabels(w);
    assert.ok(listed.status === 200);
    assert.deepEqual(
      listed.data.map((row) => row.name),
      ["bug", "ui"],
    );
    const bugId = bug.data.id;
    const uiId = ui.data.id;
    const stranger = await c.org("create", { name: "C", slug: "team-c" });
    const foreign = await c.sdk.createLabel(stranger.id, {
      name: "bug",
      color: "#0000ff",
    });
    assert.ok(foreign.status === 201);
    const foreignId = foreign.data.id;

    const labelsPath = `/api/v1/workspaces/${w}/work-items/${item}/labels`;
    const setLabels = (
      who: Person,
      labelIds: string[],
      operationId = randomUUID(),
    ) => who.sdk.setItemLabels(w, item, { operationId, labelIds });
    const counts = () =>
      sql(
        `select (select count(*) from platform.label_change), (select count(*) from platform.work_item_label)`,
      );
    assert.equal((await setLabels(b, [bugId])).status, 403);
    const tag = await setLabels(a, [bugId], "l1");
    assert.deepEqual(tag, {
      status: 200,
      data: { labelIds: [bugId], added: [bugId], removed: [] },
    });
    assert.deepEqual(await setLabels(a, [bugId], "l1"), tag);
    assert.equal(versionOf(), "1");
    const afterTag = counts();
    // 422 ไม่เขียนอะไร: ซ้ำ เกิน 20 ไม่มีใน Workspace ข้าม Workspace ชุดไม่เปลี่ยน
    for (const labelIds of [
      [bugId, bugId],
      Array.from({ length: 21 }, () => randomUUID()),
    ]) {
      assert.equal(
        await a.raw(labelsPath, { operationId: randomUUID(), labelIds }),
        422,
      );
      assert.throws(() => setLabels(a, labelIds), { name: "ZodError" });
    }
    for (const labelIds of [[randomUUID()], [foreignId], [bugId]])
      assert.equal((await setLabels(a, labelIds)).status, 422);
    assert.equal(counts(), afterTag);
    assert.equal((await setLabels(a, [uiId], "l1")).status, 409);
    assert.equal(
      (
        await a.sdk.setItemLabels(w, randomUUID(), {
          operationId: "l9",
          labelIds: [bugId],
        })
      ).status,
      404,
    );
    assert.deepEqual(await setLabels(a, [uiId, bugId]), {
      status: 200,
      data: { labelIds: [bugId, uiId].sort(), added: [uiId], removed: [] },
    });
    const cleared = await setLabels(a, []);
    assert.ok(cleared.status === 200);
    assert.deepEqual(cleared.data.labelIds, []);
    assert.equal((await setLabels(a, [])).status, 422);
    assert.equal(sql(`select count(*) from platform.work_item_label`), "0");
    assert.equal((await setLabels(a, [bugId, uiId])).status, 200);
    assert.equal(versionOf(), "1");

    // บอร์ดและ activity
    const board = await a.sdk.getBoard(w, p);
    assert.ok(board.status === 200);
    const cols = Object.fromEntries(
      board.data.columns.map((col) => [col.status, col]),
    );
    assert.equal(cols.Ready?.count, 2);
    assert.equal(cols.Ready?.wipLimit, null);
    assert.equal(cols["In Progress"]?.count, 2);
    assert.deepEqual(cols["In Progress"]?.wipLimit, { limit: 1, mode: "warn" });
    const card = cols.Ready?.items.find((x) => x.id === item);
    assert.deepEqual(
      card?.labels.map((l) => l.name),
      ["bug", "ui"],
    );
    assert.equal(card?.commentCount, 3);
    assert.deepEqual(await d.sdk.getBoard(w, p), board);

    const detail = await a.sdk.getWorkItem(w, item);
    assert.ok(detail.status === 200);
    const activity = detail.data.activity ?? [];
    // comment ทั้งสามเกิดก่อน label ทั้งสี่ (เรียงตามเวลา)
    assert.deepEqual(
      activity.map((x) => x.kind),
      [..."ccc"].map(() => "comment").concat([..."llll"].map(() => "labels")),
    );
    const times = activity.map((x) => Date.parse(x.occurredAt));
    assert.deepEqual(
      times,
      [...times].sort((x, y) => x - y),
    );
    assert.equal(detail.data.history.length, 0);
    assert.deepEqual(
      detail.data.labels?.map((l) => l.name),
      ["bug", "ui"],
    );
    const trail = await a.sdk.getWorkItem(w, backlog.id);
    assert.ok(trail.status === 200);
    assert.equal(trail.data.history.length, 2);
    assert.deepEqual(
      trail.data.activity?.map((x) => x.kind),
      ["status", "status"],
    );

    // My Work: หลาย Workspace ไม่ข้าม Workspace และเฉพาะงานของตน
    await join(c, stranger.id, b);
    const other = await c.sdk.createProject(stranger.id, { name: "Q" });
    assert.ok(other.status === 201);
    const theirs = await c.sdk.createWorkItem(stranger.id, {
      projectId: other.data.id,
      title: "theirs",
      assigneeId: b.user.id,
    });
    assert.ok(theirs.status === 201);
    const notMine = await c.sdk.createWorkItem(stranger.id, {
      projectId: other.data.id,
      title: "not-mine",
      assigneeId: c.user.id,
    });
    assert.equal(notMine.status, 201);
    assert.equal(
      (
        await c.sdk.setItemLabels(stranger.id, theirs.data.id, {
          operationId: "x1",
          labelIds: [foreignId],
        })
      ).status,
      200,
    );
    const mine = await b.sdk.myWork();
    assert.ok(mine.status === 200);
    const byTitle = new Map(mine.data.map((row) => [row.title, row]));
    assert.deepEqual([...byTitle.keys()].sort(), [
      "first",
      "theirs",
      "w1",
      "w2",
    ]);
    assert.equal(mine.data.length, 4);
    assert.deepEqual(
      byTitle.get("w1")?.labels?.map((l) => l.id),
      [bugId, uiId],
    );
    assert.deepEqual(
      byTitle.get("theirs")?.labels?.map((l) => l.id),
      [foreignId],
    );
    assert.equal(byTitle.get("w2")?.labels, undefined);
    // ไม่ใช่เจ้าของงาน = ไม่มีงานเลย
    assert.deepEqual((await d.sdk.myWork()).data, []);
  } finally {
    await pool.end();
  }
});
