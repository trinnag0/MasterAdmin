/**
 * Shared UI primitives for EduFlow screens.
 */
import React from "react";
import { View, Text, StyleSheet, Pressable, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { theme } from "./theme";

export function ScreenShell({
  title,
  subtitle,
  children,
  rightAction,
  testID,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  rightAction?: React.ReactNode;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.screen} testID={testID}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>{title}</Text>
          {subtitle ? <Text style={styles.headerSub}>{subtitle}</Text> : null}
        </View>
        {rightAction}
      </View>
      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        {children}
        <View style={{ height: 24 }} />
      </ScrollView>
    </View>
  );
}

export function StatCard({
  label,
  value,
  icon,
  tint,
  testID,
}: {
  label: string;
  value: string | number;
  icon: keyof typeof Ionicons.glyphMap;
  tint?: string;
  testID?: string;
}) {
  return (
    <View style={styles.statCard} testID={testID}>
      <View style={[styles.statIcon, { backgroundColor: tint || theme.color.brandTertiary }]}>
        <Ionicons name={icon} size={20} color={theme.color.brand} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export function Card({
  children,
  onPress,
  testID,
  style,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  testID?: string;
  style?: any;
}) {
  const Comp: any = onPress ? Pressable : View;
  return (
    <Comp
      testID={testID}
      onPress={onPress}
      style={({ pressed }: any) => [
        styles.card,
        style,
        pressed && onPress && { opacity: 0.85 },
      ]}
    >
      {children}
    </Comp>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  testID,
  icon,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.primaryBtn,
        disabled && { opacity: 0.5 },
        pressed && { transform: [{ scale: 0.98 }] },
      ]}
    >
      {icon && <Ionicons name={icon} size={18} color="#fff" style={{ marginRight: 8 }} />}
      <Text style={styles.primaryBtnText}>{label}</Text>
    </Pressable>
  );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

export function StatusChip({
  status,
  onPress,
  active,
  testID,
}: {
  status: "present" | "absent" | "late";
  onPress?: () => void;
  active?: boolean;
  testID?: string;
}) {
  const map = {
    present: { bg: theme.color.brandTertiary, fg: theme.color.brand, activeBg: theme.color.success, activeFg: "#fff", label: "Present" },
    absent: { bg: "#FEF3F2", fg: theme.color.error, activeBg: theme.color.error, activeFg: "#fff", label: "Absent" },
    late: { bg: "#FFFAEB", fg: theme.color.warning, activeBg: theme.color.warning, activeFg: "#fff", label: "Late" },
  } as const;
  const c = map[status];
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      style={[
        styles.chip,
        { backgroundColor: active ? c.activeBg : c.bg },
      ]}
    >
      <Text style={{ color: active ? c.activeFg : c.fg, fontSize: 12, fontWeight: "500" }}>
        {c.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.color.surface },
  header: {
    paddingHorizontal: theme.spacing.xl,
    paddingBottom: theme.spacing.md,
    backgroundColor: theme.color.surfaceSecondary,
    borderBottomWidth: 1,
    borderBottomColor: theme.color.divider,
    flexDirection: "row",
    alignItems: "center",
  },
  headerTitle: { fontSize: 22, fontWeight: "500", color: theme.color.onSurface },
  headerSub: { fontSize: 13, color: theme.color.onSurfaceSecondary, marginTop: 2 },
  body: { padding: theme.spacing.lg },
  statCard: {
    flex: 1,
    backgroundColor: theme.color.surfaceSecondary,
    borderRadius: theme.radius.md,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.color.border,
    minWidth: 140,
  },
  statIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: theme.spacing.md,
  },
  statValue: { fontSize: 24, color: theme.color.onSurface, fontWeight: "500" },
  statLabel: { fontSize: 12, color: theme.color.onSurfaceSecondary, marginTop: 4 },
  card: {
    backgroundColor: theme.color.surfaceSecondary,
    borderRadius: theme.radius.md,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.color.border,
    marginBottom: theme.spacing.md,
  },
  primaryBtn: {
    backgroundColor: theme.color.brand,
    borderRadius: theme.radius.md,
    paddingVertical: 14,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
  primaryBtnText: { color: "#fff", fontWeight: "500", fontSize: 15 },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "500",
    color: theme.color.onSurface,
    marginTop: theme.spacing.lg,
    marginBottom: theme.spacing.md,
    letterSpacing: 0.3,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.pill,
    marginLeft: 6,
    flexShrink: 0,
  },
});
