import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  integer,
  jsonb,
  primaryKey,
  boolean,
  index,
  pgSchema,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

export const platform = pgSchema("platform");

const date = (name: string) => timestamp(name, { withTimezone: true });
const common = () => ({
  id: text("id").primaryKey(),
  createdAt: date("createdAt").notNull().defaultNow(),
  updatedAt: date("updatedAt").notNull().defaultNow(),
});
export const user = platform.table("user", {
  ...common(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("emailVerified").notNull().default(false),
  image: text("image"),
});
const owner = () =>
  text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });
export const session = platform.table(
  "session",
  {
    ...common(),
    userId: owner(),
    token: text("token").notNull().unique(),
    expiresAt: date("expiresAt").notNull(),
    ipAddress: text("ipAddress"),
    activeOrganizationId: text("activeOrganizationId"),
    userAgent: text("userAgent"),
  },
  (t) => [index().on(t.userId)],
);
export const account = platform.table(
  "account",
  {
    ...common(),
    userId: owner(),
    accountId: text("accountId").notNull(),
    providerId: text("providerId").notNull(),
    password: text("password"),
    accessToken: text("accessToken"),
    refreshToken: text("refreshToken"),
    idToken: text("idToken"),
    accessTokenExpiresAt: date("accessTokenExpiresAt"),
    refreshTokenExpiresAt: date("refreshTokenExpiresAt"),
    scope: text("scope"),
  },
  (t) => [index().on(t.userId), unique().on(t.providerId, t.accountId)],
);
export const verification = platform.table(
  "verification",
  {
    ...common(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: date("expiresAt").notNull(),
  },
  (t) => [index().on(t.identifier)],
);

export const organization = platform.table("organization", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  logo: text("logo"),
  metadata: text("metadata"),
  createdAt: date("createdAt").notNull(),
});
const organizationId = () =>
  text("organizationId")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" });
export const member = platform.table(
  "member",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    userId: owner(),
    role: text("role").notNull().default("member"),
    createdAt: date("createdAt").notNull(),
  },
  (t) => [unique().on(t.organizationId, t.userId), index().on(t.userId)],
);
export const invitation = platform.table(
  "invitation",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    email: text("email").notNull(),
    role: text("role"),
    status: text("status").notNull().default("pending"),
    expiresAt: date("expiresAt").notNull(),
    createdAt: date("createdAt").notNull(),
    inviterId: text("inviterId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index().on(t.organizationId), index().on(t.email)],
);

const workspaceId = () =>
  text("workspace_id")
    .notNull()
    .references(() => organization.id);
const actor = (name: string) =>
  text(name)
    .notNull()
    .references(() => user.id);
const resource = () => ({
  id: text("id").primaryKey(),
  workspaceId: workspaceId(),
  createdBy: actor("created_by"),
  createdAt: date("created_at").notNull().defaultNow(),
});
export const project = platform.table(
  "project",
  { ...resource(), name: text("name").notNull() },
  (t) => [unique().on(t.id, t.workspaceId)],
);
export const workItem = platform.table(
  "work_item",
  {
    ...resource(),
    projectId: text("project_id").notNull(),
    title: text("title").notNull(),
    status: text("status").notNull(),
    assigneeId: text("assignee_id").references(() => user.id),
    version: integer("version").notNull().default(1),
    updatedAt: date("updated_at").notNull().defaultNow(),
  },
  (t) => [
    unique().on(t.id, t.workspaceId),
    foreignKey({
      name: "item_project_scope",
      columns: [t.projectId, t.workspaceId],
      foreignColumns: [project.id, project.workspaceId],
    }),
    check(
      "item_status",
      sql`${t.status} in ('Backlog','Ready','In Progress','Code Review','Testing','Done')`,
    ),
    check("item_version", sql`${t.version} >= 1`),
    index().on(t.workspaceId, t.assigneeId),
  ],
);
const operationKey = () => ({
  workspaceId: workspaceId(),
  actorId: actor("actor_id"),
  operationId: text("operation_id").notNull(),
});
export const transition = platform.table(
  "status_transition",
  {
    id: text("id").primaryKey(),
    ...operationKey(),
    workItemId: text("work_item_id").notNull(),
    fromStatus: text("from_status").notNull(),
    toStatus: text("to_status").notNull(),
    occurredAt: date("occurred_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "history_item_scope",
      columns: [t.workItemId, t.workspaceId],
      foreignColumns: [workItem.id, workItem.workspaceId],
    }),
    index().on(t.workItemId, t.workspaceId),
  ],
);
export const operation = platform.table(
  "operation",
  {
    ...operationKey(),
    requestHash: text("request_hash").notNull(),
    responseStatus: integer("response_status"),
    responseBody: jsonb("response_body"),
    createdAt: date("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.actorId, t.operationId] })],
);
export const outbox = platform.table("outbox_event", {
  id: text("id").primaryKey(),
  workspaceId: workspaceId(),
  type: text("type").notNull(),
  version: integer("version").notNull(),
  actorId: actor("actor_id"),
  correlationId: text("correlation_id").notNull(),
  occurredAt: date("occurred_at").notNull(),
  payload: jsonb("payload").notNull(),
  publishedAt: date("published_at"),
});
