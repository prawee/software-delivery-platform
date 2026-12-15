export class WorkspaceError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) {
    super(`Workspace: HTTP ${status} (${code})`);
    this.status = status;
    this.code = code;
  }
}

function invalid(): never {
  throw new Error("รูปแบบข้อมูล Workspace ไม่ถูกต้อง");
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}
function text(value: unknown) {
  return typeof value === "string" && value.length ? value : invalid();
}
function list<T>(data: unknown, parse: (item: unknown) => T): T[] {
  return Array.isArray(data) ? data.map(parse) : invalid();
}
function workspace(data: unknown) {
  const row = record(data);
  return { id: text(row.id), name: text(row.name), slug: text(row.slug) };
}
function member(data: unknown) {
  const row = record(data);
  return {
    id: text(row.id),
    organizationId: text(row.organizationId),
    userId: text(row.userId),
    role: text(row.role),
  };
}
function profile(data: unknown) {
  const user = record(record(data).user);
  return {
    ...member(data),
    user: { name: text(user.name), email: text(user.email) },
  };
}
function invitation(data: unknown) {
  const row = record(data);
  return {
    id: text(row.id),
    organizationId: text(row.organizationId),
    email: text(row.email),
    status: text(row.status),
    role: row.role == null ? null : text(row.role),
    expiresAt: text(row.expiresAt),
  };
}

export function workspaceClient(
  base: string,
  transport: typeof fetch,
  clear?: () => Promise<void>,
) {
  async function call(path: string, body?: object): Promise<unknown> {
    const response = await transport(
      `${base}/api/auth/organization/${path}`,
      body ? { method: "POST", body: JSON.stringify(body) } : { method: "GET" },
    );
    if (!response.ok) {
      if (response.status === 401) await clear?.();
      const error = await response.json().catch(() => null);
      throw new WorkspaceError(
        response.status,
        typeof error?.code === "string" ? error.code : "REQUEST_FAILED",
      );
    }
    return response.json();
  }
  const query = (id: string) =>
    `?organizationId=${encodeURIComponent(text(id))}`;
  return {
    async create(name: string, slug: string) {
      return workspace(await call("create", { name, slug }));
    },
    async list() {
      return list(await call("list"), workspace);
    },
    async get(id: string) {
      const row = record(await call(`get-full-organization${query(id)}`));
      return {
        ...workspace(row),
        members: list(row.members, profile),
        invitations: list(row.invitations, invitation),
      };
    },
    async getActiveMember() {
      return member(await call("get-active-member"));
    },
    async listMembers(id: string) {
      const row = record(await call(`list-members${query(id)}`));
      if (typeof row.total !== "number") invalid();
      return { members: list(row.members, profile), total: row.total };
    },
    async inviteMember(
      organizationId: string,
      email: string,
      role: "member" | "admin" = "member",
    ) {
      return invitation(
        await call("invite-member", {
          organizationId: text(organizationId),
          email,
          role,
        }),
      );
    },
    async listInvitations() {
      return list(await call("list-user-invitations"), (item) => ({
        ...invitation(item),
        organizationName: text(record(item).organizationName),
      }));
    },
    async acceptInvitation(invitationId: string) {
      const row = record(await call("accept-invitation", { invitationId }));
      return {
        invitation: invitation(row.invitation),
        member: member(row.member),
      };
    },
    async rejectInvitation(invitationId: string) {
      const row = record(await call("reject-invitation", { invitationId }));
      if (row.member !== null) invalid();
      return { invitation: invitation(row.invitation), member: null };
    },
    async removeMember(organizationId: string, memberIdOrEmail: string) {
      const row = record(
        await call("remove-member", {
          organizationId: text(organizationId),
          memberIdOrEmail,
        }),
      );
      return { member: member(row.member) };
    },
  };
}
