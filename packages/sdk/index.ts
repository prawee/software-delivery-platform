import {
  getMe,
  type MeResult,
  routes,
  workError,
  type CreateItem,
  type CreateProject,
  type ChangeStatus,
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
    },
    workspaceId = "",
    workItemId = "",
    body?: object,
  ) {
    const path = route.path
      .replace("{workspaceId}", encodeURIComponent(workspaceId))
      .replace("{workItemId}", encodeURIComponent(workItemId));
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
    return {
      status: status as 401 | 403 | 404 | 409 | 422,
      data: workError.parse(data),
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
