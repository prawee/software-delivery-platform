import test from "node:test";
import assert from "node:assert/strict";
import { Pool } from "pg";
import { workService } from "@platform/application";
import { repository } from "../repository.ts";
import { cluster } from "./cluster.ts";

test("atomic transitions, parallel replay, version race, actor isolation and rollback", async (t) => {
  const { migrate, sql, connectionString } = cluster(t);
  migrate();
  sql(`insert into platform."user"(id,name,email) values ('a','A','a@example.test'),('b','B','b@example.test');
insert into platform.organization(id,name,slug,"createdAt") values ('w','W','w',now());
insert into platform.member(id,"organizationId","userId",role,"createdAt") values ('ma','w','a','owner',now()),('mb','w','b','member',now())`);
  const pool = new Pool({ connectionString });
  try {
    const service = workService(repository(pool));
    const a = { workspaceId: "w", actorId: "a" },
      b = { ...a, actorId: "b" };
    const project = await service.createProject(a, "P");
    const item = await service.createItem(a, {
      projectId: project.id,
      title: "T",
      assigneeId: "b",
    });
    const first = {
      workItemId: item.id,
      operationId: "one",
      expectedVersion: 1,
      status: "In Progress",
    } as const;
    const check = (count: number) => {
      for (const table of ["status_transition", "operation", "outbox_event"])
        assert.equal(
          sql(`select count(*) from platform.${table}`),
          String(count),
        );
      assert.equal(
        sql("select version from platform.work_item"),
        String(count + 1),
      );
    };
    const replies = await Promise.all(
      Array.from({ length: 6 }, () => service.change(b, first)),
    );
    for (const result of replies)
      assert.deepEqual(result, { ...item, version: 2, status: first.status });
    check(1);
    await assert.rejects(service.change(b, { ...first, status: "Done" }), {
      status: 409,
    });
    const second = { ...first, expectedVersion: 2, status: "Testing" } as const;
    assert.equal((await service.change(a, second)).version, 3);
    assert.deepEqual(await service.change(b, first), replies[0]);
    check(2);
    assert.equal(
      sql(
        `select string_agg(actor_id,',' order by actor_id) from platform.operation where operation_id='one'`,
      ),
      "a,b",
    );
    const race = await Promise.allSettled(
      ["x", "y"].map((operationId) =>
        service.change(a, {
          ...first,
          operationId,
          status: "Code Review",
          expectedVersion: 3,
        }),
      ),
    );
    assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(race.find((r) => r.status === "rejected")?.reason.status, 409);
    check(3);
    sql(
      `alter table platform.outbox_event add constraint fail_probe check (correlation_id <> 'fail')`,
    );
    const failed = {
      ...first,
      operationId: "fail",
      status: "Done",
      expectedVersion: 4,
    } as const;
    await assert.rejects(service.change(a, failed), (error: unknown) => {
      assert.ok(error instanceof Error);
      const cause = error.cause;
      assert.ok(
        cause instanceof Error && "code" in cause && "constraint" in cause,
      );
      assert.equal(cause.code, "23514");
      assert.equal(cause.constraint, "fail_probe");
      return true;
    });
    check(3);
    assert.equal(sql("select status from platform.work_item"), "Code Review");
    sql(`alter table platform.outbox_event drop constraint fail_probe`);
    assert.equal((await service.change(a, failed)).version, 5);
    check(4);
    sql(`delete from platform.member where id='mb'`);
    await assert.rejects(service.change(b, first), { status: 404 });
    check(4);
  } finally {
    await pool.end();
  }
});
