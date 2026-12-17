import type { OpenAPIHono } from "@hono/zod-openapi";
import type { Pool } from "pg";
import type { z } from "zod";
import { boardService, workService } from "@platform/application";
import { repository } from "@platform/db";
import { WipLimitError, WorkError } from "@platform/domain";
import { routes, workError, workOrWipError } from "@platform/contracts";

const json = (schema: z.ZodType) => ({ "application/json": { schema } });
export function mountWork(
  api: OpenAPIHono,
  pool: Pool,
  userId: (headers: Headers) => Promise<string | undefined>,
) {
  const repo = repository(pool);
  const work = workService(repo);
  const board = boardService(repo);
  for (const [operationId, route] of Object.entries(routes)) {
    // 422 ของ route ที่ตรวจ WIP อาจเป็น workError หรือ wipLimitError
    const errors = Object.fromEntries(
      route.errors.map((code) => [
        code,
        {
          description: `HTTP ${code}`,
          content: json(
            code === 422 && "wip" in route ? workOrWipError : workError,
          ),
        },
      ]),
    );
    api.openAPIRegistry.registerPath({
      operationId,
      method: route.method,
      path: route.path,
      security: [{ session: [] }, { bearer: [] }],
      request: {
        ...("params" in route ? { params: route.params } : {}),
        ...("body" in route
          ? { body: { required: true, content: json(route.body) } }
          : {}),
      },
      responses: {
        ...errors,
        [route.success]: {
          description: "Success",
          content: json(route.schema),
        },
      },
    });
    api.on(
      route.method.toUpperCase(),
      route.path.replace(/\{(\w+)\}/g, ":$1"),
      async (c) => {
        const actorId = await userId(c.req.raw.headers);
        if (!actorId) return c.json({ error: "Unauthorized" }, 401);
        try {
          const workspaceId = c.req.param("workspaceId") ?? "";
          const workItemId = c.req.param("workItemId") ?? "";
          const projectId = c.req.param("projectId") ?? "";
          const scope = { workspaceId, actorId };
          if (
            "params" in route &&
            !route.params.safeParse({ workspaceId, workItemId, projectId })
              .success
          )
            throw new WorkError(404);
          async function input<T>(schema: z.ZodType<T>) {
            // Invalid requests must not bypass the non-member 404 policy.
            const raw = /^application\/json(?:;|$)/i.test(
              c.req.header("content-type") ?? "",
            )
              ? await c.req.json().catch(() => null)
              : null;
            const parsed = schema.safeParse(raw);
            if (!parsed.success) {
              await work.checkMembership(scope);
              throw new WorkError(422);
            }
            return parsed.data;
          }
          let status: number = route.success;
          const execute = async () => {
            switch (operationId) {
              case "myWork":
                return board.mine(actorId);
              case "listProjects":
                return work.projects(scope);
              case "createProject":
                return work.createProject(
                  scope,
                  (await input(routes.createProject.body)).name,
                );
              case "listWorkItems":
                return work.items(scope);
              case "createWorkItem": {
                const body = await input(routes.createWorkItem.body);
                return board.createItem(scope, {
                  ...body,
                  assigneeId: body.assigneeId ?? null,
                });
              }
              case "getWorkItem": {
                const detail = await board.detail(scope, workItemId);
                const at = (date: Date) => date.toISOString();
                return {
                  ...detail,
                  history: detail.history.map((h) => ({
                    ...h,
                    occurredAt: at(h.occurredAt),
                  })),
                  activity: detail.activity.map((a) => ({
                    ...a,
                    occurredAt: at(a.occurredAt),
                  })),
                };
              }
              case "changeStatus":
                return board.changeStatus(scope, {
                  workItemId,
                  ...(await input(routes.changeStatus.body)),
                });
              case "getBoard":
                return board.board(scope, projectId);
              case "setWipLimit":
                return board.setWipLimit(
                  scope,
                  projectId,
                  await input(routes.setWipLimit.body),
                );
              case "listLabels":
                return board.labels(scope);
              case "createLabel":
                return board.createLabel(
                  scope,
                  await input(routes.createLabel.body),
                );
              case "addComment":
              case "setItemLabels": {
                // ผลที่เก็บไว้ (status + body) ใช้ตอบทั้งคำขอแรกและการส่งซ้ำ
                const stored =
                  operationId === "addComment"
                    ? await board.addComment(scope, {
                        workItemId,
                        ...(await input(routes.addComment.body)),
                      })
                    : await board.setItemLabels(scope, {
                        workItemId,
                        ...(await input(routes.setItemLabels.body)),
                      });
                status = stored.status;
                return stored.body;
              }
              default:
                throw new Error("Missing operation");
            }
          };
          return c.json(
            route.schema.parse(await execute()),
            status as typeof route.success,
          );
        } catch (error) {
          if (error instanceof WipLimitError)
            return c.json(
              {
                error: error.message,
                code: error.code,
                column: error.column,
                limit: error.limit,
                count: error.count,
              },
              422,
            );
          if (error instanceof WorkError)
            return c.json({ error: error.message }, error.status);
          throw error;
        }
      },
    );
  }
}
