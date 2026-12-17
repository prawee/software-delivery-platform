import {
  type Status,
  WorkError,
  requireManager,
  requireChange,
  initialStatus,
  nextVersion,
} from "@platform/domain";
export type Scope = { actorId: string; workspaceId: string };
export type Project = { id: string; workspaceId: string; name: string };
export type NewItem = {
  projectId: string;
  title: string;
  assigneeId?: string | null;
};
export type Item = Required<NewItem> & {
  id: string;
  workspaceId: string;
  version: number;
  status: string;
};
export type History = {
  actorId: string;
  operationId: string;
  fromStatus: string;
  toStatus: string;
  occurredAt: Date;
};
export type Change = {
  workItemId: string;
  operationId: string;
  expectedVersion: number;
  status: Status;
};
export interface WorkTransaction {
  role(userId: string): Promise<string | undefined>;
  projects(): Promise<Project[]>;
  hasProject(id: string): Promise<boolean>;
  addProject(name: string): Promise<Project>;
  addItem(input: Required<NewItem>, status: Status): Promise<Item>;
  items(): Promise<Item[]>;
  item(id: string, lock: boolean): Promise<Item | undefined>;
  history(id: string): Promise<History[]>;
  reserve(change: Change): Promise<Item | null>;
  apply(item: Item, change: Change, version: number): Promise<Item>;
}
export interface Repository {
  transaction<T>(
    scope: Scope,
    run: (tx: WorkTransaction) => Promise<T>,
  ): Promise<T>;
  mine(actorId: string): Promise<Item[]>;
}
export function workService(repo: Repository) {
  function scoped<T>(
    scope: Scope,
    run: (tx: WorkTransaction, role: string) => Promise<T>,
  ) {
    return repo.transaction(scope, async (tx) => {
      const role = await tx.role(scope.actorId);
      if (!role) throw new WorkError(404);
      return run(tx, role);
    });
  }
  return {
    checkMembership: (scope: Scope) => scoped(scope, async () => undefined),
    mine: (actorId: string) => repo.mine(actorId),
    projects: (scope: Scope) => scoped(scope, (tx) => tx.projects()),
    items: (scope: Scope) => scoped(scope, (tx) => tx.items()),
    createProject: (scope: Scope, name: string) =>
      scoped(scope, (tx, role) => {
        requireManager(role);
        return tx.addProject(name);
      }),
    createItem: (scope: Scope, input: NewItem) =>
      scoped(scope, async (tx, role) => {
        requireManager(role);
        if (!(await tx.hasProject(input.projectId))) throw new WorkError(404);
        const assigneeId = input.assigneeId ?? null;
        if (assigneeId !== null && !(await tx.role(assigneeId)))
          throw new WorkError(422);
        return tx.addItem({ ...input, assigneeId }, initialStatus(assigneeId));
      }),
    detail: (scope: Scope, id: string) =>
      scoped(scope, async (tx) => {
        const item = await tx.item(id, false);
        if (!item) throw new WorkError(404);
        return { ...item, history: await tx.history(id) };
      }),
    change: (scope: Scope, change: Change) =>
      scoped(scope, async (tx, role) => {
        // Check the current resource and permission even for a replay.
        const current = await tx.item(change.workItemId, false);
        if (!current) throw new WorkError(404);
        requireChange(role, scope.actorId, current.assigneeId);
        const replay = await tx.reserve(change);
        if (replay) return replay;
        const locked = await tx.item(change.workItemId, true);
        if (!locked) throw new WorkError(404);
        requireChange(role, scope.actorId, locked.assigneeId);
        return tx.apply(locked, change, nextVersion(locked, change));
      }),
  };
}
export * from "./board.ts";
