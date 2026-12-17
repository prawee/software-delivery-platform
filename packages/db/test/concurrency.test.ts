import assert from "node:assert/strict";
import test from "node:test";
import { boardService } from "@platform/application";
import { WipLimitError, WorkError } from "@platform/domain";
import { Pool } from "pg";
import { repository } from "../repository.ts";
import { cluster } from "./cluster.ts";

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const seed = `insert into platform."user"(id,name,email) values
  ('a','A','a@example.test'),('b','B','b@example.test'),('c','C','c@example.test'),('d','D','d@example.test');
insert into platform.organization(id,name,slug,"createdAt") values ('x','X','x',now());
insert into platform.member(id,"organizationId","userId",role,"createdAt") values
  ('ma','x','a','owner',now()),('mb','x','b','member',now()),('md','x','d','admin',now());
insert into platform.label(id,workspace_id,name,color,created_by) values
  ('bug','x','bug','#ff0000','a'),('ui','x','ui','#00ff00','a')`;

function setup(t: test.TestContext) {
  const db = cluster(t);
  db.migrate();
  db.sql(seed);
  const pool = new Pool({ connectionString: db.connectionString, max: 20 });
  t.after(() => pool.end());
  const service = boardService(repository(pool));
  const scope = (actorId: string) => ({ actorId, workspaceId: "x" });
  let n = 0;
  const q = (value: string) => `'${value.replaceAll("'", "''")}'`;
  /** Project พร้อมงานที่ระบุ (assignee = b) และ WIP ของ In Progress ถ้าระบุ */
  function project(
    items: Record<string, string[]>,
    limit?: { status: string; limit: number; mode: string },
  ) {
    const id = `p${++n}`;
    const rows: string[] = [];
    for (const [status, ids] of Object.entries(items))
      for (const item of ids)
        rows.push(
          `(${q(`${id}-${item}`)},'x',${q(id)},${q(item)},${q(status)},'a','b')`,
        );
    db.sql(
      `insert into platform.project(id,workspace_id,name,created_by) values (${q(id)},'x','P','a');
       ${rows.length ? `insert into platform.work_item(id,workspace_id,project_id,title,status,created_by,assignee_id) values ${rows.join(",")};` : ""}
       ${limit ? `insert into platform.wip_limit(workspace_id,project_id,status,"limit",mode,updated_by) values ('x',${q(id)},${q(limit.status)},${limit.limit},${q(limit.mode)},'a');` : ""}
       select 1`,
    );
    return { id, item: (name: string) => `${id}-${name}` };
  }
  const count = (projectId: string, status: string) =>
    Number(
      db.sql(
        `select count(*) from platform.work_item where project_id='${projectId}' and status='${status}'`,
      ),
    );
  const move = (
    actor: string,
    workItemId: string,
    status: "Ready" | "In Progress" | "Done",
    operationId: string,
    expectedVersion = 1,
  ) =>
    service.changeStatus(scope(actor), {
      workItemId,
      operationId,
      expectedVersion,
      status,
    });
  // รอจนมีคำขอที่รอล็อกอยู่ (ไม่ใช้ sleep เดา)
  async function waitForLockWait(expected = 1) {
    for (let i = 0; i < 200; i++) {
      if (
        Number(db.sql(`select count(*) from pg_locks where not granted`)) >=
        expected
      )
        return;
      await sleep(25);
    }
    assert.fail("คำขอไม่ได้ติดล็อกตามที่คาด");
  }
  async function holdProject(id: string) {
    const client = await pool.connect();
    await client.query("begin");
    await client.query(
      `select 1 from platform.project where id=$1 for update`,
      [id],
    );
    return client;
  }
  return {
    db,
    pool,
    service,
    scope,
    project,
    count,
    move,
    waitForLockWait,
    holdProject,
    sql: db.sql,
  };
}

