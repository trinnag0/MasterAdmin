/**
 * Manage tab — role-aware:
 *  Admin: staff list + toggle leave
 *  HOD: teachers in their dept + department teachers' attendance
 *  Teacher: pick a lecture to mark student attendance
 *  Parent: kids overview + attendance history
 */
import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, Pressable, ActivityIndicator, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth, apiFetch } from "@/src/auth";
import { theme } from "@/src/theme";
import { ScreenShell, Card, SectionTitle, StatusChip } from "@/src/ui";
import { useRouter } from "expo-router";

export default function ManageTab() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <>
      {user.role === "admin" && <AdminStaff />}
      {user.role === "hod" && <HodTeachers />}
      {user.role === "teacher" && <TeacherLectures />}
      {user.role === "parent" && <ParentKids />}
    </>
  );
}

function AdminStaff() {
  const { token } = useAuth();
  const [staff, setStaff] = useState<any[]>([]);
  const [teacherAtt, setTeacherAtt] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, t] = await Promise.all([
        apiFetch("/api/users", token),
        apiFetch("/api/attendance/teacher/all", token),
      ]);
      setStaff(s);
      setTeacherAtt(t);
    } catch (e) {}
    setLoading(false);
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const toggleLeave = async (id: string, current: boolean) => {
    try {
      await apiFetch(`/api/users/${id}/leave?on_leave=${!current}`, token, { method: "PATCH" });
      load();
    } catch (e) {}
  };

  return (
    <ScreenShell title="Staff" subtitle="Manage teachers, HODs & leave" testID="admin-staff-screen">
      {loading && <ActivityIndicator color={theme.color.brand} />}
      <SectionTitle>Teacher check-ins today</SectionTitle>
      {teacherAtt.slice(0, 5).map((a) => (
        <Card key={a.id} testID={`teacher-att-${a.id}`}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.name}>{a.teacher_name}</Text>
              <Text style={styles.sub}>
                {a.date} · {a.check_in ? "Checked in" : a.status}
              </Text>
            </View>
            <View style={[styles.dot, { backgroundColor: a.status === "present" ? theme.color.success : a.status === "on_leave" ? theme.color.warning : theme.color.error }]} />
          </View>
        </Card>
      ))}
      {teacherAtt.length === 0 && !loading && <Text style={styles.emptyText}>No teacher check-ins yet today.</Text>}

      <SectionTitle>All staff</SectionTitle>
      {staff.filter(s => s.role !== "parent").map((u) => (
        <Card key={u.id} testID={`staff-${u.id}`}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{u.full_name}</Text>
              <Text style={styles.sub}>{u.role.toUpperCase()}{u.department ? " · " + u.department : ""}</Text>
              <Text style={styles.sub}>{u.email}</Text>
            </View>
            <Pressable
              testID={`toggle-leave-${u.id}`}
              onPress={() => toggleLeave(u.id, u.on_leave)}
              style={[styles.leaveBtn, u.on_leave ? styles.leaveOn : styles.leaveOff]}
            >
              <Text style={{ color: u.on_leave ? theme.color.warning : theme.color.brand, fontSize: 12, fontWeight: "500" }}>
                {u.on_leave ? "On leave" : "Active"}
              </Text>
            </Pressable>
          </View>
        </Card>
      ))}
    </ScreenShell>
  );
}

function HodTeachers() {
  const { token, user } = useAuth();
  const [teachers, setTeachers] = useState<any[]>([]);
  useEffect(() => {
    apiFetch("/api/users?role=teacher", token).then(setTeachers).catch(() => {});
  }, [token]);
  return (
    <ScreenShell title="Department" subtitle={user?.department || ""} testID="hod-dept-screen">
      <SectionTitle>Teachers in {user?.department}</SectionTitle>
      {teachers.map((t) => (
        <Card key={t.id} testID={`teacher-${t.id}`}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.name}>{t.full_name}</Text>
              <Text style={styles.sub}>{t.email}</Text>
            </View>
            <View style={[styles.dot, { backgroundColor: t.on_leave ? theme.color.warning : theme.color.success }]} />
          </View>
        </Card>
      ))}
      {teachers.length === 0 && <Text style={styles.emptyText}>No teachers assigned to your department.</Text>}
    </ScreenShell>
  );
}

