import {
  type Status,
  statuses,
  type WipLimit,
  type WipSetting,
  type WipStatus,
  type WipWarning,
  WorkError,
  diffLabels,
  initialStatus,
  isWipStatus,
  nextVersion,
  normalizeComment,
  normalizeLabelName,
  parseLabelColor,
  parseLabelIds,
  parseWipSetting,
  requireChange,
  requireManager,
  wipVerdict,
} from "@platform/domain";
import type {
  Change,
  Item,
  NewItem,
  Repository,
  Scope,
  WorkTransaction,
} from "./index.ts";

export type Label = {
  id: string;
  workspaceId: string;
  name: string;
  color: string;
};
export type LabelRef = { id: string; name: string; color: string };
export type Comment = {
  id: string;
  workspaceId: string;
  workItemId: string;
  authorId: string;
  body: string;
  /** ISO 8601: ค่าเดียวกับที่เก็บใน operation.response_body เพื่อให้ replay ตรงกับการตอบครั้งแรก */
  createdAt: string;
};
export type ItemWithLabels = Item & { labels?: LabelRef[] };
export type BoardCard = {
  id: string;
  title: string;
  assigneeId: string | null;
  version: number;
  labels: LabelRef[];
  commentCount: number;
};
export type BoardRows = {
  items: (BoardCard & { status: string })[];
  limits: { status: string; limit: number; mode: string }[];
};
type ActivityBase = {
  id: string;
  actorId: string;
  actorEmail: string;
  occurredAt: Date;
};
export type ActivityRow = ActivityBase &
  (
    | { kind: "status"; from: string; to: string }
    | { kind: "comment"; body: string }
    | { kind: "labels"; added: LabelRef[]; removed: LabelRef[] }
  );