// ผลลัพธ์ของคำขอที่แข่งกัน: สำเร็จหรือถูกปฏิเสธด้วยกฎของระบบเท่านั้น
// deadlock (40P01), serialization failure หรือ error อื่นของฐานต้องทำให้ test ล้ม
async function settle<T>(promises: Promise<T>[]) {
  const results = await Promise.allSettled(promises);
  return results.map((result) => {
    if (result.status === "fulfilled")
      return { ok: true as const, value: result.value };
    const error = result.reason;
    if (!(error instanceof WorkError)) throw error;
    return { ok: false as const, error };
  });
}
const wipRefusal = (error: WorkError) => {
  assert.ok(error instanceof WipLimitError, `unexpected ${error.message}`);
  return error;
};

test("20 rounds: two moves into the last slot succeed exactly once without deadlock (BRD-AC-05)", async (t) => {
  const s = setup(t);
  for (let round = 0; round < 20; round++) {
    const p = s.project(
      { "In Progress": ["in"], Ready: ["one", "two"] },
      { status: "In Progress", limit: 2, mode: "block" },
    );
    const results = await settle([
      s.move("b", p.item("one"), "In Progress", `r${round}-1`),
      s.move("b", p.item("two"), "In Progress", `r${round}-2`),
    ]);
    const won = results.filter((r) => r.ok);
    const lost = results.filter((r) => !r.ok);
    assert.equal(won.length, 1, `round ${round}`);
    assert.equal(lost.length, 1, `round ${round}`);
    const refusal = wipRefusal(
      lost[0]?.ok === false ? lost[0].error : new WorkError(422),
    );
    assert.deepEqual(
      [
        refusal.status,
        refusal.code,
        refusal.column,
        refusal.limit,
        refusal.count,
      ],
      [422, "WIP_LIMIT_REACHED", "In Progress", 2, 2],
    );
    assert.equal(s.count(p.id, "In Progress"), 2);
    assert.equal(s.count(p.id, "Ready"), 1);
    const stats = s.sql(
      `select (select count(*) from platform.status_transition where work_item_id like '${p.id}-%'),
        (select count(*) from platform.outbox_event where (payload->>'workItemId') like '${p.id}-%'),
        (select count(*) from platform.operation where operation_id in ('r${round}-1','r${round}-2'))`,
    );
    // ผู้แพ้ rollback ทั้ง transaction รวมแถว operation
    assert.equal(stats, "1|1|1", `round ${round}`);
  }
});

test("many contenders for a few slots: only the free slots are taken", async (t) => {
  const s = setup(t);
  for (let round = 0; round < 5; round++) {
    const names = Array.from({ length: 8 }, (_, i) => `i${i}`);
    const p = s.project(
      { "In Progress": ["in"], Ready: names },
      { status: "In Progress", limit: 4, mode: "block" },
    );
    const results = await settle(
      names.map((name, i) =>
        s.move(
          i % 2 ? "a" : "b",
          p.item(name),
          "In Progress",
          `m${round}-${i}`,
        ),
      ),
    );
    assert.equal(results.filter((r) => r.ok).length, 3);
    for (const r of results) if (!r.ok) wipRefusal(r.error);
    assert.equal(s.count(p.id, "In Progress"), 4);
  }
});

