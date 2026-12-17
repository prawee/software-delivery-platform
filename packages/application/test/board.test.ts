import test from "node:test";
import assert from "node:assert/strict";
import type { WipLimit, WipSetting, WipStatus } from "@platform/domain";
import {
  type BoardTransaction,
  type Item,
  type Label,
  type StoredResult,
  boardService,
} from "../index.ts";

const scope = { actorId: "a", workspaceId: "w" };
const roles: Record<string, string> = { a: "owner", b: "member", m: "admin" };

type State = {
  items: Item[];
  limits: Map<string, WipLimit>;
  labels: Label[];
  itemLabels: Map<string, string[]>;
  operations: Map<string, { hash: string; result?: StoredResult }>;
  comments: string[];
  changes: unknown[];
  writes: string[];
  warnings: unknown[];
};
function fixture(actorRole = "owner") {
  const state: State = {
    items: [],
    limits: new Map(),
    labels: [
      { id: "l1", workspaceId: "w", name: "bug", color: "#ff0000" },
      { id: "l2", workspaceId: "w", name: "ui", color: "#00ff00" },
      { id: "l3", workspaceId: "w", name: "ops", color: "#0000ff" },
    ],
    itemLabels: new Map(),
    operations: new Map(),
    comments: [],
    changes: [],
    writes: [],
    warnings: [],
  };
  const add = (id: string, status: string, assigneeId: string | null = "b") =>
    state.items.push({
      id,
      workspaceId: "w",
      projectId: "p",
      title: id,
      assigneeId,
      status,
      version: 1,
    });
  const service = boardService({
    mine: async () => [],
    transaction: async (_, run) => {
      // เหมือน transaction จริง: ล้มแล้วสถานะที่เขียนต้องไม่เหลือ
      const snapshot = structuredClone({
        items: state.items,
        limits: [...state.limits],
        itemLabels: [...state.itemLabels],
        operations: [...state.operations],
        comments: state.comments,
        changes: state.changes,
        writes: state.writes,
      });
      const tx: BoardTransaction = {
        role: async (id) => (id === "a" ? actorRole : roles[id]),
        hasProject: async (id) => id === "p",
        lockProject: async (id) => id === "p",
        wipLimit: async (project, status) =>
          project === "p" ? (state.limits.get(status) ?? null) : null,
        countInStatus: async (_p, status) =>
          state.items.filter((item) => item.status === status).length,
        addItem: async (input, status) => {
          state.writes.push(`item:${status}`);
          const item = {
            ...input,
            id: `n${state.items.length}`,
            workspaceId: "w",
            status,
            version: 1,
          };
          state.items.push(item);
          return item;
        },
        item: async (id) => state.items.find((item) => item.id === id),
        reserve: async (change) => {
          const key = change.operationId;
          if (state.operations.has(key)) {
            const prior = state.operations.get(key);
            const result = prior?.result?.body as Item | undefined;
            if (!result) throw new Error("Incomplete operation");
            return result;
          }
          state.operations.set(key, { hash: "status" });
          return null;
        },
        apply: async (item, change, version, wipWarning) => {
          const target = state.items.find((row) => row.id === item.id);
          assert.ok(target);
          target.status = change.status;
          target.version = version;
          state.writes.push(`apply:${change.status}`);
          const result = wipWarning ? { ...target, wipWarning } : { ...target };
          state.warnings.push(wipWarning ?? null);
          const op = state.operations.get(change.operationId);
          if (op) op.result = { status: 200, body: result };
          return target;
        },
        saveWipLimit: async (_p, setting: WipSetting) => {
          state.writes.push(`wip:${setting.status}`);
          if (setting.limit === null) state.limits.delete(setting.status);
          else
            state.limits.set(setting.status as WipStatus, {
              limit: setting.limit,
              mode: setting.mode,
            });
        },
        labels: async () => state.labels,
        addLabel: async ({ name, color }) => {
          if (
            state.labels.some(
              (l) => l.name.toLowerCase() === name.toLowerCase(),
            )
          )
            throw Object.assign(new Error("Conflict"), { status: 409 });
          const label = {
            id: `l${state.labels.length + 1}`,
            workspaceId: "w",
            name,
            color,
          };
          state.labels.push(label);
          return label;
        },
        reserveOperation: async ({
          kind,
          operationId,
          workItemId,
          payload,
        }) => {
          const hash = JSON.stringify([kind, workItemId, ...payload]);
          const prior = state.operations.get(operationId);
          if (prior) {
            if (prior.hash !== hash)
              throw Object.assign(new Error("Conflict"), { status: 409 });
            return prior.result ?? null;
          }
          state.operations.set(operationId, { hash });
          return null;
        },
        addComment: async ({ workItemId, body }, operationId) => {
          state.comments.push(body);
          const comment = {
            id: `c${state.comments.length}`,
            workspaceId: "w",
            workItemId,
            authorId: "a",
            body,
          };
          const op = state.operations.get(operationId);
          if (op) op.result = { status: 201, body: comment };
          return comment;
        },
        itemLabelIds: async (id) => state.itemLabels.get(id) ?? [],
        countLabels: async (ids) =>
          ids.filter((id) => state.labels.some((l) => l.id === id)).length,
        setItemLabels: async (id, { added, removed }, operationId) => {
          const next = [
            ...(state.itemLabels.get(id) ?? []).filter(
              (x) => !removed.includes(x),
            ),
            ...added,
          ].sort();
          state.itemLabels.set(id, next);
          state.changes.push({ added, removed });
          const op = state.operations.get(operationId);
          if (op)
            op.result = {
              status: 200,
              body: { labelIds: next, added, removed },
            };
          return next;
        },
        // ส่วนของ WorkTransaction ที่ board ไม่ใช้
        projects: async () => [],
        addProject: async () => {
          throw new Error("unused");
        },
        items: async () => state.items,
        history: async () => [],
      };
      try {
        return await run(tx);
      } catch (error) {
        state.items = snapshot.items;
        state.limits = new Map(snapshot.limits);
        state.itemLabels = new Map(snapshot.itemLabels);
        state.operations = new Map(snapshot.operations);
        state.comments = snapshot.comments;
        state.changes = snapshot.changes;
        state.writes = snapshot.writes;
        throw error;
      }
    },
  });
  return { service, state, add };
}
const move = (
  id: string,
  status: Item["status"],
  operationId = `op-${id}`,
) => ({
  workItemId: id,
  operationId,
  expectedVersion: 1,
  status: status as "In Progress",
});

