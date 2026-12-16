import type { OpenAPIHono } from "@hono/zod-openapi";
import type { Pool } from "pg";
import type { z } from "zod";
import { workService } from "@platform/application";
import { repository } from "@platform/db";
import { WorkError } from "@platform/domain";
import { routes, workError } from "@platform/contracts";

const json = (schema: z.ZodType) => ({ "application/json": { schema } });
export function mountWork(
  api: OpenAPIHono,
  pool: Pool,
  userId: (headers: Headers) => Promise<string | undefined>,
) {
  const work = workService(repository(pool));
  for (const [operationId, route] of Object.entries(routes)) {
    const errors = Object.fromEntries(
      route.errors.map((code) => [
        code,
        { description: `HTTP ${code}`, content: json(workError) },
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
          const scope = { workspaceId, actorId };
          if (
            "params" in route &&
            !route.params.safeParse({ workspaceId, workItemId }).success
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
          const execute = async () => {
            switch (operationId) {
              case "myWork":
                return work.mine(actorId);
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
                return work.createItem(scope, {
                  ...body,
                  assigneeId: body.assigneeId ?? null,
                });
              }
              case "getWorkItem": {
                const detail = await work.detail(scope, workItemId);
                return {
                  ...detail,
                  history: detail.history.map((h) => ({
                    ...h,
                    occurredAt: h.occurredAt.toISOString(),
                  })),
                };
              }
              case "changeStatus":
                return work.change(scope, {
                  workItemId,
                  ...(await input(routes.changeStatus.body)),
                });
              default:
                throw new Error("Missing operation");
            }
          };
          return c.json(route.schema.parse(await execute()), route.success);
        } catch (error) {
          if (error instanceof WorkError)
            return c.json({ error: error.message }, error.status);
          throw error;
        }
      },
    );
  }
}
