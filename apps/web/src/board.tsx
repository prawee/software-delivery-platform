import type { authClient } from "@platform/auth-client";
import { statuses, type wipModes, wipStatuses } from "@platform/domain";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, field, ok, useAction, wipWarningText } from "./common.ts";

type Auth = ReturnType<typeof authClient>;
type Body<T extends Promise<{ status: number; data: unknown }>> = Extract<
  Awaited<T>,
  { status: 200 }
>["data"];
type BoardData = Body<ReturnType<Auth["sdk"]["getBoard"]>>;
type Column = BoardData["columns"][number];
type Card = Column["items"][number];
type Labels = Body<ReturnType<Auth["sdk"]["listLabels"]>>;
type Detail = Body<ReturnType<Auth["sdk"]["getWorkItem"]>>;
type Activity = NonNullable<Detail["activity"]>[number];
type LabelRef = { id: string; name: string; color: string };

export type Notice = { tone: "warning" | "info"; text: string } | null;

function columnState(column: Column) {
  const limit = column.wipLimit;
  if (!limit) return { text: `${column.count}`, flag: "" };
  const flag =
    column.count > limit.limit
      ? "เกินเพดาน"
      : column.count === limit.limit
        ? "เต็ม"
        : "";
  return { text: `${column.count} / ${limit.limit}`, flag };
}

function LabelChip({ label }: { label: LabelRef }) {
  return (
    <span className="chip" style={{ borderColor: label.color }}>
      <i style={{ background: label.color }} aria-hidden="true" />
      {label.name}
    </span>
  );
}

