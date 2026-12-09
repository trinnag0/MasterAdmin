import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { theme } from "@/src/theme";
import { useAuth } from "@/src/auth";

export default function AppTabsLayout() {
  const { user } = useAuth();
  const role = user?.role;

  // Tabs are shared but the middle tab's label & icon adapt to the role
  const middleTabLabel =
    role === "admin"
      ? "Staff"
      : role === "hod"
      ? "Department"
      : role === "teacher"
      ? "Attendance"
      : "My Kids";

  const middleTabIcon: keyof typeof Ionicons.glyphMap =
    role === "admin"
      ? "people-outline"
      : role === "hod"
      ? "briefcase-outline"
      : role === "teacher"
      ? "checkmark-done-outline"
      : "heart-outline";

  const thirdTabLabel = role === "parent" ? "Fees" : role === "teacher" ? "My Log" : "Finance";
  const thirdTabIcon: keyof typeof Ionicons.glyphMap =
    role === "parent"
      ? "card-outline"
      : role === "teacher"
      ? "time-outline"
      : "wallet-outline";

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.color.brand,
        tabBarInactiveTintColor: theme.color.onSurfaceSecondary,
        tabBarStyle: {
          backgroundColor: theme.color.surfaceSecondary,
          borderTopColor: theme.color.border,
          height: 68,
          paddingBottom: 10,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "500" },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="manage"
        options={{
          title: middleTabLabel,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name={middleTabIcon} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="finance"
        options={{
          title: thirdTabLabel,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name={thirdTabIcon} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: "Messages",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="chatbubbles-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}

