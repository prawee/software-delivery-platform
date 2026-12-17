import { statuses, type Status } from "@platform/domain";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Button,
  Dimensions,
  type HostInstance,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { mobileClient } from "./session";

type Auth = ReturnType<typeof mobileClient>;
type Label = { id: string; name: string; color: string };
type Item = {
  id: string;
  workspaceId: string;
  title: string;
  status: Status;
  version: number;
  labels?: Label[] | undefined;
};
type Detail = Awaited<ReturnType<Auth["sdk"]["getWorkItem"]>>;
type DetailData = Extract<Detail, { status: 200 }>["data"];
type Warning = { column: string; limit: number; count: number };

const messages: Record<number, string> = {
  401: "session หมดอายุ กรุณาเข้าสู่ระบบใหม่",
  403: "คุณเปลี่ยนสถานะงานนี้ไม่ได้",
  404: "ไม่พบงาน หรือคุณไม่ได้เป็นสมาชิกแล้ว",
  409: "งานถูกเปลี่ยนไปแล้ว โหลดใหม่แล้วลองอีกครั้ง",
  422: "สถานะไม่ถูกต้อง",
};

class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// ผลที่ไม่ใช่ 200/201 → ApiError; 422 WIP_LIMIT_REACHED ได้ข้อความของคอลัมน์และบอกว่างานอยู่ที่เดิม
function fail(result: {
  status: number;
  data: { error: string; code?: string } & Partial<Warning>;
}): never {
  const { status, data } = result;
  if (
    status === 422 &&
    data.code === "WIP_LIMIT_REACHED" &&
    data.column !== undefined &&
    data.limit !== undefined &&
    data.count !== undefined
  )
    throw new ApiError(422, wipRefusal(data.column, data.count, data.limit));
  throw new ApiError(status, messages[status] ?? `ทำรายการไม่สำเร็จ (${status})`);
}

export function wipRefusal(column: string, count: number, limit: number) {
  return `คอลัมน์ ${column} เต็ม (${count} / ${limit}) ไม่สามารถเพิ่มงานได้ งานยังอยู่ที่เดิม`;
}

export function wipWarningText(warning: Warning) {
  return `คำเตือน: คอลัมน์ ${warning.column} มี ${warning.count} งาน เกินเพดาน ${warning.limit}`;
}