test("set or delete WIP while a move is in flight (including no wip_limit row)", async (t) => {
  const s = setup(t);
  await t.test(
    "limit committed first: the waiting move sees the new limit",
    async () => {
      const p = s.project({ "In Progress": ["a1", "a2"], Ready: ["r"] });
      const held = await s.holdProject(p.id);
      const moving = settle([
        s.move("b", p.item("r"), "In Progress", "set-first"),
      ]);
      await s.waitForLockWait();
      await held.query(
        `insert into platform.wip_limit(workspace_id,project_id,status,"limit",mode,updated_by) values ('x',$1,'In Progress',2,'block','a')`,
        [p.id],
      );
      await held.query("commit");
      held.release();
      const [result] = await moving;
      assert.ok(result && !result.ok);
      wipRefusal(result.error);
      assert.equal(s.count(p.id, "In Progress"), 2);
      assert.equal(s.count(p.id, "Ready"), 1);
    },
  );
  await t.test("work added first: the waiting move counts it", async () => {
    const p = s.project(
      { "In Progress": ["a1"], Ready: ["r"] },
      { status: "In Progress", limit: 2, mode: "block" },
    );
    const held = await s.holdProject(p.id);
    const moving = settle([
      s.move("b", p.item("r"), "In Progress", "count-first"),
    ]);
    await s.waitForLockWait();
    await held.query(
      `insert into platform.work_item(id,workspace_id,project_id,title,status,created_by) values ($1,'x',$2,'late','In Progress','a')`,
      [p.item("late"), p.id],
    );
    await held.query("commit");
    held.release();
    const [result] = await moving;
    assert.ok(result && !result.ok);
    wipRefusal(result.error);
    assert.equal(s.count(p.id, "In Progress"), 2);
  });
  await t.test("limit deleted first: the waiting move succeeds", async () => {
    const p = s.project(
      { "In Progress": ["a1", "a2"], Ready: ["r"] },
      { status: "In Progress", limit: 2, mode: "block" },
    );
    const held = await s.holdProject(p.id);
    const moving = settle([
      s.move("b", p.item("r"), "In Progress", "delete-first"),
    ]);
    await s.waitForLockWait();
    await held.query(`delete from platform.wip_limit where project_id=$1`, [
      p.id,
    ]);
    await held.query("commit");
    held.release();
    const [result] = await moving;
    assert.ok(result?.ok);
    assert.equal(s.count(p.id, "In Progress"), 3);
  });
  await t.test(
    "setWipLimit queues behind a move that holds the project lock",
    async () => {
      const p = s.project({ "In Progress": ["a1", "a2"], Ready: ["r"] });
      const held = await s.holdProject(p.id);
      const saving = s.service.setWipLimit(s.scope("a"), p.id, {
        status: "In Progress",
        limit: 1,
        mode: "block",
      });
      await s.waitForLockWait();
      // งานที่มีอยู่เกินเพดานใหม่ได้ ไม่ถูกย้าย (design ข้อ 2)
      await held.query("commit");
      held.release();
      assert.deepEqual(await saving, {
        status: "In Progress",
        limit: 1,
        mode: "block",
      });
      assert.equal(s.count(p.id, "In Progress"), 2);
    },
  );
  await t.test(
    "20 rounds of set vs move with no wip_limit row: one consistent order",
    async () => {
      for (let round = 0; round < 20; round++) {
        const p = s.project({ "In Progress": ["a1", "a2"], Ready: ["r"] });
        const [saved, moved] = await Promise.all([
          settle([
            s.service.setWipLimit(s.scope("a"), p.id, {
              status: "In Progress",
              limit: 2,
              mode: "block",
            }),
          ]),
          settle([s.move("b", p.item("r"), "In Progress", `race-${round}`)]),
        ]);
        assert.ok(saved[0]?.ok);
        const row = s.sql(
          `select count(*) from platform.wip_limit where project_id='${p.id}'`,
        );
        assert.equal(row, "1");
        if (moved[0]?.ok) {
          // การย้ายเกิดก่อน: 3 งานและเพดาน 2 (เกินเพดาน) และเวลาของการย้ายไม่เกินเวลาตั้งค่า
          assert.equal(s.count(p.id, "In Progress"), 3);
          const ordered = s.sql(
            `select (select occurred_at from platform.status_transition where work_item_id='${p.item("r")}')
              <= (select updated_at from platform.wip_limit where project_id='${p.id}')`,
          );
          assert.equal(
            ordered,
            "t",
            `round ${round}: move passed after the new limit`,
          );
        } else {
          wipRefusal(
            moved[0]?.ok === false ? moved[0].error : new WorkError(422),
          );
          assert.equal(s.count(p.id, "In Progress"), 2);
        }
      }
    },
  );
  await t.test("20 rounds of delete vs move", async () => {
    for (let round = 0; round < 20; round++) {
      const p = s.project(
        { "In Progress": ["a1", "a2"], Ready: ["r"] },
        { status: "In Progress", limit: 2, mode: "block" },
      );
      const [, moved] = await Promise.all([
        settle([
          s.service.setWipLimit(s.scope("a"), p.id, {
            status: "In Progress",
            limit: null,
          }),
        ]),
        settle([s.move("b", p.item("r"), "In Progress", `del-${round}`)]),
      ]);
      assert.equal(
        s.sql(
          `select count(*) from platform.wip_limit where project_id='${p.id}'`,
        ),
        "0",
      );
      if (moved[0]?.ok) assert.equal(s.count(p.id, "In Progress"), 3);
      else {
        wipRefusal(
          moved[0]?.ok === false ? moved[0].error : new WorkError(422),
        );
        assert.equal(s.count(p.id, "In Progress"), 2);
      }
    }
  });
});

