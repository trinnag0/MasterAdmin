/**
 * Cron trigger screen — Admin can manually run the monthly reminders and 3-week summary.
 */
import React, { useState } from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth, apiFetch } from "@/src/auth";
import { theme } from "@/src/theme";
import { Card, PrimaryButton } from "@/src/ui";

export default function CronScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { token } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [logs, setLogs] = useState<string[]>([]);

  const run = async (kind: "fee" | "att") => {
    setBusy(kind);
    try {
      const path = kind === "fee" ? "/api/cron/fee-reminders" : "/api/cron/attendance-summary";
      const r = await apiFetch(path, token, { method: "POST" });
      setLogs((l) => [`${new Date().toLocaleTimeString()} · ${kind === "fee" ? "Fee reminders" : "Attendance summary"}: sent ${r.sent}`, ...l]);
    } catch (e: any) {
      setLogs((l) => [`Error: ${e.message}`, ...l]);
    }
    setBusy(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Pressable onPress={() => router.back()} testID="cron-back">
          <Ionicons name="chevron-back" size={26} color={theme.color.onSurface} />
        </Pressable>
        <Text style={styles.headerTitle}>Automation</Text>
      </View>
      <View style={{ padding: 16 }}>
        <Text style={styles.desc}>
          Reminders normally run on schedule (monthly · 3-weekly).
          You can trigger them manually here.
        </Text>

        <Card>
          <Text style={styles.title}>Monthly fee reminders</Text>
          <Text style={styles.sub}>Sends SMS to guardians of every student with an outstanding fee past its due date.</Text>
          <View style={{ height: 12 }} />
          <PrimaryButton
            testID="run-fee-reminders"
            label={busy === "fee" ? "Running..." : "Run now"}
            icon="mail-outline"
            onPress={() => run("fee")}
            disabled={!!busy}
          />
        </Card>

        <Card>
          <Text style={styles.title}>3-week attendance summary</Text>
          <Text style={styles.sub}>Aggregates each student's last 21 days of attendance and messages their guardian.</Text>
          <View style={{ height: 12 }} />
          <PrimaryButton
            testID="run-att-summary"
            label={busy === "att" ? "Running..." : "Run now"}
            icon="analytics-outline"
            onPress={() => run("att")}
            disabled={!!busy}
          />
        </Card>

        {logs.map((l, i) => (
          <Text key={i} style={styles.log}>{l}</Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 12, backgroundColor: theme.color.surfaceSecondary, borderBottomWidth: 1, borderBottomColor: theme.color.divider },
  headerTitle: { fontSize: 18, fontWeight: "500", marginLeft: 8, color: theme.color.onSurface },
  desc: { color: theme.color.onSurfaceSecondary, fontSize: 13, marginBottom: 16, lineHeight: 20 },
  title: { fontSize: 15, fontWeight: "500", color: theme.color.onSurface },
  sub: { fontSize: 12, color: theme.color.onSurfaceSecondary, marginTop: 4, lineHeight: 18 },
  log: { fontSize: 12, color: theme.color.onSurfaceSecondary, marginTop: 8, fontFamily: "monospace" as any },
});
