import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { Hono } from "hono";
import { getMigrations } from "better-auth/db/migration";
import { organization } from "better-auth/plugins/organization";
import { cluster } from "../../../packages/db/test/cluster.ts";
import { mountAuth } from "../src/app.ts";

// WFI-001 temporary probe: Better Auth organization plugin against real PostgreSQL.
test("organization plugin: create, invite, accept, reject wrong email, remove", async (t) => {
  const { connectionString, migrate, sql } = cluster(t);
  migrate();
  const app = new Hono();
  const base = "http://127.0.0.1:3000",
    web = "http://127.0.0.1:5173";
  const pool = mountAuth(
    app,
    connectionString,
    randomBytes(32).toString("hex"),
    base,
    web,
    true,
  );
  const users: Record<string, string> = {};
  const call = async (
    path: string,
    body: object,
    email?: string,
    method = "POST",
  ) => {
    const headers: Record<string, string> = {
      origin: web,
      "content-type": "application/json",
    };
    if (email) headers.cookie = users[email];
    const response = await app.request(`${base}/api/auth${path}`, {
      method,
      headers,
      body: method === "POST" ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  };
  const signUp = async (name: string) => {
    const email = `${name}.${randomUUID().slice(0, 8)}@example.test`;
    const password = randomUUID();
    const response = await app.request(`${base}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { origin: web, "content-type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    });
    assert.equal(response.status, 200);
    assert.equal(
      sql(
        `select "emailVerified" from platform."user" where email = '${email}'`,
      ),
      "t",
    );
    const cookie = response.headers.get("set-cookie");
    assert.ok(cookie);
    users[email] = cookie.split(";")[0];
    return email;
  };
  const members = () =>
    sql(
      'select m."role" from platform."member" m join platform."organization" o on o.id = m."organizationId" order by m."role"',
    ).split("\n");
  try {
    const migration = await getMigrations({
      database: pool,
      plugins: [organization()],
    });
    await migration.runMigrations();
    const a = await signUp("alice");
    const b = await signUp("bob");
    const c = await signUp("carol");

    // 1. A creates a workspace.
    const created = await call(
      "/organization/create",
      { name: "Acme", slug: `acme-${randomUUID().slice(0, 8)}` },
      a,
    );
    assert.equal(created.status, 200, JSON.stringify(created.body));
    const orgId = created.body.id;
    assert.ok(orgId);
    const ownerRole = sql(
      `select role from platform."member" where "userId" = (select id from platform."user" where email = '${a}') and "organizationId" = '${orgId}'`,
    );
    assert.equal(ownerRole, "owner");
    console.log("create-organization → 200, creator role", ownerRole);

    // 2. A invites B as member.
    const invited = await call(
      "/organization/invite-member",
      { email: b, role: "member", organizationId: orgId, resend: true },
      a,
    );
    assert.equal(invited.status, 200, JSON.stringify(invited.body));
    const invitationId = invited.body.id;
    const pending = sql(
      `select count(*) from platform."invitation" where id = '${invitationId}' and status = 'pending' and email = '${b}'`,
    );
    assert.equal(pending, "1");
    console.log("invite-member → 200, invitation pending in DB");

    // 3. C (different email) cannot accept B's invitation.
    const wrong = await call(
      "/organization/accept-invitation",
      { invitationId },
      c,
    );
    assert.equal(wrong.status, 403, JSON.stringify(wrong.body));
    assert.equal(
      wrong.body.code,
      "YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION",
    );
    assert.equal(
      sql(
        `select count(*) from platform."member" where "organizationId" = '${orgId}'`,
      ),
      "1",
    );
    console.log(
      "accept-invitation by wrong email →",
      wrong.status,
      wrong.body.code ?? "",
    );

    // 4. B sees the invitation and accepts.
    const list = await call(
      "/organization/list-user-invitations",
      {},
      b,
      "GET",
    );
    assert.equal(list.status, 200, JSON.stringify(list.body));
    assert.ok(list.body.some((i: { id: string }) => i.id === invitationId));
    const accepted = await call(
      "/organization/accept-invitation",
      { invitationId },
      b,
    );
    assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
    assert.equal(accepted.body.invitation.status, "accepted");
    assert.equal(
      accepted.body.member.userId,
      sql(`select id from platform."user" where email = '${b}'`),
    );
    assert.deepEqual(members(), ["member", "owner"]);
    assert.equal(
      sql(
        `select status from platform."invitation" where id = '${invitationId}'`,
      ),
      "accepted",
    );
    console.log("accept-invitation by B → 200, members", members().join(","));

    // 5. A removes B; B's session stays valid but membership is gone.
    const removed = await call(
      "/organization/remove-member",
      {
        organizationId: orgId,
        memberIdOrEmail: accepted.body.member.id,
      },
      a,
    );
    assert.equal(removed.status, 200, JSON.stringify(removed.body));
    assert.deepEqual(members(), ["owner"]);
    const stillSignedIn = await call("/get-session", {}, b, "GET");
    assert.equal(stillSignedIn.status, 200);
    assert.ok(stillSignedIn.body.user);
    console.log(
      "remove-member → 200, members",
      members().join(","),
      "; B session still valid",
    );

    // 6. Re-invite then reject.
    const again = await call(
      "/organization/invite-member",
      { email: b, role: "member", organizationId: orgId, resend: true },
      a,
    );
    assert.equal(again.status, 200, JSON.stringify(again.body));
    const rejected = await call(
      "/organization/reject-invitation",
      { invitationId: again.body.id },
      b,
    );
    assert.equal(rejected.status, 200, JSON.stringify(rejected.body));
    assert.equal(
      sql(
        `select status from platform."invitation" where id = '${again.body.id}'`,
      ),
      "rejected",
    );
    assert.deepEqual(members(), ["owner"]);
    console.log("reject-invitation → 200, invitation rejected, no member");

    // 7. Tables created by the plugin.
    console.log(
      "tables:",
      sql(
        "select tablename from pg_tables where schemaname = 'platform' order by tablename",
      ).replace(/\n/g, ", "),
    );
    console.log(
      "session.activeOrganizationId column:",
      sql(
        `select count(*) from information_schema.columns where table_schema = 'platform' and table_name = 'session' and column_name = 'activeOrganizationId'`,
      ),
    );
  } finally {
    await pool.end();
  }
});
