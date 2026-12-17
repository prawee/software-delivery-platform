import assert from "node:assert/strict";
import test from "node:test";
import { createSdk } from "../index.ts";

const item = {
  id: "i",
  workspaceId: "w",
  projectId: "p",
  title: "T",
  assigneeId: "u",
  status: "Ready",
  version: 1,
};
const wip = { error: "Unprocessable Entity", code: "WIP_LIMIT_REACHED" };
const sdkFor = (body: unknown, status: number) =>
  createSdk("https://api.example.test", async () =>
    Response.json(body, { status }),
  );
const move = { operationId: "o", expectedVersion: 1, status: "Done" } as const;

test("SDK parses WIP_LIMIT_REACHED only on changeStatus and createWorkItem", async () => {
  const body = { ...wip, column: "Ready", limit: 2, count: 2 };
  assert.deepEqual(await sdkFor(body, 422).changeStatus("w", "i", move), {
    status: 422,
    data: body,
  });
  assert.deepEqual(
    await sdkFor(body, 422).createWorkItem("w", { projectId: "p", title: "T" }),
    { status: 422, data: body },
  );
  // route อื่นยังรับเฉพาะ workError (strict)
  await assert.rejects(
    sdkFor(body, 422).createLabel("w", { name: "x", color: "#000000" }),
    {
      name: "ZodError",
    },
  );
  // getWorkItem ไม่มี 422 ใน contract จึงเป็นข้อผิดพลาดสถานะที่ไม่คาดไว้
  await assert.rejects(sdkFor(body, 422).getWorkItem("w", "i"), {
    message: "HTTP 422",
  });
  // 422 ทั่วไปของ route WIP ยังเป็น workError
  assert.deepEqual(
    await sdkFor({ error: "Unprocessable Entity" }, 422).changeStatus(
      "w",
      "i",
      move,
    ),
    { status: 422, data: { error: "Unprocessable Entity" } },
  );
  // field แปลกหรือ code ผิดใน body 422 / 404 ต้อง throw
  for (const bad of [
    { ...body, title: "private" },
    { ...body, code: "OTHER" },
    { ...body, column: "Done" },
    { error: "Unprocessable Entity", title: "private" },
  ])
    await assert.rejects(sdkFor(bad, 422).changeStatus("w", "i", move), {
      name: "ZodError",
    });
  await assert.rejects(
    sdkFor({ error: "Not Found", title: "private" }, 404).changeStatus(
      "w",
      "i",
      move,
    ),
    { name: "ZodError" },
  );
  await assert.rejects(
    sdkFor({ ...body, error: "Not Found" }, 404).changeStatus("w", "i", move),
    { name: "ZodError" },
  );
});

test("SDK parses wipWarning and rejects unknown fields", async () => {
  const warning = { column: "Ready", limit: 1, count: 2 };
  assert.deepEqual(
    await sdkFor({ ...item, wipWarning: warning }, 200).changeStatus(
      "w",
      "i",
      move,
    ),
    { status: 200, data: { ...item, wipWarning: warning } },
  );
  assert.deepEqual(
    await sdkFor({ ...item, wipWarning: warning }, 201).createWorkItem("w", {
      projectId: "p",
      title: "T",
    }),
    { status: 201, data: { ...item, wipWarning: warning } },
  );
  for (const bad of [
    { ...item, wipWarning: { ...warning, extra: 1 } },
    { ...item, wipWarning: { ...warning, column: "Done" } },
    { ...item, other: 1 },
  ])
    await assert.rejects(sdkFor(bad, 200).changeStatus("w", "i", move), {
      name: "ZodError",
    });
  // createWorkItem คง version = 1
  await assert.rejects(
    sdkFor({ ...item, version: 2 }, 201).createWorkItem("w", {
      projectId: "p",
      title: "T",
    }),
    { name: "ZodError" },
  );
});