test("creating assigned work into Ready respects WIP: block 422 without a new item, warn 201 with wipWarning", async (t) => {
  const s = setup(t);
  const create = (
    projectId: string,
    title: string,
    assigneeId: string | null,
  ) => s.service.createItem(s.scope("a"), { projectId, title, assigneeId });
  const items = (projectId: string) =>
    Number(
      s.sql(
        `select count(*) from platform.work_item where project_id='${projectId}'`,
      ),
    );
  const block = s.project(
    { Ready: ["r"] },
    { status: "Ready", limit: 1, mode: "block" },
  );
  await assert.rejects(create(block.id, "new", "b"), (error) => {
    const refusal = wipRefusal(error as WorkError);
    assert.deepEqual(
      [refusal.column, refusal.limit, refusal.count],
      ["Ready", 1, 1],
    );
    return true;
  });
  assert.equal(items(block.id), 1);
  // ไม่มีผู้รับผิดชอบเริ่มที่ Backlog ซึ่งไม่มี WIP
  const backlog = await create(block.id, "unassigned", null);
  assert.equal(backlog.status, "Backlog");
  assert.equal("wipWarning" in backlog, false);

  const warn = s.project(
    { Ready: ["r"] },
    { status: "Ready", limit: 1, mode: "warn" },
  );
  const created = await create(warn.id, "over", "b");
  assert.equal(created.status, "Ready");
  assert.deepEqual((created as { wipWarning?: unknown }).wipWarning, {
    column: "Ready",
    limit: 1,
    count: 2,
  });
  assert.equal(items(warn.id), 2);

  for (let round = 0; round < 20; round++) {
    const p = s.project({}, { status: "Ready", limit: 1, mode: "block" });
    const results = await settle([
      create(p.id, "c1", "b"),
      create(p.id, "c2", "d"),
    ]);
    assert.equal(results.filter((r) => r.ok).length, 1, `round ${round}`);
    for (const r of results) if (!r.ok) wipRefusal(r.error);
    assert.equal(s.count(p.id, "Ready"), 1);
  }
  for (let round = 0; round < 20; round++) {
    const p = s.project(
      { Backlog: ["m"] },
      { status: "Ready", limit: 1, mode: "block" },
    );
    const results = await settle([
      create(p.id, "c", "b"),
      s.move("b", p.item("m"), "Ready", `mix-${round}`),
    ]);
    assert.equal(results.filter((r) => r.ok).length, 1, `round ${round}`);
    for (const r of results) if (!r.ok) wipRefusal(r.error);
    assert.equal(s.count(p.id, "Ready"), 1);
  }
});