test("block rejects a full column for every role, nothing is written", async () => {
  for (const role of ["owner", "admin", "member"]) {
    const { service, state, add } = fixture(role);
    state.limits.set("In Progress", { limit: 2, mode: "block" });
    add("x", "In Progress");
    add("y", "In Progress");
    add("z", "Ready", role === "member" ? "a" : "b");
    await assert.rejects(
      service.changeStatus(scope, move("z", "In Progress")),
      {
        status: 422,
        code: "WIP_LIMIT_REACHED",
        column: "In Progress",
        limit: 2,
        count: 2,
      },
    );
    assert.equal(state.items.find((i) => i.id === "z")?.status, "Ready");
    assert.deepEqual(state.writes, []);
    assert.equal(state.operations.size, 0, "operation ถูก rollback");
  }
});

test("block lets a move through when the column has room", async () => {
  const { service, state, add } = fixture();
  state.limits.set("In Progress", { limit: 2, mode: "block" });
  add("x", "In Progress");
  add("z", "Ready");
  const item = await service.changeStatus(scope, move("z", "In Progress"));
  assert.equal(item.status, "In Progress");
  assert.equal(item.version, 2);
  assert.equal(item.wipWarning, undefined);
});

test("warn succeeds with count after the move, replay returns the same warning", async () => {
  const { service, state, add } = fixture();
  state.limits.set("In Progress", { limit: 2, mode: "warn" });
  add("x", "In Progress");
  add("y", "In Progress");
  add("z", "Ready");
  const first = await service.changeStatus(
    scope,
    move("z", "In Progress", "same"),
  );
  assert.deepEqual(first.wipWarning, {
    column: "In Progress",
    limit: 2,
    count: 3,
  });
  assert.equal(first.status, "In Progress");
  const again = await service.changeStatus(
    scope,
    move("z", "In Progress", "same"),
  );
  assert.deepEqual(again.wipWarning, first.wipWarning);
  assert.equal(state.writes.filter((w) => w.startsWith("apply")).length, 1);
});

test("columns without a limit, Backlog and Done are never checked", async () => {
  const { service, state, add } = fixture();
  for (let i = 0; i < 5; i++) add(`d${i}`, "Done");
  add("z", "Ready");
  state.limits.set("Ready", { limit: 1, mode: "block" });
  assert.equal(
    (await service.changeStatus(scope, move("z", "Done"))).status,
    "Done",
  );
  const { service: s2, add: add2 } = fixture();
  add2("q", "Ready");
  assert.equal(
    (await s2.changeStatus(scope, move("q", "In Progress"))).wipWarning,
    undefined,
  );
});