export function Board({
  auth,
  workspaceId,
  projectId,
  manager,
  people,
  refreshKey,
  onChanged,
}: {
  auth: Auth;
  workspaceId: string;
  projectId: string;
  manager: boolean;
  people: Map<string, string>;
  refreshKey: number;
  onChanged: () => void;
}) {
  const [board, setBoard] = useState<BoardData | null>(null);
  const [labels, setLabels] = useState<Labels>([]);
  const [target, setTarget] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<Notice>(null);
  const [opened, setOpened] = useState("");
  const { busy, error, run } = useAction();
  // operation ID เดียวกันสำหรับการลองซ้ำของการย้ายเดิม (เครือข่ายขาดช่วง) ใช้ซ้ำได้อย่างปลอดภัย
  const pending = useRef(new Map<string, string>());
  const load = useCallback(async () => {
    const [loaded, labelList] = await Promise.all([
      auth.sdk.getBoard(workspaceId, projectId),
      auth.sdk.listLabels(workspaceId),
    ]);
    setBoard(ok(loaded));
    setLabels(ok(labelList));
  }, [auth, workspaceId, projectId]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: refreshKey สั่งโหลดบอร์ดใหม่เมื่อหน้าแม่เปลี่ยนข้อมูล
  useEffect(() => {
    void run(load);
  }, [run, load, refreshKey]);

  function move(card: Card, to: string) {
    const key = `${card.id}:${card.version}:${to}`;
    const operationId = pending.current.get(key) ?? crypto.randomUUID();
    pending.current.set(key, operationId);
    void run(async () => {
      setNotice(null);
      try {
        const result = ok(
          await auth.sdk.changeStatus(workspaceId, card.id, {
            operationId,
            expectedVersion: card.version,
            status: to as (typeof statuses)[number],
          }),
        );
        pending.current.delete(key);
        if (result.wipWarning)
          setNotice({
            tone: "warning",
            text: wipWarningText(result.wipWarning),
          });
        await load();
        onChanged();
      } catch (cause) {
        // ผลที่เซิร์ฟเวอร์ตอบแล้ว (409, 422 WIP, 403 ฯลฯ) ไม่ใช่เครือข่ายขาด: ใช้ ID เดิมต่อไม่ได้
        if (cause instanceof ApiError) {
          pending.current.delete(key);
          if (cause.status === 409 || cause.status === 422)
            await load().catch(() => undefined);
        }
        throw cause;
      }
    });
  }

  return (
    <section aria-label="บอร์ด">
      <h2>บอร์ด</h2>
      {error && <output role="alert">{error}</output>}
      {notice && <output className="warning">{notice.text}</output>}
      <div className="board">
        {board?.columns.map((column) => {
          const state = columnState(column);
          return (
            <section
              key={column.status}
              className="column"
              aria-label={`คอลัมน์ ${column.status}`}
            >
              <h3>
                {column.status}{" "}
                <span className="count" data-flag={state.flag || undefined}>
                  {state.text}
                </span>
              </h3>
              {column.wipLimit && (
                <small>
                  WIP {column.wipLimit.mode}
                  {state.flag && ` · ${state.flag}`}
                </small>
              )}
              <ul>
                {column.items.map((card) => (
                  <li key={card.id} className="card">
                    <strong>{card.title}</strong>
                    <small>
                      {card.assigneeId
                        ? (people.get(card.assigneeId) ?? card.assigneeId)
                        : "ยังไม่มอบหมาย"}
                      {card.commentCount > 0 &&
                        ` · ${card.commentCount} ความเห็น`}
                    </small>
                    {card.labels.length > 0 && (
                      <span className="chips">
                        {card.labels.map((label) => (
                          <LabelChip key={label.id} label={label} />
                        ))}
                      </span>
                    )}
                    <span className="actions">
                      <select
                        aria-label={`ย้าย ${card.title} ไปคอลัมน์`}
                        value={target[card.id] ?? ""}
                        onChange={(event) =>
                          setTarget({
                            ...target,
                            [card.id]: event.target.value,
                          })
                        }
                      >
                        <option value="">เลือกคอลัมน์ปลายทาง</option>
                        {statuses
                          .filter((status) => status !== column.status)
                          .map((status) => (
                            <option key={status} value={status}>
                              {status}
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        disabled={busy || !target[card.id]}
                        aria-label={`ย้าย ${card.title}`}
                        onClick={() => {
                          const to = target[card.id];
                          if (to) move(card, to);
                          setTarget({ ...target, [card.id]: "" });
                        }}
                      >
                        ย้าย
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        aria-label={`เปิดงาน ${card.title}`}
                        aria-expanded={opened === card.id}
                        onClick={() =>
                          setOpened(opened === card.id ? "" : card.id)
                        }
                      >
                        เปิด
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      {manager && (
        <WipForm
          auth={auth}
          workspaceId={workspaceId}
          projectId={projectId}
          board={board}
          onSaved={load}
        />
      )}
      {manager && (
        <LabelForm auth={auth} workspaceId={workspaceId} onSaved={load} />
      )}
      {opened && (
        <ItemDetail
          key={opened}
          auth={auth}
          workspaceId={workspaceId}
          itemId={opened}
          manager={manager}
          labels={labels}
          onChanged={async () => {
            await load();
            onChanged();
          }}
        />
      )}
    </section>
  );
}

function WipForm({
  auth,
  workspaceId,
  projectId,
  board,
  onSaved,
}: {
  auth: Auth;
  workspaceId: string;
  projectId: string;
  board: BoardData | null;
  onSaved: () => Promise<void>;
}) {
  const [status, setStatus] = useState<string>(wipStatuses[0]);
  const [message, setMessage] = useState("");
  const { busy, error, run } = useAction();
  const current = board?.columns.find((c) => c.status === status)?.wipLimit;
  const input = (limit: number | null, mode?: (typeof wipModes)[number]) =>
    run(async () => {
      setMessage("");
      const body = {
        status: status as (typeof wipStatuses)[number],
        limit,
        ...(mode ? { mode } : {}),
      };
      const saved = ok(
        await auth.sdk.setWipLimit(workspaceId, projectId, body),
      );
      await onSaved();
      setMessage(
        saved.limit === null
          ? `ลบเพดานของ ${saved.status} แล้ว`
          : `ตั้งเพดาน ${saved.status} เป็น ${saved.limit} (${saved.mode}) แล้ว`,
      );
    });
  return (
    <form
      aria-label="ตั้ง WIP limit"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const limit = Number(field(form, "limit"));
        const mode = field(form, "mode") as (typeof wipModes)[number];
        void input(limit, mode);
      }}
    >
      <h3>WIP limit</h3>
      <label>
        คอลัมน์
        <select
          name="status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          {wipStatuses.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <label>
        เพดานงาน
        <input
          key={`${status}:${current?.limit ?? ""}`}
          name="limit"
          type="number"
          min={1}
          max={2147483647}
          step={1}
          required
          defaultValue={current?.limit ?? ""}
        />
      </label>
      <label>
        โหมด
        <select
          key={`${status}:${current?.mode ?? ""}`}
          name="mode"
          defaultValue={current?.mode ?? "warn"}
        >
          <option value="warn">warn (เตือน)</option>
          <option value="block">block (ปฏิเสธ)</option>
        </select>
      </label>
      <span className="actions">
        <button type="submit" disabled={busy}>
          บันทึกเพดาน
        </button>
        <button
          type="button"
          className="secondary"
          disabled={busy || !current}
          onClick={() => void input(null)}
        >
          ลบเพดาน
        </button>
      </span>
      {error && <output role="alert">{error}</output>}
      {message && <output>{message}</output>}
    </form>
  );
}

function LabelForm({
  auth,
  workspaceId,
  onSaved,
}: {
  auth: Auth;
  workspaceId: string;
  onSaved: () => Promise<void>;
}) {
  const { busy, error, run } = useAction();
  return (
    <form
      aria-label="สร้าง label"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const input = {
          name: field(form, "name"),
          color: field(form, "color"),
        };
        void run(async () => {
          ok(await auth.sdk.createLabel(workspaceId, input));
          form.reset();
          await onSaved();
        });
      }}
    >
      <h3>Label ของ Workspace</h3>
      <input
        name="name"
        aria-label="ชื่อ label ใหม่"
        placeholder="ชื่อ label ใหม่"
        maxLength={50}
        required
      />
      <input
        name="color"
        type="color"
        aria-label="สี label"
        defaultValue="#086b62"
      />
      <button type="submit" disabled={busy}>
        สร้าง label
      </button>
      {error && <output role="alert">{error}</output>}
    </form>
  );
}

function describe(entry: Activity) {
  if (entry.kind === "status") return `${entry.from} → ${entry.to}`;
  if (entry.kind === "comment") return entry.body;
  const part = (prefix: string, list: LabelRef[]) =>
    list.length ? `${prefix} ${list.map((l) => l.name).join(", ")}` : "";
  return [part("เพิ่ม label", entry.added), part("ถอด label", entry.removed)]
    .filter(Boolean)
    .join(" · ");
}

export function ItemDetail({
  auth,
  workspaceId,
  itemId,
  manager,
  labels,
  onChanged,
}: {
  auth: Auth;
  workspaceId: string;
  itemId: string;
  manager: boolean;
  labels: Labels;
  onChanged: () => Promise<void> | void;
}) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const { busy, error, run } = useAction();
  const load = useCallback(async () => {
    const loaded = ok(await auth.sdk.getWorkItem(workspaceId, itemId));
    setDetail(loaded);
    setChosen((loaded.labels ?? []).map((l) => l.id));
  }, [auth, workspaceId, itemId]);
  useEffect(() => {
    void run(load);
  }, [run, load]);
  const current = (detail?.labels ?? []).map((l) => l.id);
  const unchanged =
    chosen.length === current.length &&
    chosen.every((id) => current.includes(id));
  return (
    <section aria-label="รายละเอียดงาน" className="detail">
      <h3>{detail?.title ?? "กำลังโหลด…"}</h3>
      {error && <output role="alert">{error}</output>}
      {detail && (
        <p className="meta">
          สถานะ {detail.status} · เวอร์ชัน {detail.version}
        </p>
      )}
      {detail?.labels && detail.labels.length > 0 && (
        <span className="chips">
          {detail.labels.map((label) => (
            <LabelChip key={label.id} label={label} />
          ))}
        </span>
      )}
      {manager && detail && (
        <form
          aria-label="แก้ label ของงาน"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              ok(
                await auth.sdk.setItemLabels(workspaceId, itemId, {
                  operationId: crypto.randomUUID(),
                  labelIds: chosen,
                }),
              );
              await load();
              await onChanged();
            });
          }}
        >
          <fieldset>
            <legend>Label</legend>
            {labels.length === 0 && <small>ยังไม่มี label ใน Workspace</small>}
            {labels.map((label) => (
              <label key={label.id} className="check">
                <input
                  type="checkbox"
                  checked={chosen.includes(label.id)}
                  onChange={(event) =>
                    setChosen(
                      event.target.checked
                        ? [...chosen, label.id]
                        : chosen.filter((id) => id !== label.id),
                    )
                  }
                />
                {label.name}
              </label>
            ))}
          </fieldset>
          <button type="submit" disabled={busy || unchanged}>
            บันทึก label
          </button>
        </form>
      )}
      <form
        aria-label="เพิ่มความเห็น"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const body = field(form, "body");
          void run(async () => {
            ok(
              await auth.sdk.addComment(workspaceId, itemId, {
                operationId: crypto.randomUUID(),
                body,
              }),
            );
            form.reset();
            await load();
            await onChanged();
          });
        }}
      >
        <textarea
          name="body"
          aria-label="ความเห็น"
          placeholder="เขียนความเห็น"
          maxLength={5000}
          required
        />
        <button type="submit" disabled={busy}>
          ส่งความเห็น
        </button>
      </form>
      <h4>Activity</h4>
      {detail && (detail.activity ?? []).length === 0 && (
        <output>ยังไม่มี activity</output>
      )}
      <ol aria-label="Activity" className="activity">
        {(detail?.activity ?? []).map((entry) => (
          <li key={`${entry.kind}:${entry.id}`}>
            <time dateTime={entry.occurredAt}>{entry.occurredAt}</time>
            <span>{entry.actorEmail}</span>
            <span>{describe(entry)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
