import { statuses, type Status } from "@platform/domain";
import { useCallback, useEffect, useState } from "react";
import { Button, Pressable, StyleSheet, Text, View } from "react-native";
import type { mobileClient } from "./session";

type Auth = ReturnType<typeof mobileClient>;
type Item = {
  id: string;
  workspaceId: string;
  title: string;
  status: Status;
  version: number;
};

const messages: Record<number, string> = {
  401: "session หมดอายุ กรุณาเข้าสู่ระบบใหม่",
  403: "คุณเปลี่ยนสถานะงานนี้ไม่ได้",
  404: "ไม่พบงาน หรือคุณไม่ได้เป็นสมาชิกแล้ว",
  409: "งานถูกเปลี่ยนไปแล้ว โหลดใหม่แล้วลองอีกครั้ง",
  422: "สถานะไม่ถูกต้อง",
};

// RFC 4122 v4 without native crypto: an operation ID only needs to be unique per actor.
function operationId() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function MyWork({ auth }: { auth: Auth }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const result = await auth.sdk.myWork();
      if (result.status === 401) setItems(null);
      if (result.status !== 200) throw new Error(messages[result.status]);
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
    try {
      const result = await auth.sdk.changeStatus(item.workspaceId, item.id, {
        operationId: operationId(),
        expectedVersion: item.version,
        status,
      });
      if ([401, 403, 404].includes(result.status)) setItems(null);
      if (result.status !== 200) throw new Error(messages[result.status]);
      const updated = result.data;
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
          </View>
        ))
      )}
      <Button title="โหลดงานใหม่" disabled={busy} onPress={load} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: "white", borderRadius: 16, padding: 20, gap: 10 },
  heading: { color: "#162942", fontSize: 20, fontWeight: "700" },
  error: { color: "#a3261b" },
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
  dim: { opacity: 0.5 },
});
