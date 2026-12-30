// src/app/(tabs)/_layout.tsx
import { useAuthStore } from "@/auth/authStore";
import { useTheme } from "@/theme";
import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";

export default function TabsLayout() {
  const { colors, activeScheme } = useTheme();
  const user = useAuthStore((s) => s.user);
  const isFemale = user?.gender === "female";

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: "#4673F6",
        tabBarInactiveTintColor:
          activeScheme === "dark" ? colors.textMuted : "#374151",
        tabBarStyle: {
          backgroundColor: activeScheme === "dark" ? colors.surface : "#FFFFFF",
          borderTopColor:
            activeScheme === "dark" ? colors.border : "rgba(15, 23, 42, 0.06)",
          borderTopWidth: 1,
          height: 66,
          paddingTop: 8,
          paddingBottom: 8,
          elevation: 8,
          shadowColor: "#0F172A",
          shadowOpacity: 0.06,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: -2 },
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "700",
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "home" : "home-outline"}
              color={String(color)}
              size={24}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="search"
        options={{
          title: "Discover",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "search" : "search-outline"}
              color={String(color)}
              size={24}
            />
          ),
          href: isFemale ? null : undefined,
        }}
      />

      <Tabs.Screen
        name="wallet"
        options={{
          title: isFemale ? "Earnings" : "Wallet",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "wallet" : "wallet-outline"}
              color={String(color)}
              size={24}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="calls"
        options={{
          title: "Recents",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "time" : "time-outline"}
              color={String(color)}
              size={24}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}
