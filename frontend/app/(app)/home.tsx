/**
 * Home tab — role-based dashboard.
 */
import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, RefreshControl, Pressable, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth, apiFetch } from "@/src/auth";
import { theme } from "@/src/theme";
import { ScreenShell, StatCard, Card, PrimaryButton, SectionTitle } from "@/src/ui";
import { useRouter } from "expo-router";

export default function HomeTab() {
  const { user, token, logout } = useAuth();
  const [stats, setStats] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const router = useRouter();

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const path =
        user.role === "admin"
          ? "/api/dashboard/admin"
          : user.role === "hod"
          ? "/api/dashboard/hod"
          : user.role === "teacher"
          ? "/api/dashboard/teacher"
          : "/api/dashboard/parent";
      const data = await apiFetch(path, token);
      setStats(data);
    } catch (e) {}
  }, [user, token]);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  if (!user) return null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.surface }} testID="home-screen">
      <ScreenShell
        title={`Hi, ${user.full_name.split(" ")[0]}`}
        subtitle={`${roleTitle(user.role)}${user.department ? " · " + user.department : ""}`}
        rightAction={
          <Pressable testID="logout-button" onPress={logout} hitSlop={10}>
            <Ionicons name="log-out-outline" size={22} color={theme.color.onSurfaceSecondary} />
          </Pressable>
        }
      >
        <ScrollView
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          style={{ flexGrow: 0 }}
          scrollEnabled={false}
        >
          {user.role === "admin" && <AdminBoard stats={stats} router={router} />}
          {user.role === "hod" && <HodBoard stats={stats} router={router} />}
          {user.role === "teacher" && <TeacherBoard stats={stats} token={token} onChange={load} />}
          {user.role === "parent" && <ParentBoard stats={stats} router={router} />}
        </ScrollView>
      </ScreenShell>
    </View>
  );
}

function roleTitle(r: string) {
  return { admin: "Administrator", hod: "Head of Department", teacher: "Teacher", parent: "Parent" }[r] || r;
}

function AdminBoard({ stats, router }: any) {
  return (
    <>
      <View style={styles.row}>
        <StatCard testID="stat-students" label="Students" value={stats?.total_students ?? "—"} icon="school-outline" />
        <View style={{ width: 12 }} />
        <StatCard testID="stat-teachers" label="Teachers" value={stats?.total_teachers ?? "—"} icon="people-outline" />
      </View>
      <View style={[styles.row, { marginTop: 12 }]}>
        <StatCard testID="stat-classes" label="Classes" value={stats?.total_classes ?? "—"} icon="grid-outline" tint="#FEF3F2" />
        <View style={{ width: 12 }} />
        <StatCard testID="stat-unpaid" label="Unpaid fees" value={stats?.unpaid_fees ?? "—"} icon="alert-circle-outline" tint="#FFFAEB" />
      </View>

      <SectionTitle>Quick actions</SectionTitle>
      <Card testID="quick-broadcast" onPress={() => router.push("/(app)/broadcast")}>
        <QuickRow icon="megaphone-outline" title="Broadcast alert" desc="SMS all staff or all parents instantly" />
      </Card>
      <Card testID="quick-budgets" onPress={() => router.push("/(app)/finance")}>
        <QuickRow icon="wallet-outline" title="Budgets" desc="Annual & department budgets" />
      </Card>
      <Card testID="quick-staff" onPress={() => router.push("/(app)/manage")}>
        <QuickRow icon="people-outline" title="Staff & attendance" desc="Manage staff and monitor attendance" />
      </Card>
      <Card testID="quick-run-reminders" onPress={() => router.push("/(app)/cron")}>
        <QuickRow icon="notifications-outline" title="Run reminders" desc="Trigger fee & 3-week summaries" />
      </Card>
    </>
  );
}

