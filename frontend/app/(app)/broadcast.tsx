/**
 * Broadcast — Admin sends SMS to all staff / all parents / everyone.
 */
import React, { useState } from "react";
import { View, Text, StyleSheet, TextInput, Pressable, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth, apiFetch } from "@/src/auth";
import { theme } from "@/src/theme";
import { PrimaryButton } from "@/src/ui";

const AUDIENCES = [
  { key: "everyone", label: "Everyone", icon: "globe-outline" as const },
  { key: "all_staff", label: "All Staff", icon: "briefcase-outline" as const },
  { key: "all_parents", label: "All Parents", icon: "people-outline" as const },
];

export default function Broadcast() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { token } = useAuth();
  const [audience, setAudience] = useState("all_staff");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<number | null>(null);

  const send = async () => {
    if (!subject || !body) return;
    setSending(true); setResult(null);
    try {
      const r = await apiFetch("/api/messages/broadcast", token, {
        method: "POST",
        body: JSON.stringify({ subject, body, audience }),
      });
      setResult(r.sent);
    } catch (e) {}
    setSending(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Pressable onPress={() => router.back()} testID="broadcast-back">
          <Ionicons name="chevron-back" size={26} color={theme.color.onSurface} />
        </Pressable>
        <Text style={styles.headerTitle}>Broadcast alert</Text>
      </View>

      <View style={{ padding: 16 }}>
        <Text style={styles.label}>Audience</Text>
        <View style={styles.audienceRow}>
          {AUDIENCES.map((a) => (
            <Pressable
              key={a.key}
              testID={`aud-${a.key}`}
              onPress={() => setAudience(a.key)}
              style={[styles.audChip, audience === a.key && styles.audChipActive]}
            >
              <Ionicons name={a.icon} size={16} color={audience === a.key ? "#fff" : theme.color.brand} />
              <Text style={[styles.audText, audience === a.key && { color: "#fff" }]}>{a.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Subject</Text>
        <TextInput
          testID="broadcast-subject"
          value={subject}
          onChangeText={setSubject}
          placeholder="e.g. School closure tomorrow"
          placeholderTextColor={theme.color.onSurfaceSecondary}
          style={styles.input}
        />

        <Text style={styles.label}>Message</Text>
        <TextInput
          testID="broadcast-body"
          value={body}
          onChangeText={setBody}
          placeholder="Full message that will be sent via SMS..."
          placeholderTextColor={theme.color.onSurfaceSecondary}
          style={[styles.input, { height: 120, textAlignVertical: "top" }]}
          multiline
        />

        {result !== null && (
          <View style={styles.resultCard}>
            <Ionicons name="checkmark-circle" size={20} color={theme.color.success} />
            <Text style={styles.resultText}>Sent to {result} recipient{result === 1 ? "" : "s"}</Text>
          </View>
        )}

        <View style={{ height: 20 }} />
        <PrimaryButton
          testID="broadcast-send-btn"
          label={sending ? "Sending..." : "Send broadcast"}
          icon="send-outline"
          onPress={send}
          disabled={sending || !subject || !body}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 12, backgroundColor: theme.color.surfaceSecondary, borderBottomWidth: 1, borderBottomColor: theme.color.divider },
  headerTitle: { fontSize: 18, fontWeight: "500", marginLeft: 8, color: theme.color.onSurface },
  label: { fontSize: 12, color: theme.color.onSurfaceSecondary, marginTop: 16, marginBottom: 8, textTransform: "uppercase", letterSpacing: 0.5 },
  audienceRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  audChip: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 8, borderRadius: theme.radius.pill, borderWidth: 1, borderColor: theme.color.brand, backgroundColor: theme.color.brandTertiary },
  audChipActive: { backgroundColor: theme.color.brand },
  audText: { color: theme.color.brand, fontSize: 13, fontWeight: "500", marginLeft: 6 },
  input: { backgroundColor: theme.color.surfaceSecondary, borderWidth: 1, borderColor: theme.color.border, borderRadius: theme.radius.md, padding: 12, color: theme.color.onSurface, fontSize: 14 },
  resultCard: { flexDirection: "row", alignItems: "center", backgroundColor: theme.color.brandTertiary, padding: 12, borderRadius: theme.radius.md, marginTop: 16 },
  resultText: { marginLeft: 8, color: theme.color.brand, fontWeight: "500" },
});
