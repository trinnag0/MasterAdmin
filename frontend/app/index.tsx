import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "@/src/auth";
import { theme } from "@/src/theme";

const HERO =
  "https://images.pexels.com/photos/18145430/pexels-photo-18145430.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940";

const DEMO_ACCOUNTS = [
  { label: "Admin", email: "admin@eduflow.io", password: "admin123" },
  { label: "HOD", email: "hod@eduflow.io", password: "hod123" },
  { label: "Teacher", email: "teacher@eduflow.io", password: "teacher123" },
  { label: "Parent", email: "parent@eduflow.io", password: "parent123" },
];

export default function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<string>("Admin");

  const onSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim().toLowerCase(), password);
    } catch (e: any) {
      setError(e.message || "Login failed");
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (label: string) => {
    const d = DEMO_ACCOUNTS.find((x) => x.label === label);
    if (d) {
      setSelectedRole(label);
      setEmail(d.email);
      setPassword(d.password);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <Image source={HERO} style={StyleSheet.absoluteFillObject} contentFit="cover" />
          <LinearGradient
            colors={["transparent", "rgba(29,41,57,0.5)", theme.color.surfaceInverse]}
            style={StyleSheet.absoluteFillObject}
          />
          <View style={styles.heroCopy}>
            <Text style={styles.brandBadge}>EDUFLOW</Text>
            <Text style={styles.heroTitle}>School operations,{"\n"}calmly organized.</Text>
            <Text style={styles.heroSub}>
              Attendance, fees, budgets, projects & alerts — one place.
            </Text>
          </View>
        </View>

        <View style={styles.formCard}>
          <Text style={styles.label}>Sign in as</Text>
          <View style={styles.segment}>
            {DEMO_ACCOUNTS.map((d) => (
              <Pressable
                key={d.label}
                testID={`role-chip-${d.label.toLowerCase()}`}
                onPress={() => fillDemo(d.label)}
                style={[
                  styles.segmentItem,
                  selectedRole === d.label && styles.segmentItemActive,
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    selectedRole === d.label && styles.segmentTextActive,
                  ]}
                >
                  {d.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>Email</Text>
          <TextInput
            testID="login-email-input"
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="you@school.edu"
            placeholderTextColor={theme.color.onSurfaceSecondary}
          />

          <Text style={styles.label}>Password</Text>
          <TextInput
            testID="login-password-input"
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="••••••••"
            placeholderTextColor={theme.color.onSurfaceSecondary}
          />

          {error && (
            <Text testID="login-error" style={styles.errorText}>
              {error}
            </Text>
          )}

          <Pressable
            testID="login-submit-button"
            onPress={onSubmit}
            disabled={submitting || !email || !password}
            style={({ pressed }) => [
              styles.primaryBtn,
              (submitting || !email || !password) && { opacity: 0.5 },
              pressed && { transform: [{ scale: 0.98 }] },
            ]}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>Continue</Text>
            )}
          </Pressable>

          <Text style={styles.hint}>
            Tap a role above to fill demo credentials.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: theme.color.surfaceInverse },
  hero: {
    height: 320,
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  heroCopy: { padding: theme.spacing.xl },
  brandBadge: {
    color: theme.color.brandSecondary,
    fontSize: 12,
    letterSpacing: 3,
    marginBottom: theme.spacing.sm,
  },
  heroTitle: {
    color: theme.color.onSurfaceInverse,
    fontSize: 30,
    fontWeight: "500",
    lineHeight: 36,
  },
  heroSub: {
    marginTop: theme.spacing.sm,
    color: "#CFD4DC",
    fontSize: 14,
  },
  formCard: {
    backgroundColor: theme.color.surface,
    padding: theme.spacing.xl,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -20,
    paddingBottom: theme.spacing.xxxl,
  },
  label: {
    color: theme.color.onSurfaceSecondary,
    fontSize: 13,
    marginTop: theme.spacing.lg,
    marginBottom: theme.spacing.sm,
  },
  segment: {
    flexDirection: "row",
    backgroundColor: theme.color.surfaceTertiary,
    borderRadius: theme.radius.pill,
    padding: 4,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: theme.radius.pill,
  },
  segmentItemActive: { backgroundColor: theme.color.brand },
  segmentText: {
    color: theme.color.onSurfaceSecondary,
    fontSize: 13,
    fontWeight: "500",
  },
  segmentTextActive: { color: "#fff" },
  input: {
    backgroundColor: theme.color.surfaceSecondary,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: theme.color.onSurface,
  },
  primaryBtn: {
    marginTop: theme.spacing.xl,
    backgroundColor: theme.color.brand,
    borderRadius: theme.radius.md,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryBtnText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "500",
  },
  errorText: {
    color: theme.color.error,
    fontSize: 13,
    marginTop: theme.spacing.md,
  },
  hint: {
    color: theme.color.onSurfaceSecondary,
    fontSize: 12,
    textAlign: "center",
    marginTop: theme.spacing.lg,
  },
});