function HodBoard({ stats, router }: any) {
  return (
    <>
      <View style={styles.row}>
        <StatCard testID="stat-teachers" label="Dept. Teachers" value={stats?.teachers_in_dept ?? "—"} icon="people-outline" />
        <View style={{ width: 12 }} />
        <StatCard testID="stat-projects" label="Active projects" value={stats?.active_projects ?? "—"} icon="rocket-outline" />
      </View>
      <View style={[styles.row, { marginTop: 12 }]}>
        <StatCard testID="stat-budget-total" label="Budget total" value={`$${(stats?.budget_total ?? 0).toLocaleString()}`} icon="wallet-outline" />
        <View style={{ width: 12 }} />
        <StatCard testID="stat-budget-spent" label="Spent" value={`$${(stats?.budget_spent ?? 0).toLocaleString()}`} icon="trending-down-outline" tint="#FFFAEB" />
      </View>

      <SectionTitle>Department tools</SectionTitle>
      <Card onPress={() => router.push("/(app)/finance")}>
        <QuickRow icon="wallet-outline" title="Manage department budget" desc="Track expenses and remaining allocation" />
      </Card>
      <Card onPress={() => router.push("/(app)/manage")}>
        <QuickRow icon="people-outline" title="Teachers in your dept" desc="View attendance & assignments" />
      </Card>
      <Card onPress={() => router.push("/(app)/projects")}>
        <QuickRow icon="rocket-outline" title="Projects & deadlines" desc="Track initiatives" />
      </Card>
    </>
  );
}

function TeacherBoard({ stats, token, onChange }: any) {
  const [busy, setBusy] = useState(false);
  const checkedIn = stats?.checked_in;
  const checkedOut = stats?.checked_out;

  const doCheckin = async () => {
    setBusy(true);
    try {
      await apiFetch("/api/attendance/teacher/checkin", token, {
        method: "POST",
        body: JSON.stringify({}),
      });
      await onChange();
    } catch (e) {}
    setBusy(false);
  };
  const doCheckout = async () => {
    setBusy(true);
    try {
      await apiFetch("/api/attendance/teacher/checkout", token, { method: "POST" });
      await onChange();
    } catch (e) {}
    setBusy(false);
  };

  return (
    <>
      <View style={styles.row}>
        <StatCard testID="stat-lectures" label="My lectures" value={stats?.my_lectures ?? "—"} icon="book-outline" />
        <View style={{ width: 12 }} />
        <StatCard
          testID="stat-status"
          label="Today"
          value={checkedOut ? "Done" : checkedIn ? "In" : "Not in"}
          icon="time-outline"
          tint={checkedIn ? theme.color.brandTertiary : "#FEF3F2"}
        />
      </View>
      <Card>
        <Text style={{ fontSize: 15, fontWeight: "500", color: theme.color.onSurface }}>
          Attendance check-{checkedIn && !checkedOut ? "out" : "in"}
        </Text>
        <Text style={{ fontSize: 13, color: theme.color.onSurfaceSecondary, marginTop: 4 }}>
          {checkedOut
            ? "You've completed check-out for today."
            : checkedIn
            ? "You're checked in. Tap below to check out."
            : "Start your day with a quick check-in."}
        </Text>
        <View style={{ height: 12 }} />
        {!checkedIn && (
          <PrimaryButton testID="teacher-checkin-btn" label="Check in" icon="log-in-outline" onPress={doCheckin} disabled={busy} />
        )}
        {checkedIn && !checkedOut && (
          <PrimaryButton testID="teacher-checkout-btn" label="Check out" icon="log-out-outline" onPress={doCheckout} disabled={busy} />
        )}
      </Card>
    </>
  );
}

function ParentBoard({ stats, router }: any) {
  const kids = stats?.children || [];
  return (
    <>
      <View style={styles.row}>
        <StatCard testID="stat-kids" label="Children" value={kids.length} icon="heart-outline" />
        <View style={{ width: 12 }} />
        <StatCard testID="stat-unpaid" label="Unpaid fees" value={stats?.unpaid_fees ?? "—"} icon="alert-circle-outline" tint="#FFFAEB" />
      </View>
      <View style={[styles.row, { marginTop: 12 }]}>
        <StatCard testID="stat-messages" label="Unread messages" value={stats?.unread_messages ?? 0} icon="mail-outline" />
      </View>
      <SectionTitle>Your children</SectionTitle>
      {kids.map((k: any) => (
        <Card key={k.id} testID={`kid-card-${k.id}`}>
          <Text style={{ fontSize: 16, fontWeight: "500", color: theme.color.onSurface }}>{k.full_name}</Text>
          <Text style={{ color: theme.color.onSurfaceSecondary, fontSize: 13, marginTop: 4 }}>
            Roll {k.roll_number}
          </Text>
        </Card>
      ))}
    </>
  );
}

function QuickRow({ icon, title, desc }: any) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <View style={styles.quickIcon}>
        <Ionicons name={icon} size={20} color={theme.color.brand} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: "500", color: theme.color.onSurface }}>{title}</Text>
        <Text style={{ fontSize: 12, color: theme.color.onSurfaceSecondary, marginTop: 2 }}>{desc}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.color.onSurfaceSecondary} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row" },
  quickIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.color.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
});