test("no role overrides a full block column and a refused move does not use its operation ID", async (t) => {
  const s = setup(t);
  const p = s.project(
    { "In Progress": ["a1", "a2"], Ready: ["r1", "r2", "r3"] },
    { status: "In Progress", limit: 2, mode: "block" },
  );
  for (const [actor, item] of [
    ["a", "r1"],
    ["d", "r2"],
    ["b", "r3"],
  ] as const) {
    const refused = await settle([
      s.move(actor, p.item(item), "In Progress", `deny-${item}`),
    ]);
    assert.ok(refused[0] && !refused[0].ok);
    wipRefusal(refused[0].error);
  }
  assert.equal(s.count(p.id, "In Progress"), 2);
  assert.equal(
    s.sql(
      `select (select count(*) from platform.operation), (select count(*) from platform.outbox_event), (select count(*) from platform.status_transition)`,
    ),
    "0|0|0",
  );
  // ว่างหนึ่งช่องแล้วใช้ operation ID เดิมได้
  s.sql(
    `update platform.work_item set status='Done' where id='${p.item("a1")}'`,
  );
  const retried = await s.move("b", p.item("r3"), "In Progress", "deny-r3");
  assert.equal(retried.status, "In Progress");
  assert.equal(retried.version, 2);
  assert.equal(s.count(p.id, "In Progress"), 2);
});

test("warn replay returns the original warning, also concurrently and after the limit is removed", async (t) => {
  const s = setup(t);
  const p = s.project(
    { "In Progress": ["a1", "a2"], Ready: ["r"] },
    { status: "In Progress", limit: 2, mode: "warn" },
  );
  const first = await s.move("b", p.item("r"), "In Progress", "warned");
  const warning = { column: "In Progress", limit: 2, count: 3 };
  assert.deepEqual((first as { wipWarning?: unknown }).wipWarning, warning);
  s.sql(`delete from platform.wip_limit where project_id='${p.id}'`);
  const replays = await settle(
    Array.from({ length: 5 }, () =>
      s.move("b", p.item("r"), "In Progress", "warned"),
    ),
  );
  for (const r of replays) {
    assert.ok(r.ok);
    assert.deepEqual(r.value, first);
  }
  assert.equal(
    s.sql(
      `select (select count(*) from platform.status_transition), (select count(*) from platform.outbox_event), (select count(*) from platform.operation)`,
    ),
    "1|1|1",
  );
  assert.match(
    s.sql(`select payload::text from platform.outbox_event`),
    /"wipWarning"/,
  );
  // ส่งพร้อมกันครั้งแรก: ทุกคำขอได้ผลเดียวกัน มีการย้ายครั้งเดียว
  const q = s.project(
    { "In Progress": ["a1", "a2"], Ready: ["r"] },
    { status: "In Progress", limit: 2, mode: "warn" },
  );
  const together = await settle(
    Array.from({ length: 6 }, () =>
      s.move("b", q.item("r"), "In Progress", "warned-together"),
    ),
  );
  const values = together.map((r) => {
    assert.ok(r.ok);
    return r.value;
  });
  for (const value of values) assert.deepEqual(value, values[0]);
  assert.deepEqual((values[0] as { wipWarning?: unknown }).wipWarning, warning);
  assert.equal(
    s.sql(
      `select count(*) from platform.status_transition where work_item_id='${q.item("r")}'`,
    ),
    "1",
  );
});

