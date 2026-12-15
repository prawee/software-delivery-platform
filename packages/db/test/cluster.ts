import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";

export function cluster(t: TestContext) {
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
  const connectionString = `postgresql://tester@localhost/postgres?host=${encodeURIComponent(dir)}`;
  const migrate = () =>
    execFileSync(
      process.execPath,
      [join(import.meta.dirname, "../migrate.ts")],
      {
        env: {
          ...env,
          DATABASE_URL: connectionString,
        },
      },
    );
  return { connectionString, migrate, sql };
}
