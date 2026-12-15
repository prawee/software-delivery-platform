import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("empty PostgreSQL → migrate → repeat without changing data", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "db-"));
  const data = join(dir, "data");
  const env = { PATH: process.env.PATH, LC_ALL: "C" };
  const run = (cmd: string, ...args: string[]) =>
    execFileSync(cmd, args, { env, encoding: "utf8" }).trim();
  let started = false;
  t.after(() => {
    if (started) run("pg_ctl", "-D", data, "-m", "fast", "-w", "stop");
    rmSync(dir, { recursive: true });
  });
  run(
    "initdb",
    "-D",
    data,
    "-U",
    "tester",
    "-E",
    "UTF8",
    "--auth-local=trust",
    "--auth-host=reject",
  );
  run(
    "pg_ctl",
    "-D",
    data,
    "-l",
    join(dir, "server.log"),
    "-o",
    `-h '' -k '${dir}' -p 5432`,
    "-w",
    "start",
  );
  started = true;
  const sql = (query: string) =>
    run(
      "psql",
      "-XAt",
      "-h",
      dir,
      "-p",
      "5432",
      "-U",
      "tester",
      "-d",
      "postgres",
      "-c",
      query,
    );
  const migrate = () =>
    execFileSync(process.execPath, ["migrate.ts"], {
      env: {
        ...env,
        DATABASE_URL: `postgresql://tester@localhost/postgres?host=${encodeURIComponent(dir)}`,
      },
    });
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