test("comments: replay and concurrent replay create one row, U+0000 is 422 with no rows", async (t) => {
  const s = setup(t);
  const p = s.project({ Ready: ["r"] });
  const item = p.item("r");
  const comment = (actor: string, operationId: string, body: string) =>
    s.service.addComment(s.scope(actor), {
      workItemId: item,
      operationId,
      body,
    });
  const rows = () =>
    s.sql(
      `select (select count(*) from platform.comment), (select count(*) from platform.outbox_event where type='comment.created'), (select count(*) from platform.operation)`,
    );

  const first = await comment("b", "c-seq", "hello");
  assert.deepEqual(await comment("b", "c-seq", "hello"), first);
  assert.equal(first.status, 201);
  assert.equal(rows(), "1|1|1");

  const same = await settle(
    Array.from({ length: 10 }, () => comment("b", "c-same", "together")),
  );
  const bodies = same.map((r) => {
    assert.ok(r.ok);
    return r.value;
  });
  for (const body of bodies) assert.deepEqual(body, bodies[0]);
  assert.equal(rows(), "2|2|2");

  const different = await settle(
    Array.from({ length: 10 }, (_, i) =>
      comment(i % 2 ? "a" : "d", `c-${i}`, `n${i}`),
    ),
  );
  assert.ok(different.every((r) => r.ok));
  assert.equal(rows(), "12|12|12");

  // ID เดียวกันแต่เนื้อหาต่าง พร้อมกัน: สำเร็จหนึ่ง ที่เหลือ 409
  const clash = await settle(
    ["w", "x", "y", "z"].map((body) => comment("b", "c-clash", body)),
  );
  assert.equal(clash.filter((r) => r.ok).length, 1);
  for (const r of clash) if (!r.ok) assert.equal(r.error.status, 409);
  assert.equal(rows(), "13|13|13");

  // เปลี่ยนสถานะด้วย operation ID เดิมแล้ว comment ด้วย ID นั้น: 409
  await s.move("b", item, "In Progress", "shared-id");
  const kind = await settle([comment("b", "shared-id", "x")]);
  assert.ok(kind[0] && !kind[0].ok);
  assert.equal(kind[0].error.status, 409);

  const before = s.sql(
    `select (select count(*) from platform.comment), (select count(*) from platform.label), (select count(*) from platform.operation), (select count(*) from platform.outbox_event)`,
  );
  for (const body of ["a\0b", "\0", "x\0"]) {
    const refused = await settle([comment("b", `nul-${body.length}`, body)]);
    assert.ok(refused[0] && !refused[0].ok);
    assert.equal(refused[0].error.status, 422);
  }
  const label = await settle([
    s.service.createLabel(s.scope("a"), { name: "a\0b", color: "#000000" }),
  ]);
  assert.ok(label[0] && !label[0].ok);
  assert.equal(label[0].error.status, 422);
  assert.equal(
    s.sql(
      `select (select count(*) from platform.comment), (select count(*) from platform.label), (select count(*) from platform.operation), (select count(*) from platform.outbox_event)`,
    ),
    before,
  );
});