test("SDK board methods call the documented paths and validate input", async () => {
  const calls: string[] = [];
  const sdk = createSdk("https://api.example.test", async (url, init) => {
    calls.push(`${init?.method} ${new URL(String(url)).pathname}`);
    return Response.json({ error: "Not Found" }, { status: 404 });
  });
  await sdk.getBoard("w x", "p/1");
  await sdk.setWipLimit("w", "p", { status: "Ready", limit: null });
  await sdk.listLabels("w");
  await sdk.createLabel("w", { name: "bug", color: "#ff0000" });
  await sdk.setItemLabels("w", "i", { operationId: "o", labelIds: [] });
  await sdk.addComment("w", "i", { operationId: "o", body: "hi" });
  assert.deepEqual(calls, [
    "GET /api/v1/workspaces/w%20x/projects/p%2F1/board",
    "POST /api/v1/workspaces/w/projects/p/wip-limits",
    "GET /api/v1/workspaces/w/labels",
    "POST /api/v1/workspaces/w/labels",
    "POST /api/v1/workspaces/w/work-items/i/labels",
    "POST /api/v1/workspaces/w/work-items/i/comments",
  ]);
  const ids = Array.from({ length: 21 }, (_, n) => `l${n}`);
  assert.throws(
    () => sdk.setItemLabels("w", "i", { operationId: "o", labelIds: ids }),
    { name: "ZodError" },
  );
  assert.throws(
    () =>
      sdk.setItemLabels("w", "i", { operationId: "o", labelIds: ["a", "a"] }),
    { name: "ZodError" },
  );
  assert.throws(
    () => sdk.addComment("w", "i", { operationId: "o", body: "a\0" }),
    { name: "ZodError" },
  );
  assert.throws(() => sdk.createLabel("w", { name: "a\0", color: "#000000" }), {
    name: "ZodError",
  });
  assert.throws(() => sdk.createLabel("w", { name: "a", color: "red" }), {
    name: "ZodError",
  });
});

test("SDK parses board, activity, labels and My Work with labels", async () => {
  const ref = { id: "l", name: "bug", color: "#ff0000" };
  const card = {
    id: "i",
    title: "T",
    assigneeId: null,
    version: 1,
    labels: [ref],
    commentCount: 2,
  };
  const columns = [
    "Backlog",
    "Ready",
    "In Progress",
    "Code Review",
    "Testing",
    "Done",
  ].map((status) => ({
    status,
    count: status === "Ready" ? 1 : 0,
    wipLimit: status === "Ready" ? { limit: 1, mode: "block" } : null,
    items: status === "Ready" ? [card] : [],
  }));
  const board = { projectId: "p", columns };
  assert.deepEqual(await sdkFor(board, 200).getBoard("w", "p"), {
    status: 200,
    data: board,
  });
  await assert.rejects(
    sdkFor({ ...board, owner: "x" }, 200).getBoard("w", "p"),
    { name: "ZodError" },
  );
  const at = "2026-12-17T10:00:00.000Z";
  const detail = {
    ...item,
    history: [],
    labels: [ref],
    activity: [
      {
        kind: "comment",
        id: "c",
        actorId: "u",
        actorEmail: "e",
        occurredAt: at,
        body: "hi",
      },
      {
        kind: "labels",
        id: "x",
        actorId: "u",
        actorEmail: "e",
        occurredAt: at,
        added: [ref],
        removed: [],
      },
      {
        kind: "status",
        id: "s",
        actorId: "u",
        actorEmail: "e",
        occurredAt: at,
        from: "Ready",
        to: "Done",
      },
    ],
  };
  assert.deepEqual(await sdkFor(detail, 200).getWorkItem("w", "i"), {
    status: 200,
    data: detail,
  });
  await assert.rejects(
    sdkFor(
      { ...detail, activity: [{ ...detail.activity[0], extra: 1 }] },
      200,
    ).getWorkItem("w", "i"),
    { name: "ZodError" },
  );
  assert.deepEqual(
    await sdkFor([{ ...item, labels: [ref] }, item], 200).myWork(),
    { status: 200, data: [{ ...item, labels: [ref] }, item] },
  );
  await assert.rejects(
    sdkFor([{ ...item, labels: [{ ...ref, extra: 1 }] }], 200).myWork(),
    { name: "ZodError" },
  );
});
