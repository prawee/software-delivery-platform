import { z } from "zod";
import { statuses, wipModes, wipStatuses } from "@platform/domain";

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
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const labelRef = z.strictObject({ id, name: z.string().min(1), color });
const labelRow = z.strictObject({
  id,
  workspaceId: id,
  name: z.string().min(1),
  color,
});
const wipLimitValue = z.strictObject({
  limit: z.number().int().min(1),
  mode: z.enum(wipModes),
});
const wipWarning = z.strictObject({
  column: z.enum(wipStatuses),
  limit: z.number().int().min(1),
  count: z.number().int().min(1),
});
const actor = { id, actorId: id, actorEmail: z.string().min(1) };
const activity = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("status"),
    ...actor,
    occurredAt: z.iso.datetime(),
    from: status,
    to: status,
  }),
  z.strictObject({
    kind: z.literal("comment"),
    ...actor,
    occurredAt: z.iso.datetime(),
    body: z.string().min(1),
  }),
  z.strictObject({
    kind: z.literal("labels"),
    ...actor,
    occurredAt: z.iso.datetime(),
    added: z.array(labelRef),
    removed: z.array(labelRef),
  }),
]);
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
  labels: z.array(labelRef).optional(),
  activity: z.array(activity).optional(),
});
const board = z.strictObject({
  projectId: id,
  columns: z.array(
    z.strictObject({
      status,
      count: z.number().int().min(0),
      wipLimit: wipLimitValue.nullable(),
      items: z.array(
        z.strictObject({
          id,
          title: label,
          assigneeId: id.nullable(),
          version,
          labels: z.array(labelRef),
          commentCount: z.number().int().min(0),
        }),
      ),
    }),
  ),
});
const wipLimitResult = z.union([
  z.strictObject({
    status: z.enum(wipStatuses),
    limit: z.number().int().min(1),
    mode: z.enum(wipModes),
  }),
  z.strictObject({ status: z.enum(wipStatuses), limit: z.null() }),
]);
const comment = z.strictObject({
  id,
  workspaceId: id,
  workItemId: id,
  authorId: id,
  body: z.string().min(1),
  createdAt: z.iso.datetime(),
});
const labelSetResult = z.strictObject({
  labelIds: z.array(id),
  added: z.array(id),
  removed: z.array(id),
});
// ข้อความอิสระจากผู้ใช้: PostgreSQL ไม่รับ U+0000 ใน text จึงปฏิเสธที่ชั้น contract (422)
const text = z.string().regex(/^[^\0]*$/);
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
export const wipLimitBody = z.strictObject({
  status: z.enum(wipStatuses),
  limit: z.number().int().min(1).max(2_147_483_647).nullable(),
  mode: z.enum(wipModes).optional(),
});
export const createLabelBody = z.strictObject({ name: text, color });
export const commentBody = z.strictObject({ operationId: id, body: text });
export const labelsBody = z.strictObject({
  operationId: id,
  labelIds: z
    .array(id)
    .max(20)
    .refine((ids) => new Set(ids).size === ids.length, "Duplicate label ID"),
});
export type CreateProject = z.input<typeof createProjectBody>;
export type CreateItem = z.input<typeof createItemBody>;
export type ChangeStatus = z.input<typeof changeBody>;
export type SetWipLimit = z.input<typeof wipLimitBody>;
export type CreateLabel = z.input<typeof createLabelBody>;
export type AddComment = z.input<typeof commentBody>;
export type SetItemLabels = z.input<typeof labelsBody>;
export const workError = z.strictObject({ error: z.string().min(1) });
// 422 ของ route ที่ตรวจ WIP (changeStatus, createWorkItem) อาจเป็นข้อผิดพลาด WIP
export const wipLimitError = z.strictObject({
  error: z.string().min(1),
  code: z.literal("WIP_LIMIT_REACHED"),
  column: z.enum(wipStatuses),
  limit: z.number().int().min(1),
  count: z.number().int().min(0),
});
export const workOrWipError = z.union([workError, wipLimitError]);
export type WorkErrorBody = z.infer<typeof workError>;
export type WipLimitErrorBody = z.infer<typeof wipLimitError>;
const workspace = "/api/v1/workspaces/{workspaceId}";
const projects = `${workspace}/projects`;
const items = `${workspace}/work-items`;
const single = `${items}/{workItemId}`;
const params = z.object({ workspaceId: id });
const itemParams = params.extend({ workItemId: id });
const projectParams = params.extend({ projectId: id });
const labels = `${workspace}/labels`;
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
    schema: item.extend({
      version: z.literal(1),
      wipWarning: wipWarning.optional(),
    }),
    errors: write,
    wip: true,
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
    schema: item.extend({ wipWarning: wipWarning.optional() }),
    errors: [...write, 409],
    wip: true,
  },
  myWork: {
    method: "get",
    path: "/api/v1/me/work-items",
    success: 200,
    schema: item.extend({ labels: z.array(labelRef).optional() }).array(),
    errors: [401],
  },
  getBoard: {
    method: "get",
    path: `${projects}/{projectId}/board`,
    params: projectParams,
    success: 200,
    schema: board,
    errors: read,
  },
  setWipLimit: {
    method: "post",
    path: `${projects}/{projectId}/wip-limits`,
    params: projectParams,
    body: wipLimitBody,
    success: 200,
    schema: wipLimitResult,
    errors: write,
  },
  listLabels: {
    method: "get",
    path: labels,
    params,
    success: 200,
    schema: labelRow.array(),
    errors: read,
  },
  createLabel: {
    method: "post",
    path: labels,
    params,
    body: createLabelBody,
    success: 201,
    schema: labelRow,
    errors: [...write, 409],
  },
  addComment: {
    method: "post",
    path: `${single}/comments`,
    params: itemParams,
    body: commentBody,
    success: 201,
    schema: comment,
    errors: [401, 404, 409, 422],
  },
  setItemLabels: {
    method: "post",
    path: `${single}/labels`,
    params: itemParams,
    body: labelsBody,
    success: 200,
    schema: labelSetResult,
    errors: [...write, 409],
  },
} as const;
