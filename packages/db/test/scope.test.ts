import test from "node:test";
import assert from "node:assert/strict";
import { Pool } from "pg";
import { cluster } from "./cluster.ts";

test("PostgreSQL rejects cross-workspace project and history references", async (t) => {
  const db = cluster(t);
  db.migrate();
  const pool = new Pool({
    connectionString: db.connectionString,
    options: "-c search_path=platform",
  });
  try {
    await pool.query(`insert into "user" (id,name,email) values ('a','A','a@example.test');
 insert into organization(id,name,slug,"createdAt") values ('x','X','x',now()),('y','Y','y',now());
 insert into project(id,workspace_id,name,created_by) values ('p','x','P','a')`);
    const item = (workspace: string) =>
      pool.query(
        `insert into work_item(id,workspace_id,project_id,title,status,created_by) values ('i',$1,'p','T','Ready','a')`,
        [workspace],
      );
    await assert.rejects(item("y"), {
      code: "23503",
      constraint: "item_project_scope",
    });
    await item("x");
    await assert.rejects(
      pool.query(
        `insert into status_transition(id,workspace_id,work_item_id,actor_id,operation_id,from_status,to_status) values ('h','y','i','a','o','Ready','Done')`,
      ),
      { code: "23503", constraint: "history_item_scope" },
    );
    assert.equal(
      db.sql("select count(*) from platform.status_transition"),
      "0",
    );
    assert.equal(db.sql("select version from platform.work_item"), "1");
  } finally {
    await pool.end();
  }
});
