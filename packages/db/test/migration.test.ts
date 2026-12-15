import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import test from "node:test";
import { cluster } from "./cluster.ts";

test("empty PostgreSQL → migrate → repeat without changing data", (t) => {
  const { sql, migrate } = cluster(t);
  assert.equal(
    sql(
      "select count(*) from pg_tables where schemaname not in ('pg_catalog','information_schema')",
    ),
    "0",
  );
  assert.equal(
    sql(
      "select count(*) from pg_namespace where nspname in ('platform','drizzle')",
    ),
    "0",
  );
  migrate();
  const history = () =>
    sql(
      "select id, hash, created_at from drizzle.__drizzle_migrations order by id",
    );
  const first = history();
  assert.ok(first);
  assert.equal(
    first.split("\n").length,
    readdirSync("migrations").filter((file) => file.endsWith(".sql")).length,
  );
  sql("create table platform.migration_probe as select 42 as marker");
  migrate();
  assert.equal(history(), first);
  assert.equal(sql("select marker from platform.migration_probe"), "42");
});
