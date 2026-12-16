import { createHash, randomUUID } from "node:crypto";
import type { Repository, Item } from "@platform/application";
import { WorkError } from "@platform/domain";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import {
  member,
  operation,
  outbox,
  project,
  transition,
  workItem,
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
export function repository(pool: Pool): Repository {
  const db = drizzle(pool);
  return {
    async mine(actorId) {
      return db
        .select(fields)
        .from(workItem)
        .innerJoin(
          member,
          and(
            eq(member.organizationId, workItem.workspaceId),
            eq(member.userId, actorId),
          ),
        )
        .where(eq(workItem.assigneeId, actorId));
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
      return db.transaction((tx) =>
        run({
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
            const requestHash = createHash("sha256")
              .update(JSON.stringify([workItemId, status, expectedVersion]))
              .digest("hex");
            const rows = await tx
              .insert(operation)
              .values({ workspaceId, actorId, operationId, requestHash })
              .onConflictDoNothing()
              .returning({ id: operation.operationId });
            if (rows.length) return null;
            const [prior] = await tx
              .select()
              .from(operation)
              .where(key(operationId));
            if (!prior || prior.requestHash !== requestHash)
              throw new WorkError(409);
            if (prior.responseStatus !== 200 || !prior.responseBody)
              throw new Error("Incomplete operation");
            return prior.responseBody as Item;
          },
          async apply(item, { operationId, status }, version) {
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
            };
            await tx
              .insert(transition)
              .values({
                id: randomUUID(),
                workspaceId,
                actorId,
                operationId,
                workItemId: item.id,
                fromStatus: item.status,
                toStatus: status,
                occurredAt,
              });
            await tx
              .insert(outbox)
              .values({
                id: randomUUID(),
                workspaceId,
                actorId,
                correlationId: operationId,
                occurredAt,
                type: "work_item.status_changed",
                version: 1,
                payload,
              });
            await tx
              .update(operation)
              .set({ responseStatus: 200, responseBody: result })
              .where(key(operationId));
            return result;
          },
        }),
      );
    },
  };
}
