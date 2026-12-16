import assert from "node:assert/strict";
import test from "node:test";
import { createSdk } from "../index.ts";
test("SDK validates initial version, status request and error body", async () => {
  const sdk = createSdk("https://api.example.test/", async (url, init) => {
    assert.equal(
      url,
      "https://api.example.test/api/v1/workspaces/w/work-items",
    );
    assert.equal(init?.method, "POST");
    return Response.json(
      {
        id: "i",
        workspaceId: "w",
        projectId: "p",
        title: "T",
        assigneeId: null,
        status: "Backlog",
        version: 2,
      },
      { status: 201 },
    );
  });
  await assert.rejects(
    sdk.createWorkItem("w", { title: "T", projectId: "p" }),
    { name: "ZodError" },
  );
  assert.throws(
    () =>
      sdk.changeStatus("w", "i", {
        operationId: "o",
        expectedVersion: 0,
        status: "Done",
      }),
    { name: "ZodError" },
  );
  const leaky = createSdk("https://api.example.test", async () =>
    Response.json({ error: "Not Found", title: "private" }, { status: 404 }),
  );
  await assert.rejects(leaky.getWorkItem("w", "i"), { name: "ZodError" });
});