test("version conflict and permission win before WIP is consulted", async () => {
  const { service, state, add } = fixture("member");
  state.limits.set("In Progress", { limit: 1, mode: "block" });
  add("x", "In Progress");
  add("z", "Ready", "other");
  await assert.rejects(service.changeStatus(scope, move("z", "In Progress")), {
    status: 403,
  });
  add("w", "Ready", "a");
  await assert.rejects(
    service.changeStatus(scope, {
      ...move("w", "In Progress"),
      expectedVersion: 5,
    }),
    { status: 409 },
  );
});

test("a lowered limit keeps existing work but rejects the next move in", async () => {
  const { service, state, add } = fixture();
  for (const id of ["x", "y", "w"]) add(id, "In Progress");
  add("z", "Ready");
  await service.setWipLimit(scope, "p", {
    status: "In Progress",
    limit: 2,
    mode: "block",
  });
  assert.equal(state.items.filter((i) => i.status === "In Progress").length, 3);
  await assert.rejects(service.changeStatus(scope, move("z", "In Progress")), {
    code: "WIP_LIMIT_REACHED",
    count: 3,
  });
});

test("creating assigned work checks the Ready limit, unassigned work does not", async () => {
  const input = { projectId: "p", title: "T" };
  const block = fixture();
  block.state.limits.set("Ready", { limit: 1, mode: "block" });
  block.add("x", "Ready");
  await assert.rejects(
    block.service.createItem(scope, { ...input, assigneeId: "b" }),
    {
      status: 422,
      code: "WIP_LIMIT_REACHED",
      column: "Ready",
    },
  );
  assert.deepEqual(block.state.writes, []);
  const backlog = await block.service.createItem(scope, input);
  assert.equal(backlog.status, "Backlog");
  assert.equal(backlog.wipWarning, undefined);

  const warn = fixture();
  warn.state.limits.set("Ready", { limit: 1, mode: "warn" });
  warn.add("x", "Ready");
  const created = await warn.service.createItem(scope, {
    ...input,
    assigneeId: "b",
  });
  assert.equal(created.status, "Ready");
  assert.deepEqual(created.wipWarning, { column: "Ready", limit: 1, count: 2 });
});

test("create keeps existing guards: manager only, scoped project, member assignee", async () => {
  const member = fixture("member");
  await assert.rejects(
    member.service.createItem(scope, { projectId: "p", title: "T" }),
    { status: 403 },
  );
  const { service } = fixture();
  await assert.rejects(
    service.createItem(scope, { projectId: "q", title: "T" }),
    { status: 404 },
  );
  await assert.rejects(
    service.createItem(scope, { projectId: "p", title: "T", assigneeId: "zz" }),
    { status: 422 },
  );
});

test("only owner/admin set WIP, invalid values give 422, unknown project 404", async () => {
  const member = fixture("member");
  await assert.rejects(
    member.service.setWipLimit(scope, "p", {
      status: "Ready",
      limit: 1,
      mode: "warn",
    }),
    { status: 403 },
  );
  assert.deepEqual(member.state.writes, []);
  const { service, state } = fixture("admin");
  for (const bad of [
    { status: "Backlog", limit: 1, mode: "warn" },
    { status: "Done", limit: 1, mode: "warn" },
    { status: "Ready", limit: 0, mode: "warn" },
    { status: "Ready", limit: 1, mode: "off" },
  ])
    await assert.rejects(service.setWipLimit(scope, "p", bad), { status: 422 });
  await assert.rejects(
    service.setWipLimit(scope, "other", {
      status: "Ready",
      limit: 1,
      mode: "warn",
    }),
    { status: 404 },
  );
  assert.deepEqual(state.writes, []);
  await service.setWipLimit(scope, "p", {
    status: "Ready",
    limit: 2,
    mode: "block",
  });
  assert.deepEqual(state.limits.get("Ready"), { limit: 2, mode: "block" });
  await service.setWipLimit(scope, "p", { status: "Ready", limit: null });
  assert.equal(state.limits.has("Ready"), false);
});

test("every role comments, body is stored trimmed, replay stores one row", async () => {
  for (const role of ["owner", "admin", "member"]) {
    const { service, state, add } = fixture(role);
    add("i", "Ready");
    const input = {
      workItemId: "i",
      operationId: "c-1",
      body: "  \u3000สวัสดี 😀\u00a0 ",
    };
    const first = await service.addComment(scope, input);
    assert.equal(first.status, 201);
    assert.equal((first.body as { body: string }).body, "สวัสดี 😀");
    const again = await service.addComment(scope, input);
    assert.deepEqual(again, first);
    assert.deepEqual(state.comments, ["สวัสดี 😀"]);
    assert.equal(state.items[0]?.version, 1, "comment ไม่แก้ version");
  }
});