// RFC 4122 v4 without native crypto: an operation ID only needs to be unique per actor.
function operationId() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function MyWork({
  auth,
  scrollBy,
}: {
  auth: Auth;
  /** เลื่อนหน้าจอลงตามจำนวน point (ใช้ดันฟอร์มความเห็นให้พ้นแป้นพิมพ์) */
  scrollBy: (dy: number) => void;
}) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [opened, setOpened] = useState<string | null>(null);
  // operation ID ต่อ (งาน, version, สถานะปลายทาง) ใช้ซ้ำเมื่อเครือข่ายขาดเพื่อไม่ให้ย้ายซ้ำ
  const pending = useRef(new Map<string, string>());
  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const result = await auth.sdk.myWork();
      if (result.status === 401) setItems(null);
      if (result.status !== 200) throw new ApiError(401, messages[401] ?? "");
      setItems(result.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "โหลดงานไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }, [auth]);
  useEffect(() => {
    void load();
  }, [load]);
  const change = async (item: Item, status: Status) => {
    setBusy(true);
    setError("");
    setWarning("");
    const key = `${item.id}:${item.version}:${status}`;
    const id = pending.current.get(key) ?? operationId();
    pending.current.set(key, id);
    try {
      const result = await auth.sdk.changeStatus(item.workspaceId, item.id, {
        operationId: id,
        expectedVersion: item.version,
        status,
      });
      if (result.status !== 200) {
        pending.current.delete(key);
        if ([401, 403, 404].includes(result.status)) setItems(null);
        return fail(result);
      }
      pending.current.delete(key);
      const { wipWarning, ...updated } = result.data;
      if (wipWarning) setWarning(wipWarningText(wipWarning));
      setItems(
        (current) =>
          current?.map((row) =>
            row.id === updated.id
              ? { ...row, status: updated.status, version: updated.version }
              : row,
          ) ?? null,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "เปลี่ยนสถานะไม่สำเร็จ");
      // 409 = ข้อมูลเก่า: โหลดรายการใหม่เพื่อได้ version ล่าสุด (ข้อความยังอยู่)
      if (cause instanceof ApiError && cause.status === 409) {
        const result = await auth.sdk.myWork().catch(() => null);
        if (result?.status === 200) setItems(result.data);
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>
        My Work
      </Text>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {warning ? <Text style={styles.warning}>{warning}</Text> : null}
      {items === null ? (
        busy ? (
          <Text>กำลังโหลดงาน…</Text>
        ) : null
      ) : items.length === 0 ? (
        <Text>ยังไม่มีงานที่มอบหมายให้คุณ</Text>
      ) : (
        items.map((item) => (
          <View key={item.id} style={styles.item}>
            <Text style={styles.title}>{item.title}</Text>
            <Text>
              สถานะ: {item.status} · v{item.version}
            </Text>
            {item.labels?.length ? (
              <View style={styles.statuses}>
                {item.labels.map((label) => (
                  <View
                    key={label.id}
                    style={[styles.label, { borderColor: label.color }]}
                  >
                    <Text
                      style={styles.labelText}
                    >{`label: ${label.name}`}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            <View style={styles.statuses}>
              {statuses
                .filter((s) => s !== item.status)
                .map((status) => (
                  <Pressable
                    key={status}
                    accessibilityRole="button"
                    accessibilityLabel={`เปลี่ยน ${item.title} เป็น ${status}`}
                    disabled={busy}
                    onPress={() => change(item, status)}
                    style={({ pressed }) => [
                      styles.chip,
                      (pressed || busy) && styles.dim,
                    ]}
                  >
                    <Text style={styles.chipText}>{status}</Text>
                  </Pressable>
                ))}
            </View>
            <Button
              title={opened === item.id ? "ซ่อนรายละเอียด" : "ดูรายละเอียด"}
              accessibilityLabel={`${opened === item.id ? "ซ่อน" : "ดู"}รายละเอียด ${item.title}`}
              onPress={() => setOpened(opened === item.id ? null : item.id)}
            />
            {opened === item.id ? (
              <ItemDetail
                auth={auth}
                item={item}
                onSigned={() => setItems(null)}
                scrollBy={scrollBy}
              />
            ) : null}
          </View>
        ))
      )}
      <Button title="โหลดงานใหม่" disabled={busy} onPress={load} />
    </View>
  );
}

const keyboardGap = 12;

function ItemDetail({
  auth,
  item,
  onSigned,
  scrollBy,
}: {
  auth: Auth;
  item: Item;
  onSigned: () => void;
  scrollBy: (dy: number) => void;
}) {
  const form = useRef<HostInstance>(null);
  const focused = useRef(false);
  const keyboard = useRef(0);
  // iOS: แป้นพิมพ์ซอฟต์แวร์บังปุ่มส่ง จึงวัดขอบล่างของฟอร์ม (ช่องกรอก + ปุ่ม) เทียบกับขอบบนของแป้น
  // แล้วเลื่อนหน้าจอเฉพาะส่วนที่ถูกบัง
  const reveal = useCallback(() => {
    if (Platform.OS !== "ios" || !focused.current || keyboard.current === 0)
      return;
    form.current?.measureInWindow((_x, y, _w, height) => {
      const visibleBottom = Dimensions.get("window").height - keyboard.current;
      const hidden = y + height + keyboardGap - visibleBottom;
      if (hidden > 0) scrollBy(hidden);
    });
  }, [scrollBy]);
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    const show = Keyboard.addListener("keyboardDidShow", (event) => {
      keyboard.current = event.endCoordinates.height;
      reveal();
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      keyboard.current = 0;
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [reveal]);
  const [detail, setDetail] = useState<DetailData | null>(null);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const comment = useRef<{ body: string; id: string } | null>(null);
  const load = useCallback(async () => {
    const result = await auth.sdk.getWorkItem(item.workspaceId, item.id);
    if (result.status !== 200) {
      if ([401, 404].includes(result.status)) onSigned();
      return fail(result);
    }
    setDetail(result.data);
  }, [auth, item.workspaceId, item.id, onSigned]);
  const run = useCallback(async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ทำรายการไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    void run(load);
  }, [run, load]);
  const send = () =>
    run(async () => {
      const text = body.trim();
      if (!text) return;
      // ข้อความเดิมใช้ operation ID เดิมเมื่อเครือข่ายขาด; ล้างเมื่อได้คำตอบจาก API
      const op =
        comment.current?.body === text ? comment.current.id : operationId();
      comment.current = { body: text, id: op };
      const result = await auth.sdk.addComment(item.workspaceId, item.id, {
        operationId: op,
        body: text,
      });
      comment.current = null;
      if (result.status !== 201) return fail(result);
      setBody("");
      await load();
    });
  const comments = (detail?.activity ?? []).flatMap((a) =>
    a.kind === "comment" ? [a] : [],
  );
  return (
    <View style={styles.detail}>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {detail === null ? (
        <Text>กำลังโหลด…</Text>
      ) : comments.length === 0 ? (
        <Text>ยังไม่มีความเห็น</Text>
      ) : (
        comments.map((c) => (
          <View
            key={`${c.occurredAt}:${c.actorId}:${c.body}`}
            style={styles.comment}
          >
            <Text
              style={styles.meta}
            >{`${c.actorEmail} · ${c.occurredAt}`}</Text>
            <Text>{c.body}</Text>
          </View>
        ))
      )}
      <View ref={form} collapsable={false} style={styles.detail}>
        <TextInput
          accessibilityLabel={`ความเห็นของ ${item.title}`}
          multiline
          onBlur={() => {
            focused.current = false;
          }}
          onChangeText={setBody}
          onFocus={() => {
            focused.current = true;
            reveal();
          }}
          placeholder="เขียนความเห็น"
          style={styles.input}
          value={body}
        />
        <Button
          title="ส่งความเห็น"
          accessibilityLabel={`ส่งความเห็น ${item.title}`}
          disabled={busy || !body.trim()}
          onPress={send}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: "white", borderRadius: 16, padding: 20, gap: 10 },
  heading: { color: "#162942", fontSize: 20, fontWeight: "700" },
  error: { color: "#a3261b" },
  warning: { color: "#8a5a00" },
  item: {
    gap: 6,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#dce5ef",
  },
  title: { color: "#162942", fontSize: 16, fontWeight: "600" },
  statuses: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    borderWidth: 1,
    borderColor: "#086b62",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipText: { color: "#086b62" },
  label: {
    borderWidth: 2,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  labelText: { color: "#162942", fontSize: 12 },
  detail: { gap: 6, paddingTop: 6 },
  comment: { gap: 2, paddingVertical: 4 },
  meta: { color: "#55687f", fontSize: 12 },
  input: {
    borderWidth: 1,
    borderColor: "#bdcddd",
    borderRadius: 8,
    minHeight: 44,
    padding: 8,
  },
  dim: { opacity: 0.5 },
});