test("labels: concurrent assignment keeps a consistent history", async (t) => {
  const s = setup(t);
  const setLabels = (actor: string, item: string, ids: string[], op: string) =>
    s.service.setItemLabels(s.scope(actor), {
      workItemId: item,
      operationId: op,
      labelIds: ids,
    });
  const finalSet = (item: string) =>
    s.sql(
      `select coalesce(string_agg(label_id, ',' order by label_id), '') from platform.work_item_label where work_item_id='${item}'`,
    );
  const history = (item: string) =>
    s.sql(
      `select coalesce(string_agg(array_to_string(added,'+')||'/'||array_to_string(removed,'+'), ' ' order by occurred_at, id), '') from platform.label_change where work_item_id='${item}'`,
    );
  for (let round = 0; round < 20; round++) {
    const p = s.project({ Ready: ["r"] });
    const item = p.item("r");
    const results = await settle([
      setLabels("a", item, ["bug"], `l-bug-${round}`),
      setLabels("d", item, ["ui"], `l-ui-${round}`),
    ]);
    assert.ok(
      results.every((r) => r.ok),
      `round ${round}`,
    );
    // ผู้ที่ได้ล็อกก่อนเพิ่มเฉพาะของตน ผู้ที่ตามมาถอดของคนแรกออก
    const outcome = history(item);
    assert.ok(
      outcome === "bug/ ui/bug" || outcome === "ui/ bug/ui",
      `round ${round}: ${outcome}`,
    );
    assert.equal(finalSet(item), outcome === "bug/ ui/bug" ? "ui" : "bug");
    assert.equal(
      s.sql(`select version from platform.work_item where id='${item}'`),
      "1",
    );
  }
  // ชุดเดียวกันจาก operation ID ต่างกัน: สำเร็จหนึ่ง อีกอันชุดไม่เปลี่ยน 422
  for (let round = 0; round < 5; round++) {
    const p = s.project({ Ready: ["r"] });
    const item = p.item("r");
    const results = await settle([
      setLabels("a", item, ["bug"], `same-a-${round}`),
      setLabels("d", item, ["bug"], `same-d-${round}`),
    ]);
    assert.equal(results.filter((r) => r.ok).length, 1);
    for (const r of results) if (!r.ok) assert.equal(r.error.status, 422);
    assert.equal(history(item), "bug/");
  }
  // operation ID เดียวกันพร้อมกัน: ประวัติหนึ่งรายการ ทุกคำขอได้ผลเดียวกัน
  const p = s.project({ Ready: ["r"] });
  const item = p.item("r");
  const together = await settle(
    Array.from({ length: 6 }, () =>
      setLabels("a", item, ["bug", "ui"], "once"),
    ),
  );
  const first = together[0];
  assert.ok(first?.ok);
  for (const r of together) {
    assert.ok(r.ok);
    assert.deepEqual(r.value, first.value);
  }
  assert.equal(history(item), "bug+ui/");
  assert.equal(
    s.sql(
      `select count(*) from platform.outbox_event where type='work_item.labels_changed' and correlation_id='once'`,
    ),
    "1",
  );
  // ล้างทั้งหมดพร้อมการย้ายสถานะของงานเดียวกัน: ไม่ deadlock
  const mixed = await settle<unknown>([
    setLabels("a", item, [], "clear"),
    s.move("b", item, "In Progress", "mixed-move"),
  ]);
  assert.ok(mixed.every((r) => r.ok));
  assert.equal(finalSet(item), "");
});

test("mixed workload on one project: no deadlock and the limit holds", async (t) => {
  const s = setup(t);
  for (let round = 0; round < 10; round++) {
    const names = Array.from({ length: 8 }, (_, i) => `i${i}`);
    const p = s.project(
      { Ready: names },
      { status: "In Progress", limit: 3, mode: "block" },
    );
    const work: Promise<unknown>[] = [];
    for (const [i, name] of names.entries())
      work.push(
        s.move(
          i % 2 ? "a" : "b",
          p.item(name),
          "In Progress",
          `mx${round}-${i}`,
        ),
      );
    for (let i = 0; i < 4; i++)
      work.push(
        s.service.setWipLimit(s.scope(i % 2 ? "a" : "d"), p.id, {
          status: "In Progress",
          limit: 3,
          mode: "block",
        }),
      );
    for (let i = 0; i < 2; i++)
      work.push(
        s.service.setItemLabels(s.scope("a"), {
          workItemId: p.item(names[i] ?? "i0"),
          operationId: `mxl${round}-${i}`,
          labelIds: ["bug"],
        }),
        s.service.addComment(s.scope("b"), {
          workItemId: p.item(names[i] ?? "i0"),
          operationId: `mxc${round}-${i}`,
          body: "hi",
        }),
        s.service.createItem(s.scope("a"), {
          projectId: p.id,
          title: `new${i}`,
          assigneeId: null,
        }),
      );
    const results = await settle(work);
    const refused = results.filter((r) => !r.ok);
    assert.equal(refused.length, 5, `round ${round}`);
    for (const r of refused) if (!r.ok) wipRefusal(r.error);
    assert.equal(s.count(p.id, "In Progress"), 3);
    assert.equal(s.count(p.id, "Ready"), 5);
  }
  assert.equal(s.sql(`select count(*) from pg_locks where not granted`), "0");
});
