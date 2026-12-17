import { checkHealth } from "@platform/health";
import { registerRootComponent } from "expo";
import { useEffect, useState, useCallback, useRef } from "react";
import {
  Button,
  TextInput,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { mobileClient } from "./session";
import { MyWork } from "./work";

const apiUrl = Platform.select({
  ios: process.env.EXPO_PUBLIC_IOS_API_URL,
  android: process.env.EXPO_PUBLIC_ANDROID_API_URL,
})?.trim();

const auth = apiUrl ? mobileClient(apiUrl) : null;
function App() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [user, setUser] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const check = useCallback(async (action?: () => Promise<void>) => {
    if (!auth) return;
    setBusy(true);
    setError("");
    try {
      await action?.();
      setPassword("");
      const me = await auth.me();
      setUser(me?.email ?? null);
    } catch {
      setError("ตรวจบัญชีไม่สำเร็จ ลองอีกครั้ง");
    } finally {
      setBusy(false);
    }
  }, []);
  const [status, setStatus] = useState("กำลังตรวจสอบ…");
  useEffect(() => {
    if (apiUrl) checkHealth(apiUrl).then(setStatus);
    void check();
  }, [check]);
  // ตำแหน่งเลื่อนปัจจุบัน ใช้ให้ฟอร์มความเห็นเลื่อนหน้าจอขึ้นเมื่อแป้นพิมพ์บัง (iOS)
  const scroll = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const scrollBy = useCallback((dy: number) => {
    scroll.current?.scrollTo({
      y: Math.max(0, offset.current + dy),
      animated: true,
    });
  }, []);
  return (
    <ScrollView
      ref={scroll}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      onScroll={(event) => {
        offset.current = event.nativeEvent.contentOffset.y;
      }}
      scrollEventThrottle={16}
      contentContainerStyle={styles.screen}
    >
      <Text style={styles.brand}>Software Delivery Platform</Text>
      <Text accessibilityRole="header" style={styles.title}>
        แอปพร้อมใช้งาน
      </Text>
      <View style={styles.card}>
        <Text style={styles.label}>
          API URL · {Platform.OS === "ios" ? "iOS" : "Android"}
        </Text>
        {apiUrl && <Text style={styles.brand}>GET /health · {status}</Text>}
        <Text selectable style={styles.value}>
          {apiUrl || "ยังไม่ได้ตั้งค่า API URL"}
        </Text>
      </View>
      {auth && (
        <View style={styles.card}>
          <Text>
            {error ||
              (busy
                ? "กำลังตรวจสอบ…"
                : `GET /api/v1/me · ${user ? `200 · ${user}` : "401 · กรุณาเข้าสู่ระบบ"}`)}
          </Text>
          {user ? (
            <Button
              title="ออกจากระบบ"
              disabled={busy}
              onPress={() => check(auth.logout)}
            />
          ) : (
            <>
              <TextInput
                accessibilityLabel="อีเมล"
                placeholder="อีเมล"
                autoCapitalize="none"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
              <TextInput
                accessibilityLabel="รหัสผ่าน"
                placeholder="รหัสผ่าน"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />
              <Button
                title="เข้าสู่ระบบ"
                disabled={busy}
                onPress={() => check(() => auth.login(email.trim(), password))}
              />
            </>
          )}
        </View>
      )}
      {auth && user && !busy && <MyWork auth={auth} scrollBy={scrollBy} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
    gap: 12,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 64,
    backgroundColor: "#f2f6fa",
  },
  brand: { color: "#086b62", fontWeight: "600" },
  title: {
    color: "#162942",
    fontSize: 32,
    fontWeight: "700",
    marginVertical: 20,
  },
  card: { backgroundColor: "white", borderRadius: 16, padding: 20, gap: 8 },
  label: { color: "#455973", fontWeight: "600" },
  value: { color: "#162942", fontSize: 16 },
});

registerRootComponent(App);
