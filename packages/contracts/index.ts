import { z } from "zod";
import { statuses } from "@platform/domain";

export const getMe = {
  method: "get",
  path: "/api/v1/me",
  operationId: "getMe",
  responses: {
    200: {
      description: "ผู้ใช้ปัจจุบัน",
      content: {
        "application/json": {
          schema: z.object({ id: z.string().min(1), email: z.string().min(1) }),
        },
      },
    },
    401: {
      description: "ไม่มี session ที่ใช้งานได้",
      content: {
        "application/json": {
          schema: z.strictObject({ error: z.literal("Unauthorized") }),
        },
      },
    },
  },
} as const;
type Responses = typeof getMe.responses;
export type MeResult = {
  [S in keyof Responses]: {
    status: S;
    data: z.infer<Responses[S]["content"]["application/json"]["schema"]>;
  };
}[keyof Responses];

const id = z
  .string()
  .min(1)
  .regex(/^[^\0]+$/);
const label = id.trim().min(1);
const status = z.enum(statuses);
const version = z.number().int().positive();
const project = z.strictObject({ id, workspaceId: id, name: label });
const item = z.strictObject({
  id,
  workspaceId: id,
  projectId: id,
  title: label,
  assigneeId: id.nullable(),
  status,
  version,
});
const detail = item.extend({
  history: z.array(
    z.strictObject({
      actorId: id,
      operationId: id,
      fromStatus: status,
      toStatus: status,
      occurredAt: z.iso.datetime(),
    }),
  ),
});
export const createProjectBody = z.strictObject({ name: label });
export const createItemBody = z.strictObject({
  projectId: id,
  title: label,
  assigneeId: id.nullable().optional(),
});
export const changeBody = z.strictObject({
  operationId: id,
  expectedVersion: version.describe(
    "Send 1 for a new work item, then the latest version",
  ),
  status,
});
export type CreateProject = z.input<typeof createProjectBody>;
export type CreateItem = z.input<typeof createItemBody>;
export type ChangeStatus = z.input<typeof changeBody>;
export const workError = z.strictObject({ error: z.string().min(1) });
const workspace = "/api/v1/workspaces/{workspaceId}";
const projects = `${workspace}/projects`;
const items = `${workspace}/work-items`;
const single = `${items}/{workItemId}`;
const params = z.object({ workspaceId: id });
const itemParams = params.extend({ workItemId: id });
const read = [401, 404] as const;
const write = [401, 403, 404, 422] as const;
export const routes = {
  listProjects: {
    method: "get",
    path: projects,
    params,
    success: 200,
    schema: project.array(),
    errors: read,
  },
  createProject: {
    method: "post",
    path: projects,
    params,
    body: createProjectBody,
    success: 201,
    schema: project,
    errors: write,
  },
  listWorkItems: {
    method: "get",
    path: items,
    params,
    success: 200,
    schema: item.array(),
    errors: read,
  },
  createWorkItem: {
    method: "post",
    path: items,
    params,
    body: createItemBody,
    success: 201,
    schema: item.extend({ version: z.literal(1) }),
    errors: write,
  },
  getWorkItem: {
    method: "get",
    path: single,
    params: itemParams,
    success: 200,
    schema: detail,
    errors: read,
  },
  changeStatus: {
    method: "post",
    path: `${single}/status`,
    params: itemParams,
    body: changeBody,
    success: 200,
    schema: item,
    errors: [...write, 409],
  },
  myWork: {
    method: "get",
    path: "/api/v1/me/work-items",
    success: 200,
    schema: item.array(),
    errors: [401],
  },
} as const;
