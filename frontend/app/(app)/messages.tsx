/**
 * Messages tab — SMS/Email log inbox.
 * Admin sees all sent messages; others see their own.
 */
import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, RefreshControl, ScrollView, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth, apiFetch } from "@/src/auth";
import { theme } from "@/src/theme";
import { ScreenShell, Card, PrimaryButton } from "@/src/ui";
import { useRouter } from "expo-router";

export default function MessagesTab() {
  const { token, user } = useAuth();
  const [msgs, setMsgs] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const router = useRouter();

  const load = useCallback(async () => {
    try {
      const data = await apiFetch("/api/messages", token);
      setMsgs(data);
    } catch (e) {}
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const onRefresh = async () => {
    setRefreshing(true); await load(); setRefreshing(false);
  };

  const markRead = async (id: string) => {
    try {
      await apiFetch(`/api/messages/${id}/read`, token, { method: "POST" });
      load();
    } catch (e) {}
  };

  return (
    <ScreenShell
      title="Messages"
      subtitle="SMS & alert history"
      testID="messages-screen"
      rightAction={
        user?.role === "admin" || user?.role === "hod" ? (
          <Pressable
            testID="new-broadcast-btn"
            onPress={() => router.push("/(app)/broadcast")}
            style={styles.iconBtn}
          >
            <Ionicons name="add" size={22} color={theme.color.brand} />
          </Pressable>
        ) : null
      }
    >
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        scrollEnabled={false}
      >
        {msgs.map((m) => (
          <Card key={m.id} testID={`message-${m.id}`} onPress={() => markRead(m.id)}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.title}>{m.subject}</Text>
                  {!m.read && <View style={styles.unreadDot} />}
                </View>
                <Text style={styles.body} numberOfLines={3}>{m.body}</Text>
                <View style={styles.metaRow}>
                  <View style={[styles.tag, m.delivery?.delivered ? styles.tagOk : styles.tagWarn]}>
                    <Text style={[styles.tagText, { color: m.delivery?.delivered ? theme.color.brand : theme.color.warning }]}>
                      {m.delivery?.channel === "sms" ? "SMS sent" : "Logged"}
                    </Text>
                  </View>
                  <Text style={styles.metaText}>{m.category}</Text>
                  <Text style={styles.metaText}>· {m.created_at?.slice(0, 10)}</Text>
                </View>
              </View>
            </View>
          </Card>
        ))}
        {msgs.length === 0 && <Text style={styles.emptyText}>No messages yet.</Text>}
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  iconBtn: { padding: 8, borderRadius: theme.radius.md, backgroundColor: theme.color.brandTertiary },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 15, fontWeight: "500", color: theme.color.onSurface, flex: 1 },
  body: { fontSize: 13, color: theme.color.onSurfaceSecondary, marginTop: 6, lineHeight: 18 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.color.brand, marginLeft: 8 },
  metaRow: { flexDirection: "row", alignItems: "center", marginTop: 10 },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: theme.radius.pill, marginRight: 8 },
  tagOk: { backgroundColor: theme.color.brandTertiary },
  tagWarn: { backgroundColor: "#FFFAEB" },
  tagText: { fontSize: 10, fontWeight: "500" },
  metaText: { fontSize: 11, color: theme.color.onSurfaceSecondary, marginRight: 6 },
  emptyText: { color: theme.color.onSurfaceSecondary, textAlign: "center", marginTop: 40 },
});