function TeacherLectures() {
  const { token } = useAuth();
  const [lectures, setLectures] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const router = useRouter();

  useEffect(() => {
    Promise.all([
      apiFetch("/api/lectures", token),
      apiFetch("/api/classes", token),
      apiFetch("/api/subjects", token),
    ]).then(([l, c, s]) => {
      setLectures(l);
      setClasses(c);
      setSubjects(s);
    }).catch(() => {});
  }, [token]);

  const classById = (id: string) => classes.find(c => c.id === id)?.name || "Class";
  const subjById = (id: string) => subjects.find(s => s.id === id)?.name || "Subject";

  return (
    <ScreenShell title="Attendance" subtitle="Pick a lecture to mark" testID="teacher-lectures-screen">
      {lectures.map((l) => (
        <Card key={l.id} testID={`lecture-${l.id}`} onPress={() => router.push(`/(app)/attendance/${l.id}`)}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{subjById(l.subject_id)}</Text>
              <Text style={styles.sub}>{classById(l.class_id)} · {l.topic || "General"}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.color.onSurfaceSecondary} />
          </View>
        </Card>
      ))}
      {lectures.length === 0 && <Text style={styles.emptyText}>No lectures assigned yet.</Text>}
    </ScreenShell>
  );
}

function ParentKids() {
  const { token, user } = useAuth();
  const [kids, setKids] = useState<any[]>([]);
  const [att, setAtt] = useState<any[]>([]);
  useEffect(() => {
    apiFetch("/api/students", token).then(setKids).catch(() => {});
    apiFetch("/api/attendance/student", token).then(setAtt).catch(() => {});
  }, [token]);

  return (
    <ScreenShell title="My Kids" subtitle="Attendance & profile" testID="parent-kids-screen">
      {kids.map((k) => {
        const kidAtt = att.filter((a) => a.student_id === k.id);
        const present = kidAtt.filter((a) => a.status === "present").length;
        const total = kidAtt.length;
        const pct = total ? Math.round((present / total) * 100) : 0;
        return (
          <Card key={k.id} testID={`kid-${k.id}`}>
            <Text style={styles.name}>{k.full_name}</Text>
            <Text style={styles.sub}>Roll {k.roll_number}</Text>
            <View style={{ height: 8 }} />
            <View style={styles.rowBetween}>
              <Text style={styles.sub}>Attendance last 3 weeks</Text>
              <Text style={[styles.name, { color: pct >= 75 ? theme.color.success : theme.color.warning }]}>{pct}%</Text>
            </View>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${pct}%` }]} />
            </View>
            <View style={styles.recentRow}>
              {kidAtt.slice(0, 7).map((a) => (
                <View key={a.id} style={{ marginRight: 6 }}>
                  <StatusChip status={a.status} />
                </View>
              ))}
            </View>
          </Card>
        );
      })}
      {kids.length === 0 && <Text style={styles.emptyText}>No children linked to your account.</Text>}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  name: { fontSize: 15, fontWeight: "500", color: theme.color.onSurface },
  sub: { fontSize: 12, color: theme.color.onSurfaceSecondary, marginTop: 2 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  leaveBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: theme.radius.pill, borderWidth: 1 },
  leaveOn: { backgroundColor: "#FFFAEB", borderColor: theme.color.warning },
  leaveOff: { backgroundColor: theme.color.brandTertiary, borderColor: theme.color.brand },
  emptyText: { color: theme.color.onSurfaceSecondary, textAlign: "center", marginTop: 20 },
  progressTrack: { height: 6, backgroundColor: theme.color.surfaceTertiary, borderRadius: 3, marginTop: 8, overflow: "hidden" },
  progressFill: { height: 6, backgroundColor: theme.color.brandPrimary },
  recentRow: { flexDirection: "row", marginTop: 12, flexWrap: "wrap" },
});
