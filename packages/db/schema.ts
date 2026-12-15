import {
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