const activityOrder = { status: 0, comment: 1, labels: 2 } as const;
/** เรียงตามเวลา แล้วชนิด (status, comment, labels) แล้ว id: ลำดับคงที่แม้เวลาเท่ากัน */
export function sortActivity(rows: readonly ActivityRow[]) {
  return [...rows].sort(
    (a, b) =>
      a.occurredAt.getTime() - b.occurredAt.getTime() ||
      activityOrder[a.kind] - activityOrder[b.kind] ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}
export type StoredResult = { status: number; body: unknown };
export type OperationKind = "comment" | "labels";
export type ItemWithWarning = Item & { wipWarning?: WipWarning };

/**
 * ส่วนของ transaction ที่ต้องใช้ตรวจ WIP การเขียนทั้งหมดต้องกรองด้วย workspace ของ scope
 * (ตามที่ repository ทำกับ WorkTransaction เดิม)
 */
export interface WipReader {
  /** ล็อกแถว project ด้วย FOR UPDATE คืน false ถ้าไม่มีใน Workspace นี้ */
  lockProject(projectId: string): Promise<boolean>;
  wipLimit(projectId: string, status: WipStatus): Promise<WipLimit | null>;
  countInStatus(projectId: string, status: Status): Promise<number>;
}
export interface BoardTransaction extends WorkTransaction, WipReader {
  /** reserve เดิมเก็บคำเตือนใน response_body ด้วย การ replay จึงได้คำเตือนเดิม */
  reserve(change: Change): Promise<ItemWithWarning | null>;
  /** เก็บ `wipWarning` ใน response_body และ outbox payload เมื่อไม่เป็น null */
  apply(
    item: Item,
    change: Change,
    version: number,
    wipWarning?: WipWarning | null,
  ): Promise<Item>;
  saveWipLimit(projectId: string, setting: WipSetting): Promise<void>;
  labels(): Promise<Label[]>;
  /** ชื่อซ้ำ (ไม่สนตัวพิมพ์) ใน Workspace: repository ตอบ 409 จาก unique index */
  addLabel(input: { name: string; color: string }): Promise<Label>;
  /** reserve ของ comment/labels: คืนผลที่เก็บไว้เมื่อซ้ำ, null เมื่อจองใหม่, 409 เมื่อ ID เดิมต่างเนื้อหา */
  reserveOperation(input: {
    kind: OperationKind;
    operationId: string;
    workItemId: string;
    payload: readonly string[];
  }): Promise<StoredResult | null>;
  addComment(
    input: { workItemId: string; body: string },
    operationId: string,
  ): Promise<Comment>;
  itemLabelIds(workItemId: string): Promise<string[]>;
  /** จำนวน label ID ที่มีอยู่จริงใน Workspace นี้ (กรองด้วย workspace_id) */
  countLabels(ids: readonly string[]): Promise<number>;
  setItemLabels(
    workItemId: string,
    change: { added: string[]; removed: string[] },
    operationId: string,
  ): Promise<string[]>;
  /** งานทั้งหมดของ Project พร้อม label และจำนวน comment (query ชุดเดียวต่อชนิด ไม่ N+1) null ถ้าไม่มี Project ใน Workspace นี้ */
  board(projectId: string): Promise<BoardRows | null>;
  labelsOf(workItemId: string): Promise<LabelRef[]>;
  /** status, comment และ label_change ของงาน (ยังไม่เรียง) */
  activity(workItemId: string): Promise<ActivityRow[]>;
}
export interface BoardRepository extends Repository {
  mine(actorId: string): Promise<ItemWithLabels[]>;
  transaction<T>(
    scope: Scope,
    run: (tx: BoardTransaction) => Promise<T>,
  ): Promise<T>;
}

/**
 * ตรวจ WIP ของคอลัมน์ปลายทางใน transaction ที่เขียนอยู่ ล็อก project ก่อนอ่านเพื่อให้การย้าย
 * การสร้างงาน และการตั้ง WIP ของ Project เดียวกันต่อคิวกัน (ลำดับล็อก work_item → project)
 * block เต็ม: throw WipLimitError (ผู้เรียก rollback) warn เกิน: คืนคำเตือน ไม่มีเพดาน: null
 */
export async function checkWip(
  tx: WipReader,
  projectId: string,
  status: Status,
): Promise<WipWarning | null> {
  if (!isWipStatus(status)) return null;
  if (!(await tx.lockProject(projectId))) throw new WorkError(404);
  const wip = await tx.wipLimit(projectId, status);
  if (!wip) return null;
  return wipVerdict(status, wip, await tx.countInStatus(projectId, status));
}

export function boardService(repo: BoardRepository) {
  function scoped<T>(
    scope: Scope,
    run: (tx: BoardTransaction, role: string) => Promise<T>,
  ) {
    return repo.transaction(scope, async (tx) => {
      const role = await tx.role(scope.actorId);
      if (!role) throw new WorkError(404);
      return run(tx, role);
    });
  }
  return {
    /** สร้างงาน: งานที่มีผู้รับผิดชอบเริ่มที่ Ready จึงตรวจ WIP ของ Ready ด้วย (design ข้อ 4) */
    createItem: (scope: Scope, input: NewItem) =>
      scoped(scope, async (tx, role) => {
        requireManager(role);
        if (!(await tx.hasProject(input.projectId))) throw new WorkError(404);
        const assigneeId = input.assigneeId ?? null;
        if (assigneeId !== null && !(await tx.role(assigneeId)))
          throw new WorkError(422);
        const status = initialStatus(assigneeId);
        const wipWarning = await checkWip(tx, input.projectId, status);
        const item = await tx.addItem({ ...input, assigneeId }, status);
        return wipWarning ? { ...item, wipWarning } : item;
      }),
    /** เปลี่ยนสถานะ: ตรวจ version แล้วตรวจ WIP ก่อน apply (design ข้อ 3) */
    changeStatus: (scope: Scope, change: Change) =>
      scoped(scope, async (tx, role): Promise<ItemWithWarning> => {
        const current = await tx.item(change.workItemId, false);
        if (!current) throw new WorkError(404);
        requireChange(role, scope.actorId, current.assigneeId);
        const replay = await tx.reserve(change);
        if (replay) return replay;
        const locked = await tx.item(change.workItemId, true);
        if (!locked) throw new WorkError(404);
        requireChange(role, scope.actorId, locked.assigneeId);
        const version = nextVersion(locked, change);
        const wipWarning = await checkWip(tx, locked.projectId, change.status);
        const item = await tx.apply(locked, change, version, wipWarning);
        return wipWarning ? { ...item, wipWarning } : item;
      }),
    /** ตั้ง แก้ หรือลบ (limit null) WIP ของ Project เฉพาะ owner/admin ไม่ใช้ operation ID */
    setWipLimit: (
      scope: Scope,
      projectId: string,
      input: {
        status: string;
        limit: number | null;
        mode?: string | undefined;
      },
    ) =>
      scoped(scope, async (tx, role) => {
        requireManager(role);
        const setting = parseWipSetting(input);
        if (!(await tx.lockProject(projectId))) throw new WorkError(404);
        await tx.saveWipLimit(projectId, setting);
        return setting;
      }),
    mine: (actorId: string) => repo.mine(actorId),
    /** บอร์ด: หกคอลัมน์ตามลำดับ `statuses` เรียงงานตาม updated_at ล่าสุดแล้ว id ที่ repository */
    board: (scope: Scope, projectId: string) =>
      scoped(scope, async (tx) => {
        const rows = await tx.board(projectId);
        if (!rows) throw new WorkError(404);
        return {
          projectId,
          columns: statuses.map((status) => {
            const limit = rows.limits.find((row) => row.status === status);
            const items = rows.items
              .filter((row) => row.status === status)
              .map(({ status: _status, ...card }) => card);
            return {
              status,
              count: items.length,
              wipLimit: limit ? { limit: limit.limit, mode: limit.mode } : null,
              items,
            };
          }),
        };
      }),
    /** รายละเอียดงาน: เพิ่ม label และ activity รวม (history เดิมคงเท่าเดิม) */
    detail: (scope: Scope, id: string) =>
      scoped(scope, async (tx) => {
        const item = await tx.item(id, false);
        if (!item) throw new WorkError(404);
        return {
          ...item,
          history: await tx.history(id),
          labels: await tx.labelsOf(id),
          activity: sortActivity(await tx.activity(id)),
        };
      }),
    labels: (scope: Scope) => scoped(scope, (tx) => tx.labels()),
    createLabel: (scope: Scope, input: { name: string; color: string }) =>
      scoped(scope, (tx, role) => {
        requireManager(role);
        return tx.addLabel({
          name: normalizeLabelName(input.name),
          color: parseLabelColor(input.color),
        });
      }),
    /** comment: สมาชิกทุกบทบาทที่อ่านงานได้ ไม่แก้ version ของงาน */
    addComment: (
      scope: Scope,
      input: { workItemId: string; operationId: string; body: string },
    ) =>
      scoped(scope, async (tx) => {
        const body = normalizeComment(input.body);
        if (!(await tx.item(input.workItemId, false))) throw new WorkError(404);
        const replay = await tx.reserveOperation({
          kind: "comment",
          operationId: input.operationId,
          workItemId: input.workItemId,
          payload: [body],
        });
        if (replay) return replay;
        const comment = await tx.addComment(
          { workItemId: input.workItemId, body },
          input.operationId,
        );
        return { status: 201, body: comment };
      }),
    /** กำหนดชุด label ทั้งชุดของงาน เฉพาะ owner/admin ไม่แก้ version ของงาน */
    setItemLabels: (
      scope: Scope,
      input: { workItemId: string; operationId: string; labelIds: string[] },
    ) =>
      scoped(scope, async (tx, role) => {
        requireManager(role);
        const labelIds = parseLabelIds(input.labelIds);
        if (!(await tx.item(input.workItemId, false))) throw new WorkError(404);
        const replay = await tx.reserveOperation({
          kind: "labels",
          operationId: input.operationId,
          workItemId: input.workItemId,
          payload: labelIds,
        });
        if (replay) return replay;
        // ล็อกงานก่อนอ่านชุดปัจจุบัน คำขอที่แข่งกันจึงไม่คำนวณจากชุดเดียวกัน
        if (!(await tx.item(input.workItemId, true))) throw new WorkError(404);
        if ((await tx.countLabels(labelIds)) !== labelIds.length)
          throw new WorkError(422);
        const change = diffLabels(
          await tx.itemLabelIds(input.workItemId),
          labelIds,
        );
        const current = await tx.setItemLabels(
          input.workItemId,
          change,
          input.operationId,
        );
        return { status: 200, body: { labelIds: current, ...change } };
      }),
  };
}