test("comment validation: empty, over 5,000 code points, U+0000, unknown item, id reuse", async () => {
  const { service, state, add } = fixture("member");
  add("i", "Ready");
  const send = (body: string, operationId = "c") =>
    service.addComment(scope, { workItemId: "i", operationId, body });
  await assert.rejects(send("  "), { status: 422 });
  await assert.rejects(send("a\0b"), { status: 422 });
  await assert.rejects(send("😀".repeat(5001)), { status: 422 });
  await assert.rejects(
    service.addComment(scope, {
      workItemId: "none",
      operationId: "c",
      body: "x",
    }),
    { status: 404 },
  );
  assert.deepEqual(state.comments, []);
  assert.equal(state.operations.size, 0);
  await send("😀".repeat(5000));
  await assert.rejects(send("different"), { status: 409 });
  assert.equal(state.comments.length, 1);
});

test("labels: manager only, whole-set replace with sorted diff, no version change", async () => {
  const member = fixture("member");
  member.add("i", "Ready");
  await assert.rejects(
    member.service.setItemLabels(scope, {
      workItemId: "i",
      operationId: "o",
      labelIds: ["l1"],
    }),
    { status: 403 },
  );
  assert.equal(member.state.operations.size, 0);

  const { service, state, add } = fixture();
  add("i", "Ready");
  const set = (labelIds: string[], operationId: string) =>
    service.setItemLabels(scope, { workItemId: "i", operationId, labelIds });
  assert.deepEqual((await set(["l2", "l1"], "o1")).body, {
    labelIds: ["l1", "l2"],
    added: ["l1", "l2"],
    removed: [],
  });
  assert.deepEqual((await set(["l2", "l3"], "o2")).body, {
    labelIds: ["l2", "l3"],
    added: ["l3"],
    removed: ["l1"],
  });
  assert.deepEqual((await set([], "o3")).body, {
    labelIds: [],
    added: [],
    removed: ["l2", "l3"],
  });
  assert.equal(state.items[0]?.version, 1);
  assert.equal(state.changes.length, 3);
});

test("labels: duplicate, over 20, foreign, unchanged and empty-on-empty give 422 and write nothing", async () => {
  const { service, state, add } = fixture();
  add("i", "Ready");
  const set = (labelIds: string[], operationId = "o") =>
    service.setItemLabels(scope, { workItemId: "i", operationId, labelIds });
  await assert.rejects(set(["l1", "l1"]), { status: 422 });
  await assert.rejects(set(Array.from({ length: 21 }, (_, i) => `l${i}`)), {
    status: 422,
  });
  await assert.rejects(set(["l1", "foreign"]), { status: 422 });
  await assert.rejects(set([]), { status: 422 });
  await assert.rejects(
    service.setItemLabels(scope, {
      workItemId: "none",
      operationId: "o",
      labelIds: ["l1"],
    }),
    { status: 404 },
  );
  assert.deepEqual(state.changes, []);
  assert.equal(state.operations.size, 0);
  await set(["l1"], "ok");
  await assert.rejects(set(["l1"], "again"), { status: 422 });
  assert.equal(state.changes.length, 1);
});

test("labels: same operation replays the stored result, other content gives 409", async () => {
  const { service, state, add } = fixture();
  add("i", "Ready");
  const set = (labelIds: string[]) =>
    service.setItemLabels(scope, {
      workItemId: "i",
      operationId: "same",
      labelIds,
    });
  const first = await set(["l1"]);
  assert.deepEqual(await set(["l1"]), first);
  assert.equal(state.changes.length, 1);
  await assert.rejects(set(["l2"]), { status: 409 });
});

test("label creation: manager only, trimmed name, valid color, U+0000 rejected", async () => {
  await assert.rejects(
    fixture("member").service.createLabel(scope, {
      name: "x",
      color: "#112233",
    }),
    { status: 403 },
  );
  const { service, state } = fixture("admin");
  const created = await service.createLabel(scope, {
    name: "  新しい 😀 ",
    color: "#AbCdEf",
  });
  assert.equal(created.name, "新しい 😀");
  for (const bad of [
    { name: "", color: "#112233" },
    { name: "a\0", color: "#112233" },
    { name: "n".repeat(51), color: "#112233" },
    { name: "ok", color: "red" },
  ])
    await assert.rejects(service.createLabel(scope, bad), { status: 422 });
  assert.equal(state.labels.length, 4);
  await assert.rejects(
    service.createLabel(scope, { name: "BUG", color: "#112233" }),
    { status: 409 },
  );
});
