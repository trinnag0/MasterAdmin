/**
 * Finance tab — role aware:
 *  Admin: fees list + annual budget + department budgets
 *  HOD: department budget + expenses
 *  Teacher: my teacher-attendance log (own history)
 *  Parent: fees for children
 */
import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, ActivityIndicator, TextInput, Pressable, Modal, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth, apiFetch } from "@/src/auth";
import { theme } from "@/src/theme";
import { ScreenShell, Card, SectionTitle, PrimaryButton } from "@/src/ui";

export default function FinanceTab() {
  const { user } = useAuth();
  if (!user) return null;
  if (user.role === "admin") return <AdminFinance />;
  if (user.role === "hod") return <HodFinance />;
  if (user.role === "teacher") return <TeacherLog />;
  return <ParentFees />;
}

function AdminFinance() {
  const { token } = useAuth();
  const [budgets, setBudgets] = useState<any[]>([]);
  const [fees, setFees] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);

  const load = useCallback(async () => {
    try {
      const [b, f, s] = await Promise.all([
        apiFetch("/api/budgets", token),
        apiFetch("/api/fees", token),
        apiFetch("/api/students", token),
      ]);
      setBudgets(b); setFees(f); setStudents(s);
    } catch (e) {}
  }, [token]);
  useEffect(() => { load(); }, [load]);

  const nameOf = (sid: string) => students.find(x => x.id === sid)?.full_name || "Student";
  const pay = async (id: string, amount: number) => {
    try {
      await apiFetch(`/api/fees/${id}/pay`, token, {
        method: "POST",
        body: JSON.stringify({ amount, method: "cash" }),
      });
      load();
    } catch (e) {}
  };

  return (
    <ScreenShell title="Finance" subtitle="Fees & budgets" testID="admin-finance-screen">
      <SectionTitle>Budgets</SectionTitle>
      {budgets.map((b) => (
        <BudgetRow key={b.id} b={b} />
      ))}

      <SectionTitle>Outstanding fees</SectionTitle>
      {fees.filter(f => f.status !== "paid").map((f) => (
        <Card key={f.id} testID={`fee-${f.id}`}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{nameOf(f.student_id)}</Text>
              <Text style={styles.sub}>{f.term_label} · due {f.due_date}</Text>
              <Text style={[styles.sub, { color: theme.color.warning }]}>
                Balance: ${(f.amount - f.paid_amount).toFixed(0)}
              </Text>
            </View>
            <Pressable
              testID={`pay-${f.id}`}
              onPress={() => pay(f.id, f.amount - f.paid_amount)}
              style={styles.payBtn}
            >
              <Text style={styles.payBtnText}>Mark paid</Text>
            </Pressable>
          </View>
        </Card>
      ))}
      {fees.filter(f => f.status !== "paid").length === 0 && (
        <Text style={styles.emptyText}>All fees are paid up! 🎉</Text>
      )}
    </ScreenShell>
  );
}

function HodFinance() {
  const { token, user } = useAuth();
  const [budgets, setBudgets] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [selectedBudget, setSelectedBudget] = useState<string | null>(null);
  const [cat, setCat] = useState("");
  const [amt, setAmt] = useState("");
  const [desc, setDesc] = useState("");

  const load = useCallback(async () => {
    try {
      const b = await apiFetch("/api/budgets", token);
      setBudgets(b);
      if (b[0]) {
        setSelectedBudget(b[0].id);
        const e = await apiFetch(`/api/budgets/${b[0].id}/expenses`, token);
        setExpenses(e);
      }
    } catch (e) {}
  }, [token]);
  useEffect(() => { load(); }, [load]);

  const addExpense = async () => {
    if (!selectedBudget || !cat || !amt) return;
    try {
      await apiFetch("/api/budgets/expense", token, {
        method: "POST",
        body: JSON.stringify({
          budget_id: selectedBudget,
          category: cat,
          amount: parseFloat(amt),
          description: desc,
        }),
      });
      setShowAdd(false); setCat(""); setAmt(""); setDesc("");
      load();
    } catch (e) {}
  };

  return (
    <ScreenShell title="Dept. Finance" subtitle={user?.department || ""} testID="hod-finance-screen">
      {budgets.map((b) => <BudgetRow key={b.id} b={b} />)}
      <PrimaryButton testID="add-expense-btn" label="Log an expense" icon="add-circle-outline" onPress={() => setShowAdd(true)} />

      <SectionTitle>Recent expenses</SectionTitle>
      {expenses.map((e) => (
        <Card key={e.id}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{e.category}</Text>
              {e.description && <Text style={styles.sub}>{e.description}</Text>}
            </View>
            <Text style={styles.name}>${e.amount.toFixed(0)}</Text>
          </View>
        </Card>
      ))}

      <Modal visible={showAdd} animationType="slide" transparent>
        <View style={styles.modalWrap}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Log expense</Text>
            <TextInput style={styles.input} placeholder="Category" value={cat} onChangeText={setCat} placeholderTextColor={theme.color.onSurfaceSecondary} />
            <TextInput style={styles.input} placeholder="Amount" value={amt} onChangeText={setAmt} keyboardType="numeric" placeholderTextColor={theme.color.onSurfaceSecondary} />
            <TextInput style={styles.input} placeholder="Description (optional)" value={desc} onChangeText={setDesc} placeholderTextColor={theme.color.onSurfaceSecondary} />
            <PrimaryButton testID="submit-expense-btn" label="Save expense" onPress={addExpense} />
            <Pressable onPress={() => setShowAdd(false)} style={{ padding: 12, alignItems: "center" }}>
              <Text style={{ color: theme.color.onSurfaceSecondary }}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScreenShell>
  );
}

