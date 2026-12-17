import assert from "node:assert/strict";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client, Pool } from "pg";
import { cluster } from "./cluster.ts";

const seed = `insert into platform."user"(id,name,email) values ('a','A','a@example.test');
insert into platform.organization(id,name,slug,"createdAt") values ('x','X','x',now()),('y','Y','y',now());
insert into platform.project(id,workspace_id,name,created_by) values ('p','x','P','a'),('q','y','Q','a');
insert into platform.work_item(id,workspace_id,project_id,title,status,created_by) values ('i','x','p','T','Ready','a'),('j','y','q','U','Backlog','a')`;

test("migration 0004 upgrades 0003 data without changing it", async (t) => {
  const db = cluster(t);
  const dir = mkdtempSync(join(tmpdir(), "mig-"));
  t.after(() => rmSync(dir, { recursive: true }));
  cpSync("migrations", dir, { recursive: true });
  const journalPath = join(dir, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8"));
  const all = journal.entries;
  assert.equal(all.at(-1).tag, "0004_team_board");
  writeFileSync(
    journalPath,
    JSON.stringify({ ...journal, entries: all.slice(0, -1) }),
  );
  const client = new Client({ connectionString: db.connectionString });
  await client.connect();
  try {
    await migrate(drizzle(client), { migrationsFolder: dir });
    assert.equal(
      db.sql("select to_regclass('platform.wip_limit') is null"),
      "t",
    );
    db.sql(seed);
    db.sql(
      "insert into platform.status_transition(id,workspace_id,work_item_id,actor_id,operation_id,from_status,to_status) values ('h','x','i','a','o','Backlog','Ready')",
    );
    const before = db.sql(
      "select (select count(*) from platform.work_item), (select string_agg(id||status||version, ',' order by id) from platform.work_item), (select count(*) from platform.status_transition)",
    );
    db.migrate();
    assert.equal(
      db.sql(
        "select (select count(*) from platform.work_item), (select string_agg(id||status||version, ',' order by id) from platform.work_item), (select count(*) from platform.status_transition)",
      ),
      before,
    );
    assert.equal(
      db.sql(
        "select count(*) from pg_tables where schemaname='platform' and tablename in ('wip_limit','comment','label','work_item_label','label_change')",
      ),
      "5",
    );
    assert.equal(
      db.sql(
        "select count(*) from pg_indexes where schemaname='platform' and tablename='work_item' and indexdef like '%(project_id, status)%'",
      ),
      "1",
    );
    assert.equal(
      db.sql("select count(*) from drizzle.__drizzle_migrations"),
      String(all.length),
    );
  } finally {
    await client.end();
  }
});

test("PostgreSQL rejects cross-workspace and invalid rows in team-board tables", async (t) => {
  const db = cluster(t);
  db.migrate();
  db.sql(seed);
  db.sql(
    `insert into platform.label(id,workspace_id,name,color,created_by) values ('lx','x','bug','#ff0000','a'),('ly','y','bug','#00ff00','a')`,
  );
  const pool = new Pool({
    connectionString: db.connectionString,
    options: "-c search_path=platform",
  });
  const fk = (constraint: string) => ({ code: "23503", constraint });
  const check = (constraint: string) => ({ code: "23514", constraint });
  const rows = (table: string) =>
    db.sql(`select count(*) from platform.${table}`);
  try {
    // wip_limit
    const wip = (
      workspace: string,
      status: string,
      limit: number,
      mode: string,
    ) =>
      pool.query(
        `insert into wip_limit(workspace_id,project_id,status,"limit",mode,updated_by) values ($1,'p',$2,$3,$4,'a')`,
        [workspace, status, limit, mode],
      );
    await assert.rejects(
      wip("y", "Ready", 2, "block"),
      fk("wip_limit_project_scope"),
    );
    await assert.rejects(
      wip("x", "Backlog", 2, "block"),
      check("wip_limit_status"),
    );
    await assert.rejects(
      wip("x", "Done", 2, "block"),
      check("wip_limit_status"),
    );
    await assert.rejects(
      wip("x", "Ready", 0, "block"),
      check("wip_limit_limit"),
    );
    await assert.rejects(wip("x", "Ready", 2, "off"), check("wip_limit_mode"));
    assert.equal(rows("wip_limit"), "0");
    await wip("x", "Ready", 2, "block");
    await assert.rejects(wip("x", "Ready", 3, "warn"), { code: "23505" });
    assert.equal(rows("wip_limit"), "1");

    // comment
    const comment = (workspace: string, body: string) =>
      pool.query(
        `insert into comment(id,workspace_id,work_item_id,author_id,body) values (gen_random_uuid()::text,$1,'i','a',$2)`,
        [workspace, body],
      );
    await assert.rejects(comment("y", "hi"), fk("comment_item_scope"));
    await assert.rejects(comment("x", ""), check("comment_body"));
    await assert.rejects(comment("x", "a".repeat(5001)), check("comment_body"));
    assert.equal(rows("comment"), "0");
    await comment("x", "a".repeat(5000));
    await comment("x", "😀".repeat(5000));
    assert.equal(rows("comment"), "2");

    // label
    const label = (workspace: string, name: string, color: string) =>
      pool.query(
        `insert into label(id,workspace_id,name,color,created_by) values (gen_random_uuid()::text,$1,$2,$3,'a')`,
        [workspace, name, color],
      );
    await assert.rejects(label("x", "BUG", "#112233"), {
      code: "23505",
      constraint: "label_workspace_name",
    });
    await label("x", "other", "#AbCdEf");
    await assert.rejects(label("x", "", "#112233"), check("label_name"));
    await assert.rejects(
      label("x", "n".repeat(51), "#112233"),
      check("label_name"),
    );
    await assert.rejects(label("x", "c1", "red"), check("label_color"));
    await assert.rejects(label("x", "c2", "#12345"), check("label_color"));
    await assert.rejects(label("x", "c3", "#12345g"), check("label_color"));
    assert.equal(rows("label"), "3");

    // work_item_label
    const attach = (workspace: string, item: string, labelId: string) =>
      pool.query(
        `insert into work_item_label(workspace_id,work_item_id,label_id) values ($1,$2,$3)`,
        [workspace, item, labelId],
      );
    await assert.rejects(
      attach("x", "i", "ly"),
      fk("work_item_label_label_scope"),
    );
    await assert.rejects(
      attach("y", "i", "lx"),
      fk("work_item_label_item_scope"),
    );
    await assert.rejects(
      attach("y", "i", "ly"),
      fk("work_item_label_item_scope"),
    );
    await assert.rejects(
      attach("x", "j", "lx"),
      fk("work_item_label_item_scope"),
    );
    assert.equal(rows("work_item_label"), "0");
    await attach("x", "i", "lx");
    await assert.rejects(attach("x", "i", "lx"), { code: "23505" });
    assert.equal(rows("work_item_label"), "1");

    // label_change: FK แบบรวมกับ work_item เท่านั้น added/removed ไม่มี FK
    const change = (workspace: string, item: string, added: string[]) =>
      pool.query(
        `insert into label_change(id,workspace_id,work_item_id,actor_id,added,removed,operation_id) values (gen_random_uuid()::text,$1,$2,'a',$3,'{}','o')`,
        [workspace, item, added],
      );
    await assert.rejects(
      change("y", "i", ["lx"]),
      fk("label_change_item_scope"),
    );
    assert.equal(rows("label_change"), "0");
    await change("x", "i", ["no-such-label"]);
    assert.equal(rows("label_change"), "1");
  } finally {
    await pool.end();
  }
});
