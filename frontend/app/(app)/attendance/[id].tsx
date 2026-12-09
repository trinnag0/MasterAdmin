import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth, apiFetch } from "@/src/auth";
import { theme } from "@/src/theme";
import { Card, PrimaryButton, StatusChip } from "@/src/ui";

type AttendanceStatus = "present" | "absent" | "late";

export default function AttendanceRoster() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [lecture, setLecture] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [subjectName, setSubjectName] = useState("Subject");
  const [className, setClassName] = useState("Class");
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [lectures, classes, subjects] = await Promise.all([
        apiFetch("/api/lectures", token),
        apiFetch("/api/classes", token),
        apiFetch("/api/subjects", token),
      ]);
      const selected = (lectures as any[]).find((item) => item.id === id);
      if (!selected) throw new Error("Lecture not found");
      setLecture(selected);
      setClassName(classes.find((item: any) => item.id === selected.class_id)?.name || "Class");
      setSubjectName(subjects.find((item: any) => item.id === selected.subject_id)?.name || "Subject");
      const roster = await apiFetch(`/api/students?class_id=${selected.class_id}`, token);
      setStudents(roster);
      setMarks(Object.fromEntries((roster as any[]).map((student) => [student.id, "present"])));
    } catch (error: any) {
      setMessage(error.message || "Unable to load roster");
    } finally {
      setLoading(false);
    }
  }, [id, token]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    setSaving(true);
    setMessage("");
    try {
      await apiFetch("/api/attendance/student", token, {
        method: "POST",
        body: JSON.stringify({
          lecture_id: id,
          marks: students.map((student) => ({
            student_id: student.id,
            status: marks[student.id] || "present",
          })),
        }),
      });
      setMessage("Attendance saved");
    } catch (error: any) {
      setMessage(error.message || "Unable to save attendance");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen} testID="attendance-roster-screen">
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Pressable testID="attendance-back" onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="arrow-back" size={22} color={theme.color.onSurface} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>{className}</Text>
          <Text style={styles.subtitle}>{subjectName}{lecture?.topic ? ` - ${lecture.topic}` : ""}</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={theme.color.brand} />
        </View>
      ) : (
        <View style={styles.body}>
          {students.map((student) => (
            <Card key={student.id} testID={`student-attendance-${student.id}`}>
              <View style={styles.row}>
                <View style={styles.studentCopy}>
                  <Text style={styles.studentName}>{student.full_name}</Text>
                  <Text style={styles.roll}>Roll {student.roll_number}</Text>
                </View>
                <View style={styles.statusRow}>
                  {(["present", "absent", "late"] as AttendanceStatus[]).map((status) => (
                    <StatusChip
                      key={status}
                      status={status}
                      active={marks[student.id] === status}
                      testID={`status-${status}-${student.id}`}
                      onPress={() => setMarks((current) => ({ ...current, [student.id]: status }))}
                    />
                  ))}
                </View>
              </View>
            </Card>
          ))}
          {students.length === 0 && (
            <Text style={styles.empty}>No students assigned to this class.</Text>
          )}
          {message ? <Text style={styles.message}>{message}</Text> : null}
        </View>
      )}

      {!loading && (
        <View style={[styles.sticky, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <PrimaryButton label={saving ? "Saving..." : "Save Attendance"} onPress={save} disabled={saving || students.length === 0} testID="save-attendance" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.color.surface },
  header: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.md,
    backgroundColor: theme.color.surfaceSecondary,
    borderBottomWidth: 1,
    borderBottomColor: theme.color.divider,
    flexDirection: "row",
    alignItems: "center",
  },
  headerCopy: { marginLeft: 12 },
  title: { fontSize: 22, fontWeight: "500", color: theme.color.onSurface },
  subtitle: { fontSize: 13, color: theme.color.onSurfaceSecondary, marginTop: 2 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, padding: theme.spacing.lg, paddingBottom: 100 },
  row: { alignItems: "center" },
  studentCopy: { marginBottom: 10 },
  studentName: { fontSize: 15, fontWeight: "500", color: theme.color.onSurface },
  roll: { fontSize: 12, color: theme.color.onSurfaceSecondary, marginTop: 2 },
  statusRow: { flexDirection: "row", gap: 8 },
  empty: { color: theme.color.onSurfaceSecondary, textAlign: "center", marginTop: 24 },
  message: { color: theme.color.brand, textAlign: "center", marginTop: 8 },
  sticky: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: 12,
    backgroundColor: "rgba(255,255,255,0.96)",
    borderTopWidth: 1,
    borderTopColor: theme.color.divider,
  },
});
