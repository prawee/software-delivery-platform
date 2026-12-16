import type { authClient } from "@platform/auth-client";
import { useCallback, useEffect, useState } from "react";

type Auth = ReturnType<typeof authClient>;
type Workspace = Awaited<ReturnType<Auth["workspace"]["get"]>>;
type Invitation = Awaited<
  ReturnType<Auth["workspace"]["listInvitations"]>
>[number];
type Me = { id: string; email: string };
type Result<T> =
  | { status: 200 | 201; data: T }
  | { status: 401 | 403 | 404 | 409 | 422; data: { error: string } };

const messages: Record<number, string> = {
  401: "session หมดอายุ กรุณาเข้าสู่ระบบใหม่",
  403: "บทบาทของคุณทำรายการนี้ไม่ได้",
  404: "ไม่พบข้อมูล หรือคุณไม่ได้เป็นสมาชิก Workspace นี้",
  409: "ข้อมูลถูกเปลี่ยนไปแล้ว โหลดใหม่แล้วลองอีกครั้ง",
  422: "ข้อมูลไม่ถูกต้อง",
};
function ok<T>(result: Result<T>): T {
  if (result.status === 200 || result.status === 201) return result.data;
  throw new Error(messages[result.status]);
}
function reason(error: unknown) {
  if (error && typeof error === "object" && "status" in error) {
    const status = Number(error.status);
    return messages[status] ?? `ทำรายการไม่สำเร็จ (HTTP ${status})`;
  }
  return error instanceof Error ? error.message : "ทำรายการไม่สำเร็จ";
}
function slug(name: string) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${base || "workspace"}-${crypto.randomUUID().slice(0, 6)}`;
}
function field(form: HTMLFormElement, name: string) {
  return String(new FormData(form).get(name) ?? "").trim();
}

function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = useCallback(async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(reason(cause));
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run };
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
  const { busy, error, run } = useAction();
  const load = useCallback(async () => {
    const [detail, projectList, itemList] = await Promise.all([
      auth.workspace.get(id),
      auth.sdk.listProjects(id),
      auth.sdk.listWorkItems(id),
    ]);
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
            <li key={p.id}>{p.name}</li>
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
      <section aria-label="งาน">
        <h2>งาน</h2>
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
                {opened === item.id ? "ซ่อนประวัติ" : "ดูประวัติ"}
              </button>
              {opened === item.id && (
                <History
                  auth={auth}
                  workspaceId={id}
                  itemId={item.id}
                  people={people}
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
                ok(await auth.sdk.createWorkItem(id, input));
                form.reset();
                await load();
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

function History({
  auth,
  workspaceId,
  itemId,
  people,
}: {
  auth: Auth;
  workspaceId: string;
  itemId: string;
  people: Map<string, string>;
}) {
  const [history, setHistory] = useState<
    | {
        actorId: string;
        fromStatus: string;
        toStatus: string;
        occurredAt: string;
        operationId: string;
      }[]
    | null
  >(null);
  const { error, run } = useAction();
  useEffect(() => {
    void run(async () => {
      setHistory(ok(await auth.sdk.getWorkItem(workspaceId, itemId)).history);
    });
  }, [auth, workspaceId, itemId, run]);
  if (error) return <output role="alert">{error}</output>;
  if (!history) return <output>กำลังโหลดประวัติ…</output>;
  if (!history.length) return <output>ยังไม่มีการเปลี่ยนสถานะ</output>;
  return (
    <table aria-label="ประวัติการเปลี่ยนสถานะ">
      <thead>
        <tr>
          <th>เวลา (UTC)</th>
          <th>ผู้แก้</th>
          <th>จาก</th>
          <th>เป็น</th>
        </tr>
      </thead>
      <tbody>
        {history.map((h) => (
          <tr key={h.operationId}>
            <td>
              <time dateTime={h.occurredAt}>{h.occurredAt}</time>
            </td>
            <td>{people.get(h.actorId) ?? h.actorId}</td>
            <td>{h.fromStatus}</td>
            <td>{h.toStatus}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