function TeacherLog() {
  const { token } = useAuth();
  const [log, setLog] = useState<any[]>([]);
  useEffect(() => {
    apiFetch("/api/attendance/teacher/me", token).then(setLog).catch(() => {});
  }, [token]);
  return (
    <ScreenShell title="My log" subtitle="My check-in history" testID="teacher-log-screen">
      {log.map((r) => (
        <Card key={r.id}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.name}>{r.date}</Text>
              <Text style={styles.sub}>{r.check_in ? `In: ${r.check_in.slice(11, 16)}` : "—"}   {r.check_out ? `Out: ${r.check_out.slice(11, 16)}` : "—"}</Text>
            </View>
            <View style={[styles.badge, { backgroundColor: r.status === "present" ? theme.color.brandTertiary : "#FEF3F2" }]}>
              <Text style={{ color: r.status === "present" ? theme.color.brand : theme.color.error, fontSize: 11 }}>{r.status}</Text>
            </View>
          </View>
        </Card>
      ))}
      {log.length === 0 && <Text style={styles.emptyText}>No history yet. Check in from the Home tab.</Text>}
    </ScreenShell>
  );
}

function ParentFees() {
  const { token } = useAuth();
  const [fees, setFees] = useState<any[]>([]);
  const [kids, setKids] = useState<any[]>([]);
  useEffect(() => {
    apiFetch("/api/fees", token).then(setFees).catch(() => {});
    apiFetch("/api/students", token).then(setKids).catch(() => {});
  }, [token]);
  const nameOf = (sid: string) => kids.find(x => x.id === sid)?.full_name || "Student";

  return (
    <ScreenShell title="Fees" subtitle="Term invoices for your children" testID="parent-fees-screen">
      {fees.map((f) => (
        <Card key={f.id} testID={`fee-${f.id}`}>
          <Text style={styles.name}>{nameOf(f.student_id)}</Text>
          <Text style={styles.sub}>{f.term_label} · due {f.due_date}</Text>
          <View style={{ height: 8 }} />
          <View style={styles.rowBetween}>
            <Text style={styles.sub}>Paid</Text>
            <Text style={styles.name}>${f.paid_amount.toFixed(0)} / ${f.amount.toFixed(0)}</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.min(100, (f.paid_amount / f.amount) * 100)}%`, backgroundColor: f.status === "paid" ? theme.color.success : theme.color.warning }]} />
          </View>
          <View style={[styles.badge, { alignSelf: "flex-start", marginTop: 8, backgroundColor: f.status === "paid" ? theme.color.brandTertiary : "#FFFAEB" }]}>
            <Text style={{ color: f.status === "paid" ? theme.color.brand : theme.color.warning, fontSize: 11, textTransform: "uppercase" }}>{f.status}</Text>
          </View>
        </Card>
      ))}
      {fees.length === 0 && <Text style={styles.emptyText}>No fees on file.</Text>}
    </ScreenShell>
  );
}

function BudgetRow({ b }: { b: any }) {
  const pct = Math.min(100, (b.spent_amount / b.total_amount) * 100);
  return (
    <Card testID={`budget-${b.id}`}>
      <View style={styles.rowBetween}>
        <View>
          <Text style={styles.name}>
            {b.scope === "annual" ? "Annual Budget" : b.department}
          </Text>
          <Text style={styles.sub}>FY {b.fiscal_year}</Text>
        </View>
        <Text style={styles.name}>${b.total_amount.toLocaleString()}</Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${pct}%` }]} />
      </View>
      <Text style={[styles.sub, { marginTop: 6 }]}>
        Spent ${b.spent_amount.toLocaleString()} · {pct.toFixed(0)}%
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  name: { fontSize: 15, fontWeight: "500", color: theme.color.onSurface },
  sub: { fontSize: 12, color: theme.color.onSurfaceSecondary, marginTop: 2 },
  progressTrack: { height: 6, backgroundColor: theme.color.surfaceTertiary, borderRadius: 3, marginTop: 8, overflow: "hidden" },
  progressFill: { height: 6, backgroundColor: theme.color.brandPrimary },
  payBtn: { backgroundColor: theme.color.brand, paddingHorizontal: 12, paddingVertical: 8, borderRadius: theme.radius.pill },
  payBtnText: { color: "#fff", fontSize: 12, fontWeight: "500" },
  emptyText: { color: theme.color.onSurfaceSecondary, textAlign: "center", marginTop: 20 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: theme.radius.pill },
  modalWrap: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" },
  modalCard: { backgroundColor: theme.color.surfaceSecondary, padding: 24, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  modalTitle: { fontSize: 18, fontWeight: "500", color: theme.color.onSurface, marginBottom: 16 },
  input: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: theme.radius.md, padding: 12, marginBottom: 12, color: theme.color.onSurface },
});
