import test from "node:test";
import assert from "node:assert/strict";
import { workService } from "../index.ts";
const scope = { actorId: "a", workspaceId: "w" };
function fixture(role: string) {
  const writes: string[] = [];
  const service = workService({
    transaction: async (_, run) =>
      run({
        role: async (id) =>
          id === "a" ? role : id === "b" ? "member" : undefined,
        hasProject: async (id) => id === "p",
        addProject: async (name) => writes.push(name),
        addItem: async (input, status) => {
          writes.push(status);
          return { ...input, status };
        },
      }),
  });
  return { service, writes };
}
test("member cannot create a project or assign work, no writes", async () => {
  const { service, writes } = fixture("member");
  await assert.rejects(service.createProject(scope, "P"), { status: 403 });
  await assert.rejects(
    service.createItem(scope, { projectId: "p", title: "T", assigneeId: "b" }),
    { status: 403 },
  );
  assert.deepEqual(writes, []);
});
test("assignment at creation requires a scoped project and member", async () => {
  const { service, writes } = fixture("admin");
  const input = { projectId: "p", title: "T" };
  await assert.rejects(
    service.createItem(scope, { ...input, projectId: "other" }),
    { status: 404 },
  );
  await assert.rejects(
    service.createItem(scope, { ...input, assigneeId: "c" }),
    { status: 422 },
  );
  await service.createItem(scope, input);
  await service.createItem(scope, { ...input, assigneeId: "b" });
  assert.deepEqual(writes, ["Backlog", "Ready"]);
});
