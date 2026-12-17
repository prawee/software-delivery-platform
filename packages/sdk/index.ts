import {
  getMe,
  type MeResult,
  routes,
  workError,
  workOrWipError,
  type AddComment,
  type ChangeStatus,
  type CreateItem,
  type CreateLabel,
  type CreateProject,
  type SetItemLabels,
  type SetWipLimit,
} from "@platform/contracts";

export function createSdk(url: string, transport: typeof fetch = fetch) {
  const base = url.replace(/\/+$/, "");
  async function send<T, S extends 200 | 201>(
    route: {
      path: string;
      method: string;
      schema: { parse: (value: unknown) => T };
      success: S;
      errors: readonly number[];
      wip?: true;
    },
    workspaceId = "",
    workItemId = "",
    body?: object,
    projectId = "",
  ) {
    const path = route.path
      .replace("{workspaceId}", encodeURIComponent(workspaceId))
      .replace("{workItemId}", encodeURIComponent(workItemId))
      .replace("{projectId}", encodeURIComponent(projectId));
    const response = await transport(base + path, {
      method: route.method.toUpperCase(),
      ...(body
        ? {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    });
    const { status } = response;
    if (
      !/^application\/json(?:;|$)/i.test(
        response.headers.get("content-type") ?? "",
      )
    )
      throw new Error("Expected application/json");
    const data: unknown = await response.json();
    if (status === route.success)
      return { status: route.success, data: route.schema.parse(data) } as const;
    if (!route.errors.includes(status)) throw new Error(`HTTP ${status}`);
    // 422 ของ route ที่ตรวจ WIP (changeStatus, createWorkItem) อาจเป็น WIP_LIMIT_REACHED
    // route อื่นยังรับเฉพาะ workError (strict) ตามเดิม
    return {
      status: status as 401 | 403 | 404 | 409 | 422,
      data: (route.wip && status === 422 ? workOrWipError : workError).parse(
        data,
      ),
    } as const;
  }
  return {
    listProjects: (workspaceId: string) =>
      send(routes.listProjects, workspaceId),
    createProject: (workspaceId: string, input: CreateProject) =>
      send(
        routes.createProject,
        workspaceId,
        "",
        routes.createProject.body.parse(input),
      ),
    listWorkItems: (workspaceId: string) =>
      send(routes.listWorkItems, workspaceId),
    createWorkItem: (workspaceId: string, input: CreateItem) =>
      send(
        routes.createWorkItem,
        workspaceId,
        "",
        routes.createWorkItem.body.parse(input),
      ),
    getWorkItem: (workspaceId: string, id: string) =>
      send(routes.getWorkItem, workspaceId, id),
    changeStatus: (workspaceId: string, id: string, input: ChangeStatus) =>
      send(
        routes.changeStatus,
        workspaceId,
        id,
        routes.changeStatus.body.parse(input),
      ),
    myWork: () => send(routes.myWork),
    getBoard: (workspaceId: string, projectId: string) =>
      send(routes.getBoard, workspaceId, "", undefined, projectId),
    setWipLimit: (workspaceId: string, projectId: string, input: SetWipLimit) =>
      send(
        routes.setWipLimit,
        workspaceId,
        "",
        routes.setWipLimit.body.parse(input),
        projectId,
      ),
    listLabels: (workspaceId: string) => send(routes.listLabels, workspaceId),
    createLabel: (workspaceId: string, input: CreateLabel) =>
      send(
        routes.createLabel,
        workspaceId,
        "",
        routes.createLabel.body.parse(input),
      ),
    setItemLabels: (workspaceId: string, id: string, input: SetItemLabels) =>
      send(
        routes.setItemLabels,
        workspaceId,
        id,
        routes.setItemLabels.body.parse(input),
      ),
    addComment: (workspaceId: string, id: string, input: AddComment) =>
      send(
        routes.addComment,
        workspaceId,
        id,
        routes.addComment.body.parse(input),
      ),
    async getMe(): Promise<MeResult> {
      const response = await transport(base + getMe.path, {
        method: getMe.method.toUpperCase(),
      });
      const { status } = response;
      if (status !== 200 && status !== 401)
        throw new Error(`GET ${getMe.path}: HTTP ${status}`);
      if (
        !/^application\/json(?:;|$)/i.test(
          response.headers.get("content-type") ?? "",
        )
      )
        throw new Error("Expected application/json");
      const data: unknown = await response.json();
      const schemas = getMe.responses;
      if (status === 401)
        return {
          status,
          data: schemas[401].content["application/json"].schema.parse(data),
        };
      return {
        status,
        data: schemas[200].content["application/json"].schema.parse(data),
      };
    },
  };
}
