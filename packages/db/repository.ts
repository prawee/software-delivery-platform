import { createHash, randomUUID } from "node:crypto";
import type {
  ActivityRow,
  BoardRepository,
  Item,
  ItemWithLabels,
  LabelRef,
} from "@platform/application";
import { WorkError, type WipSetting, type WipStatus } from "@platform/domain";
import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import {
  comment,
  label,
  labelChange,
  member,
  operation,
  outbox,
  project,
  transition,
  user,
  wipLimit,
  workItem,
  workItemLabel,
} from "./schema.ts";

const projectFields = {
  id: project.id,
  workspaceId: project.workspaceId,
  name: project.name,
};
const fields = {
  id: workItem.id,
  workspaceId: workItem.workspaceId,
  projectId: workItem.projectId,
  title: workItem.title,
  assigneeId: workItem.assigneeId,
  status: workItem.status,
  version: workItem.version,
};
function inserted<T>(rows: T[]): T {
  if (!rows[0]) throw new Error("Missing write result");
  return rows[0];
}
const labelFields = {
  id: label.id,
  name: label.name,
  color: label.color,
};
const requestHash = (parts: readonly (string | number)[]) =>
  createHash("sha256").update(JSON.stringify(parts)).digest("hex");
export function repository(pool: Pool): BoardRepository {
  const db = drizzle(pool);
  return {
    // งานของผู้ใช้เฉพาะ Workspace ที่ยังเป็นสมาชิก พร้อม label ใน query เดียว
    // (join label กรอง workspace_id ทั้งสองฝั่ง ไม่ข้าม Workspace และไม่ N+1)
    async mine(actorId) {
      const rows = await db
        .select({
          ...fields,
          labelId: label.id,
          labelName: label.name,
          labelColor: label.color,
        })
        .from(workItem)
        .innerJoin(
          member,
          and(
            eq(member.organizationId, workItem.workspaceId),
            eq(member.userId, actorId),
          ),
        )
        .leftJoin(
          workItemLabel,
          and(
            eq(workItemLabel.workItemId, workItem.id),
            eq(workItemLabel.workspaceId, workItem.workspaceId),
          ),
        )
        .leftJoin(
          label,
          and(
            eq(label.id, workItemLabel.labelId),
            eq(label.workspaceId, workItem.workspaceId),
          ),
        )
        .where(eq(workItem.assigneeId, actorId))
        .orderBy(workItem.id, label.name, label.id);
      const byId = new Map<string, Item & { labels: LabelRef[] }>();
      for (const { labelId, labelName, labelColor, ...item } of rows) {
        let entry = byId.get(item.id);
        if (!entry) {
          entry = { ...item, labels: [] };
          byId.set(item.id, entry);
        }
        if (labelId && labelName !== null && labelColor !== null)
          entry.labels.push({
            id: labelId,
            name: labelName,
            color: labelColor,
          });
      }
      // งานที่ไม่มี label ไม่ส่ง field `labels` (optional ใน contract) body จึงเท่า Sprint 1
      return [...byId.values()].map(
        ({ labels, ...item }): ItemWithLabels =>
          labels.length ? { ...item, labels } : item,
      );
    },
    transaction({ actorId, workspaceId }, run) {
      const scopedItem = (id: string) =>
        and(eq(workItem.workspaceId, workspaceId), eq(workItem.id, id));
      const key = (id: string) =>
        and(
          eq(operation.workspaceId, workspaceId),
          eq(operation.actorId, actorId),
          eq(operation.operationId, id),
        );
      const resource = () => ({
        id: randomUUID(),
        workspaceId,
        createdBy: actorId,
      });
      return db.transaction((tx) => {
        // จองแถว operation: null เมื่อจองใหม่ ผลที่เก็บไว้เมื่อซ้ำ 409 เมื่อ ID เดิมต่างเนื้อหา
        async function reserveRow(operationId: string, hash: string) {
          const rows = await tx
            .insert(operation)
            .values({ workspaceId, actorId, operationId, requestHash: hash })
            .onConflictDoNothing()
            .returning({ id: operation.operationId });
          if (rows.length) return null;
          const [prior] = await tx
            .select()
            .from(operation)
            .where(key(operationId));
          if (!prior || prior.requestHash !== hash) throw new WorkError(409);
          if (prior.responseStatus === null || !prior.responseBody)
            throw new Error("Incomplete operation");
          return { status: prior.responseStatus, body: prior.responseBody };
        }
        const finish = (operationId: string, status: number, body: object) =>
          tx
            .update(operation)
            .set({ responseStatus: status, responseBody: body })
            .where(key(operationId));
        const inProject = (projectId: string) =>
          and(eq(project.workspaceId, workspaceId), eq(project.id, projectId));
        return run({
          async role(userId) {
            // Prevent concurrent removal or role changes until authorization and writes finish.
            const [row] = await tx
              .select({ role: member.role })
              .from(member)
              .where(
                and(
                  eq(member.organizationId, workspaceId),
                  eq(member.userId, userId),
                ),
              )
              .for("share");
            return row?.role;
          },
          async projects() {
            return tx
              .select(projectFields)
              .from(project)
              .where(eq(project.workspaceId, workspaceId));
          },
          async hasProject(id) {
            return (
              (
                await tx
                  .select({ id: project.id })
                  .from(project)
                  .where(
                    and(
                      eq(project.id, id),
                      eq(project.workspaceId, workspaceId),
                    ),
                  )
              ).length === 1
            );
          },
          async addProject(name) {
            return inserted(
              await tx
                .insert(project)
                .values({ ...resource(), name })
                .returning(projectFields),
            );
          },
          async addItem(input, status) {
            return inserted(
              await tx
                .insert(workItem)
                .values({ ...resource(), ...input, status })
                .returning(fields),
            );
          },
          async items() {
            return tx
              .select(fields)
              .from(workItem)
              .where(eq(workItem.workspaceId, workspaceId));
          },
          async item(id, lock) {
            const query = tx
              .select(fields)
              .from(workItem)
              .where(scopedItem(id));
            return (await (lock ? query.for("update") : query))[0];
          },
          async history(id) {
            return tx
              .select({
                actorId: transition.actorId,
                operationId: transition.operationId,
                fromStatus: transition.fromStatus,
                toStatus: transition.toStatus,
                occurredAt: transition.occurredAt,
              })
              .from(transition)
              .where(
                and(
                  eq(transition.workspaceId, workspaceId),
                  eq(transition.workItemId, id),
                ),
              )
              .orderBy(transition.occurredAt);
          },
          async reserve({ workItemId, operationId, status, expectedVersion }) {
            // สูตร hash ของ status คงเดิมจาก Sprint 1 เพื่อให้แถว operation เดิม replay ได้เหมือนเดิม
            const hash = requestHash([workItemId, status, expectedVersion]);
            const prior = await reserveRow(operationId, hash);
            if (!prior) return null;
            if (prior.status !== 200) throw new Error("Incomplete operation");
            return prior.body as Item;
          },
          async reserveOperation({ kind, operationId, workItemId, payload }) {
            const hash = requestHash([kind, workItemId, ...payload]);
            return reserveRow(operationId, hash);
          },
          async apply(item, { operationId, status }, version, wipWarning) {
            const occurredAt = new Date();
            const result = inserted(
              await tx
                .update(workItem)
                .set({ status, version, updatedAt: occurredAt })
                .where(scopedItem(item.id))
                .returning(fields),
            );
            const payload = {
              workItemId: item.id,
              fromStatus: item.status,
              toStatus: status,
              version,
              ...(wipWarning ? { wipWarning } : {}),
            };
            await tx.insert(transition).values({
              id: randomUUID(),
              workspaceId,
              actorId,
              operationId,
              workItemId: item.id,
              fromStatus: item.status,
              toStatus: status,
              occurredAt,
            });
            await tx.insert(outbox).values({
              id: randomUUID(),
              workspaceId,
              actorId,
              correlationId: operationId,
              occurredAt,
              type: "work_item.status_changed",
              version: 1,
              payload,
            });
            // เก็บคำเตือนไว้กับผลที่ตอบ การส่งซ้ำจึงได้คำเตือนเดิม
            await finish(
              operationId,
              200,
              wipWarning ? { ...result, wipWarning } : result,
            );
            return result;
          },
          async lockProject(projectId) {
            const rows = await tx
              .select({ id: project.id })
              .from(project)
              .where(inProject(projectId))
              .for("update");
            return rows.length === 1;
          },
          async wipLimit(projectId, status) {
            const [row] = await tx
              .select({ limit: wipLimit.limit, mode: wipLimit.mode })
              .from(wipLimit)
              .where(
                and(
                  eq(wipLimit.workspaceId, workspaceId),
                  eq(wipLimit.projectId, projectId),
                  eq(wipLimit.status, status),
                ),
              );
            return row
              ? { limit: row.limit, mode: row.mode as "warn" | "block" }
              : null;
          },
          async countInStatus(projectId, status) {
            const [row] = await tx
              .select({ n: count() })
              .from(workItem)
              .where(
                and(
                  eq(workItem.workspaceId, workspaceId),
                  eq(workItem.projectId, projectId),
                  eq(workItem.status, status),
                ),
              );
            return row?.n ?? 0;
          },
          async saveWipLimit(projectId, setting: WipSetting) {
            const where = and(
              eq(wipLimit.workspaceId, workspaceId),
              eq(wipLimit.projectId, projectId),
              eq(wipLimit.status, setting.status),
            );
            if (setting.limit === null) {
              await tx.delete(wipLimit).where(where);
              return;
            }
            const values = {
              limit: setting.limit,
              mode: setting.mode,
              updatedBy: actorId,
              updatedAt: new Date(),
            };
            await tx
              .insert(wipLimit)
              .values({
                workspaceId,
                projectId,
                status: setting.status as WipStatus,
                ...values,
              })
              .onConflictDoUpdate({
                target: [wipLimit.projectId, wipLimit.status],
                set: values,
              });
          },
          async labels() {
            return tx
              .select({ ...labelFields, workspaceId: label.workspaceId })
              .from(label)
              .where(eq(label.workspaceId, workspaceId))
              .orderBy(asc(label.name), asc(label.id));
          },
          async addLabel({ name, color }) {
            // unique index (workspace_id, lower(name)): ชื่อซ้ำไม่สนตัวพิมพ์ได้ 409
            const rows = await tx
              .insert(label)
              .values({ ...resource(), name, color })
              .onConflictDoNothing()
              .returning({ ...labelFields, workspaceId: label.workspaceId });
            if (!rows[0]) throw new WorkError(409);
            return rows[0];
          },
          async addComment({ workItemId, body }, operationId) {
            const createdAt = new Date();
            const row = inserted(
              await tx
                .insert(comment)
                .values({
                  id: randomUUID(),
                  workspaceId,
                  workItemId,
                  authorId: actorId,
                  body,
                  createdAt,
                })
                .returning({
                  id: comment.id,
                  workspaceId: comment.workspaceId,
                  workItemId: comment.workItemId,
                  authorId: comment.authorId,
                  body: comment.body,
                }),
            );
            const result = { ...row, createdAt: createdAt.toISOString() };
            await tx.insert(outbox).values({
              id: randomUUID(),
              workspaceId,
              actorId,
              correlationId: operationId,
              occurredAt: createdAt,
              type: "comment.created",
              version: 1,
              payload: { commentId: row.id, workItemId },
            });
            await finish(operationId, 201, result);
            return result;
          },
          async itemLabelIds(workItemId) {
            const rows = await tx
              .select({ id: workItemLabel.labelId })
              .from(workItemLabel)
              .where(
                and(
                  eq(workItemLabel.workspaceId, workspaceId),
                  eq(workItemLabel.workItemId, workItemId),
                ),
              );
            return rows.map((row) => row.id);
          },
          async countLabels(ids) {
            if (!ids.length) return 0;
            const [row] = await tx
              .select({ n: count() })
              .from(label)
              .where(
                and(
                  eq(label.workspaceId, workspaceId),
                  inArray(label.id, [...ids]),
                ),
              );
            return row?.n ?? 0;
          },
          async setItemLabels(workItemId, { added, removed }, operationId) {
            const occurredAt = new Date();
            if (removed.length)
              await tx
                .delete(workItemLabel)
                .where(
                  and(
                    eq(workItemLabel.workspaceId, workspaceId),
                    eq(workItemLabel.workItemId, workItemId),
                    inArray(workItemLabel.labelId, removed),
                  ),
                );
            if (added.length)
              await tx.insert(workItemLabel).values(
                added.map((labelId) => ({
                  workspaceId,
                  workItemId,
                  labelId,
                })),
              );
            await tx.insert(labelChange).values({
              id: randomUUID(),
              workspaceId,
              workItemId,
              actorId,
              added,
              removed,
              operationId,
              occurredAt,
            });
            await tx.insert(outbox).values({
              id: randomUUID(),
              workspaceId,
              actorId,
              correlationId: operationId,
              occurredAt,
              type: "work_item.labels_changed",
              version: 1,
              payload: { workItemId, added, removed },
            });
            const current = (
              await tx
                .select({ id: workItemLabel.labelId })
                .from(workItemLabel)
                .where(
                  and(
                    eq(workItemLabel.workspaceId, workspaceId),
                    eq(workItemLabel.workItemId, workItemId),
                  ),
                )
            )
              .map((row) => row.id)
              .sort();
            await finish(operationId, 200, {
              labelIds: current,
              added,
              removed,
            });
            return current;
          },
          async board(projectId) {
            const [exists] = await tx
              .select({ id: project.id })
              .from(project)
              .where(inProject(projectId));
            if (!exists) return null;
            const rows = await tx
              .select({
                id: workItem.id,
                title: workItem.title,
                assigneeId: workItem.assigneeId,
                version: workItem.version,
                status: workItem.status,
              })
              .from(workItem)
              .where(
                and(
                  eq(workItem.workspaceId, workspaceId),
                  eq(workItem.projectId, projectId),
                ),
              )
              .orderBy(desc(workItem.updatedAt), asc(workItem.id));
            const labelRows = await tx
              .select({ workItemId: workItemLabel.workItemId, ...labelFields })
              .from(workItemLabel)
              .innerJoin(
                workItem,
                and(
                  eq(workItem.id, workItemLabel.workItemId),
                  eq(workItem.workspaceId, workItemLabel.workspaceId),
                ),
              )
              .innerJoin(
                label,
                and(
                  eq(label.id, workItemLabel.labelId),
                  eq(label.workspaceId, workItemLabel.workspaceId),
                ),
              )
              .where(
                and(
                  eq(workItem.workspaceId, workspaceId),
                  eq(workItem.projectId, projectId),
                ),
              )
              .orderBy(asc(label.name), asc(label.id));
            const counts = await tx
              .select({ workItemId: comment.workItemId, n: count() })
              .from(comment)
              .innerJoin(
                workItem,
                and(
                  eq(workItem.id, comment.workItemId),
                  eq(workItem.workspaceId, comment.workspaceId),
                ),
              )
              .where(
                and(
                  eq(workItem.workspaceId, workspaceId),
                  eq(workItem.projectId, projectId),
                ),
              )
              .groupBy(comment.workItemId);
            const labelsByItem = new Map<string, LabelRef[]>();
            for (const { workItemId, ...ref } of labelRows)
              labelsByItem.set(workItemId, [
                ...(labelsByItem.get(workItemId) ?? []),
                ref,
              ]);
            const commentCounts = new Map(
              counts.map((row) => [row.workItemId, row.n]),
            );
            const limits = await tx
              .select({
                status: wipLimit.status,
                limit: wipLimit.limit,
                mode: wipLimit.mode,
              })
              .from(wipLimit)
              .where(
                and(
                  eq(wipLimit.workspaceId, workspaceId),
                  eq(wipLimit.projectId, projectId),
                ),
              );
            return {
              items: rows.map((row) => ({
                ...row,
                labels: labelsByItem.get(row.id) ?? [],
                commentCount: commentCounts.get(row.id) ?? 0,
              })),
              limits,
            };
          },
          async labelsOf(workItemId) {
            return tx
              .select(labelFields)
              .from(workItemLabel)
              .innerJoin(
                label,
                and(
                  eq(label.id, workItemLabel.labelId),
                  eq(label.workspaceId, workItemLabel.workspaceId),
                ),
              )
              .where(
                and(
                  eq(workItemLabel.workspaceId, workspaceId),
                  eq(workItemLabel.workItemId, workItemId),
                ),
              )
              .orderBy(asc(label.name), asc(label.id));
          },
          async activity(workItemId) {
            const statusRows = await tx
              .select({
                id: transition.id,
                actorId: transition.actorId,
                actorEmail: user.email,
                occurredAt: transition.occurredAt,
                from: transition.fromStatus,
                to: transition.toStatus,
              })
              .from(transition)
              .innerJoin(user, eq(user.id, transition.actorId))
              .where(
                and(
                  eq(transition.workspaceId, workspaceId),
                  eq(transition.workItemId, workItemId),
                ),
              );
            const commentRows = await tx
              .select({
                id: comment.id,
                actorId: comment.authorId,
                actorEmail: user.email,
                occurredAt: comment.createdAt,
                body: comment.body,
              })
              .from(comment)
              .innerJoin(user, eq(user.id, comment.authorId))
              .where(
                and(
                  eq(comment.workspaceId, workspaceId),
                  eq(comment.workItemId, workItemId),
                ),
              );
            const changeRows = await tx
              .select({
                id: labelChange.id,
                actorId: labelChange.actorId,
                actorEmail: user.email,
                occurredAt: labelChange.occurredAt,
                added: labelChange.added,
                removed: labelChange.removed,
              })
              .from(labelChange)
              .innerJoin(user, eq(user.id, labelChange.actorId))
              .where(
                and(
                  eq(labelChange.workspaceId, workspaceId),
                  eq(labelChange.workItemId, workItemId),
                ),
              );
            const ids = [
              ...new Set(changeRows.flatMap((r) => [...r.added, ...r.removed])),
            ];
            const known = ids.length
              ? await tx
                  .select(labelFields)
                  .from(label)
                  .where(
                    and(
                      eq(label.workspaceId, workspaceId),
                      inArray(label.id, ids),
                    ),
                  )
              : [];
            const byId = new Map(known.map((row) => [row.id, row]));
            const refs = (list: string[]) =>
              list.flatMap((id) => {
                const ref = byId.get(id);
                return ref ? [ref] : [];
              });
            const rows: ActivityRow[] = [
              ...statusRows.map((r) => ({ kind: "status" as const, ...r })),
              ...commentRows.map((r) => ({ kind: "comment" as const, ...r })),
              ...changeRows.map(({ added, removed, ...r }) => ({
                kind: "labels" as const,
                ...r,
                added: refs(added),
                removed: refs(removed),
              })),
            ];
            return rows;
          },
        });
      });
    },
  };
}
