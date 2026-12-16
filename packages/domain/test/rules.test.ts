import test from "node:test";
import assert from "node:assert/strict";
import { statuses, requireChange, nextVersion } from "../index.ts";
test("only managers or the assigned member can change work", () => {
  for (const role of ["owner", "admin"]) requireChange(role, "a", "b");
  requireChange("member", "b", "b");
  for (const id of [null, "a"])
    assert.throws(() => requireChange("member", "b", id), { status: 403 });
});
test("each distinct status is allowed only at the current version", () => {
  const item = { status: "Ready", version: 1 };
  for (const status of statuses) {
    const run = () => nextVersion(item, { expectedVersion: 1, status });
    if (status === "Ready") assert.throws(run, { status: 422 });
    else assert.equal(run(), 2);
  }
  assert.throws(
    () => nextVersion(item, { expectedVersion: 2, status: "Done" }),
    { status: 409 },
  );
});
