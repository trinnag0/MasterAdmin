/**
 * Projects screen — HOD/Admin view of school projects with deadlines.
 */
import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth, apiFetch } from "@/src/auth";
import { theme } from "@/src/theme";
import { Card } from "@/src/ui";

export default function Projects() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { token } = useAuth();
  const [items, setItems] = useState<any[]>([]);

  const load = useCallback(async () => {
    try {
      const p = await apiFetch("/api/projects", token);
      setItems(p);
    } catch {}
  }, [token]);
  useEffect(() => { load(); }, [load]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Pressable onPress={() => router.back()} testID="projects-back">
          <Ionicons name="chevron-back" size={26} color={theme.color.onSurface} />
        </Pressable>
        <Text style={styles.headerTitle}>Projects</Text>
      </View>
      <View style={{ padding: 16 }}>
        {items.map((p) => {
          const statusColor =
            p.status === "done" ? theme.color.success :
            p.status === "in_progress" ? theme.color.warning :
            theme.color.info;
          return (
            <Card key={p.id} testID={`project-${p.id}`}>
              <View style={styles.row}>
                <Text style={styles.title}>{p.title}</Text>
                <View style={[styles.chip, { backgroundColor: `${statusColor}22`}]}>
                  <Text style={{ color: statusColor, fontSize: 11, fontWeight: "500" }}>{p.status}</Text>
                </View>
              </View>
              <Text style={styles.sub}>{p.description}</Text>
              <View style={styles.metaRow}>
                <Ionicons name="calendar-outline" size={13} color={theme.color.onSurfaceSecondary} />
                <Text style={styles.meta}>Deadline: {p.deadline?.slice(0,10)}</Text>
                {p.department && (
                  <>
                    <Ionicons name="briefcase-outline" size={13} color={theme.color.onSurfaceSecondary} style={{ marginLeft: 8 }} />
                    <Text style={styles.meta}>{p.department}</Text>
                  </>
                )}
              </View>
            </Card>
          );
        })}
        {items.length === 0 && <Text style={styles.empty}>No projects yet.</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 12, backgroundColor: theme.color.surfaceSecondary, borderBottomWidth: 1, borderBottomColor: theme.color.divider },
  headerTitle: { fontSize: 18, fontWeight: "500", marginLeft: 8, color: theme.color.onSurface },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 15, fontWeight: "500", color: theme.color.onSurface, flex: 1 },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: theme.radius.pill },
  sub: { fontSize: 13, color: theme.color.onSurfaceSecondary, marginTop: 6 },
  metaRow: { flexDirection: "row", alignItems: "center", marginTop: 10 },
  meta: { fontSize: 11, color: theme.color.onSurfaceSecondary, marginLeft: 4 },
  empty: { color: theme.color.onSurfaceSecondary, textAlign: "center", marginTop: 40 },
});
