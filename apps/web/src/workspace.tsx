import type { authClient } from "@platform/auth-client";
import { useCallback, useEffect, useState } from "react";
import { Board, ItemDetail } from "./board.tsx";
import { field, ok, useAction, wipWarningText } from "./common.ts";

type Auth = ReturnType<typeof authClient>;
type Workspace = Awaited<ReturnType<Auth["workspace"]["get"]>>;
type Invitation = Awaited<
  ReturnType<Auth["workspace"]["listInvitations"]>
>[number];
type Me = { id: string; email: string };
function slug(name: string) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${base || "workspace"}-${crypto.randomUUID().slice(0, 6)}`;
}
export function Workspaces({ auth, me }: { auth: Auth; me: Me }) {
  const [workspaces, setWorkspaces] = useState<{ id: string; name: string }[]>(
    [],
  );
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [selected, setSelected] = useState("");
  const { busy, error, run } = useAction();
  const load = useCallback(async () => {
    const [list, invites] = await Promise.all([
      auth.workspace.list(),
      auth.workspace.listInvitations(),
    ]);
    setWorkspaces(list);
    setInvitations(invites);
    setSelected((current) =>
      list.some((w) => w.id === current) ? current : (list[0]?.id ?? ""),
    );
  }, [auth]);
  useEffect(() => {
    void run(load);
  }, [run, load]);
  return (
    <>
      <section aria-label="Workspace">
        <h2>Workspace</h2>
        {error && <output role="alert">{error}</output>}
        {workspaces.length > 0 && (
          <label>
            เลือก Workspace
            <select
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
            >
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const name = field(form, "name");
            void run(async () => {
              const created = await auth.workspace.create(name, slug(name));
              form.reset();
              await load();
              setSelected(created.id);
            });
          }}
        >
          <input
            name="name"
            aria-label="ชื่อ Workspace ใหม่"
            placeholder="ชื่อ Workspace ใหม่"
            required
          />
          <button type="submit" disabled={busy}>
            สร้าง Workspace
          </button>
        </form>
      </section>
      {invitations.length > 0 && (
        <section aria-label="คำเชิญของฉัน">
          <h2>คำเชิญของฉัน</h2>
          <ul>
            {invitations.map((invite) => (
              <li key={invite.id}>
                <span>{invite.organizationName}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await auth.workspace.acceptInvitation(invite.id);
                      await load();
                      setSelected(invite.organizationId);
                    })
                  }
                >
                  ตอบรับ
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await auth.workspace.rejectInvitation(invite.id);
                      await load();
                    })
                  }
                >
                  ปฏิเสธ
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {selected && (
        <WorkspaceView key={selected} auth={auth} me={me} id={selected} />
      )}
    </>
  );
}

function WorkspaceView({ auth, me, id }: { auth: Auth; me: Me; id: string }) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [items, setItems] = useState<
    {
      id: string;
      title: string;
      projectId: string;
      assigneeId: string | null;
      status: string;
    }[]
  >([]);
  const [opened, setOpened] = useState("");
  const [boardProject, setBoardProject] = useState("");
  const [labels, setLabels] = useState<
    { id: string; workspaceId: string; name: string; color: string }[]
  >([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [warning, setWarning] = useState("");
  const { busy, error, run } = useAction();
  const load = useCallback(async () => {
    const [detail, projectList, itemList, labelList] = await Promise.all([
      auth.workspace.get(id),
      auth.sdk.listProjects(id),
      auth.sdk.listWorkItems(id),
      auth.sdk.listLabels(id),
    ]);
    setLabels(ok(labelList));
    setWorkspace(detail);
    setProjects(ok(projectList));
    setItems(ok(itemList));
  }, [auth, id]);
  useEffect(() => {
    void run(load);
  }, [run, load]);
  const people = new Map(
    workspace?.members.map((m) => [m.userId, m.user.email]) ?? [],
  );
  const role = workspace?.members.find((m) => m.userId === me.id)?.role;
  const manager = role === "owner" || role === "admin";
  const pending =
    workspace?.invitations.filter((i) => i.status === "pending") ?? [];
  return (
    <>
      <section aria-label="สมาชิก">
        <h2>
          {workspace?.name ?? "…"} {role && <small>บทบาท: {role}</small>}
        </h2>
        {error && <output role="alert">{error}</output>}
        <ul>
          {workspace?.members.map((m) => (
            <li key={m.id}>
              {m.user.email} · {m.role}
            </li>
          ))}
          {pending.map((i) => (
            <li key={i.id}>{i.email} · รอตอบรับ</li>
          ))}
        </ul>
        {manager && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const email = field(form, "email");
              void run(async () => {
                await auth.workspace.inviteMember(id, email);
                form.reset();
                await load();
              });
            }}
          >
            <input
              type="email"
              name="email"
              aria-label="อีเมลที่จะเชิญ"
              placeholder="อีเมลที่จะเชิญ"
              required
            />
            <button type="submit" disabled={busy}>
              เชิญสมาชิก
            </button>
          </form>
        )}
      </section>
      <section aria-label="Project">
        <h2>Project</h2>
        <ul>
          {projects.map((p) => (
            <li key={p.id}>
              <span>{p.name}</span>
              <button
                type="button"
                className="secondary"
                aria-label={`เปิดบอร์ด ${p.name}`}
                aria-expanded={boardProject === p.id}
                onClick={() =>
                  setBoardProject(boardProject === p.id ? "" : p.id)
                }
              >
                {boardProject === p.id ? "ปิดบอร์ด" : "เปิดบอร์ด"}
              </button>
            </li>
          ))}
        </ul>
        {manager && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const name = field(form, "name");
              void run(async () => {
                ok(await auth.sdk.createProject(id, { name }));
                form.reset();
                await load();
              });
            }}
          >
            <input
              name="name"
              aria-label="ชื่อ Project ใหม่"
              placeholder="ชื่อ Project ใหม่"
              required
            />
            <button type="submit" disabled={busy}>
              สร้าง Project
            </button>
          </form>
        )}
      </section>
      {boardProject && (
        <Board
          key={boardProject}
          auth={auth}
          workspaceId={id}
          projectId={boardProject}
          manager={manager}
          people={people}
          refreshKey={refreshKey}
          onChanged={() => void run(load)}
        />
      )}
      <section aria-label="งาน">
        <h2>งาน</h2>
        {warning && <output className="warning">{warning}</output>}
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              <span>
                {item.title} · {item.status} ·{" "}
                {item.assigneeId
                  ? (people.get(item.assigneeId) ?? item.assigneeId)
                  : "ยังไม่มอบหมาย"}
              </span>
              <button
                type="button"
                className="secondary"
                onClick={() => setOpened(opened === item.id ? "" : item.id)}
              >
                {opened === item.id ? "ซ่อนรายละเอียด" : "ดูรายละเอียด"}
              </button>
              {opened === item.id && (
                <ItemDetail
                  auth={auth}
                  workspaceId={id}
                  itemId={item.id}
                  manager={manager}
                  labels={labels}
                  onChanged={async () => {
                    await load();
                    setRefreshKey((key) => key + 1);
                  }}
                />
              )}
            </li>
          ))}
        </ul>
        {manager && projects.length > 0 && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const assigneeId = field(form, "assigneeId");
              const input = {
                projectId: field(form, "projectId"),
                title: field(form, "title"),
                assigneeId: assigneeId || null,
              };
              void run(async () => {
                setWarning("");
                const created = ok(await auth.sdk.createWorkItem(id, input));
                if (created.wipWarning)
                  setWarning(wipWarningText(created.wipWarning));
                form.reset();
                await load();
                setRefreshKey((key) => key + 1);
              });
            }}
          >
            <select name="projectId" aria-label="Project ของงาน" required>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              name="title"
              aria-label="ชื่องาน"
              placeholder="ชื่องาน"
              required
            />
            <select name="assigneeId" aria-label="ผู้รับผิดชอบ" defaultValue="">
              <option value="">ยังไม่มอบหมาย</option>
              {workspace?.members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.user.email}
                </option>
              ))}
            </select>
            <button type="submit" disabled={busy}>
              สร้างงาน
            </button>
          </form>
        )}
      </section>
    </>
  );
}
