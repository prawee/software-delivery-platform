import { checkHealth } from "@platform/health";
import { registerRootComponent } from "expo";
import { useEffect, useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";

const apiUrl = Platform.select({
  ios: process.env.EXPO_PUBLIC_IOS_API_URL,
  android: process.env.EXPO_PUBLIC_ANDROID_API_URL,
})?.trim();

function App() {
  const [status, setStatus] = useState("กำลังตรวจสอบ…");
  useEffect(() => {
    if (apiUrl) checkHealth(apiUrl).then(setStatus);
  }, []);
  return (
    <ScrollView contentContainerStyle={styles.screen}>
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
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
