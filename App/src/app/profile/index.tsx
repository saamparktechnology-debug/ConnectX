import { useAuthStore } from "@/auth/authStore";
import { findLanguage } from "@/config/languages";
import { formatMoney } from "@/lib/format";
import { showToast } from "@/lib/toast";
import { useTheme } from "@/theme";
import { Avatar, Screen, Text } from "@/ui";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  Linking,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from "react-native";

export default function ProfileScreen() {
  const router = useRouter();
  const { colors, activeScheme } = useTheme();
  const user = useAuthStore((s) => s.user);

  if (!user) return null;

  const isDark = activeScheme === "dark";
  const isFemale = user.gender === "female";
  const language = user.primaryLanguage
    ? (findLanguage(user.primaryLanguage)?.name ?? user.primaryLanguage)
    : "Hindi";

  const joinedDate = user.createdAt ? new Date(user.createdAt) : new Date();
  const memberSince = joinedDate.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const handleShare = async () => {
    try {
      await Share.share({
        message: "Join me on ConnectX24 for instant, safe voice conversations!",
      });
    } catch {
      /* user cancelled */
    }
  };

  const handleContactUs = async () => {
    const mailto = "mailto:support@connect24x.com?subject=ConnectX24%20Support";
    const canOpen = await Linking.canOpenURL(mailto);
    if (canOpen) {
      await Linking.openURL(mailto);
    } else {
      showToast("Contact support@connect24x.com", "info");
    }
  };

  const handleRateUs = () => {
    showToast("Thank you for supporting ConnectX24!", "success");
  };

  return (
    <Screen padded={false}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </Pressable>
        <Text
          style={{
            fontSize: 20,
            fontWeight: "800",
            marginLeft: 10,
            flex: 1,
            color: colors.textPrimary,
          }}
        >
          My Profile
        </Text>

        <Pressable
          onPress={() =>
            router.push(
              (isFemale ? "/withdraw/request" : "/recharge/amount") as never,
            )
          }
          style={[styles.balanceChip, { backgroundColor: "#4673F6" }]}
        >
          <Text style={{ color: "#FFFFFF", fontSize: 14, fontWeight: "800" }}>
            {formatMoney(user.walletBalance)}
          </Text>
          <View style={styles.plusCircle}>
            <Ionicons name="add" size={14} color="#4673F6" />
          </View>
        </Pressable>

        <Pressable
          onPress={() => router.push("/settings" as never)}
          hitSlop={10}
          style={{ marginLeft: 12 }}
        >
          <Ionicons
            name="settings-outline"
            size={24}
            color={colors.textPrimary}
          />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Profile Card */}
        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: isDark ? colors.surface : "#FFFFFF",
              borderColor: isDark ? colors.border : "rgba(15, 23, 42, 0.04)",
            },
          ]}
        >
          <View style={styles.avatarRing}>
            <Avatar uri={user.avatarUrl} name={user.nickname} size={86} />
          </View>

          <Text
            style={{
              fontSize: 20,
              fontWeight: "800",
              marginTop: 12,
              textAlign: "center",
              color: colors.textPrimary,
            }}
          >
            {user.nickname}
          </Text>

          <Text
            style={{
              fontSize: 13,
              color: colors.textSecondary,
              marginTop: 4,
              fontWeight: "500",
            }}
          >
            Member since {memberSince}
          </Text>

          {user.publicId || isFemale ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                marginTop: 8,
              }}
            >
              {user.publicId ? (
                <View
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 3,
                    borderRadius: 999,
                    backgroundColor: colors.primarySoft,
                  }}
                >
                  <Text
                    style={{
                      color: colors.primary,
                      fontSize: 11,
                      fontWeight: "800",
                      letterSpacing: 0.8,
                    }}
                  >
                    {user.publicId}
                  </Text>
                </View>
              ) : null}

              {isFemale ? (
                <Text
                  style={{
                    fontSize: 12,
                    color:
                      user.verificationStatus === "approved"
                        ? colors.success
                        : user.verificationStatus === "pending"
                          ? colors.warning
                          : colors.danger,
                    fontWeight: "700",
                  }}
                >
                  {user.verificationStatus === "approved" && "✓ Verified"}
                  {user.verificationStatus === "pending" &&
                    "Verification pending"}
                  {user.verificationStatus === "rejected" &&
                    "Verification rejected"}
                  {user.verificationStatus === "unverified" &&
                    "Verification required"}
                </Text>
              ) : null}
            </View>
          ) : null}

          <View style={styles.ctaRow}>
            <Pressable
              onPress={() => router.push("/profile/edit" as never)}
              style={[
                styles.pillBtn,
                {
                  backgroundColor: isDark ? colors.surface : "#FFFFFF",
                  borderColor: isDark ? colors.borderStrong : "#374151",
                  borderWidth: 1.2,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: "600",
                  color: colors.textPrimary,
                }}
              >
                Edit Profile
              </Text>
            </Pressable>

            <Pressable
              onPress={() =>
                router.push(
                  (isFemale
                    ? "/withdraw/request"
                    : "/recharge/amount") as never,
                )
              }
              style={[styles.pillBtn, { backgroundColor: "#4673F6" }]}
            >
              <Text
                style={{ fontSize: 15, fontWeight: "700", color: "#FFFFFF" }}
              >
                {isFemale ? "Withdraw" : "Add Balance"}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Menu Cards */}
        <MenuRow
          icon="refresh-circle-outline"
          label="Recents"
          onPress={() => router.push("/(tabs)/calls" as never)}
        />
        <MenuRow
          icon="swap-horizontal-outline"
          label={isFemale ? "Earnings & Transactions" : "Transactions"}
          onPress={() => router.push("/wallet/transactions" as never)}
        />
        <MenuRow
          icon="language-outline"
          label="Change Language"
          value={language}
          hideChevron
          onPress={() => router.push("/settings" as never)}
        />
        <MenuRow
          icon="star"
          label="Love ConnectX24? Rate us"
          iconColor="#F59E0B"
          onPress={handleRateUs}
        />
        <MenuRow
          icon="arrow-redo-outline"
          label="Share App"
          onPress={handleShare}
        />
        <MenuRow
          icon="mail-outline"
          label="Contact Us"
          onPress={handleContactUs}
        />

        {/* Footer */}
        <View style={{ alignItems: "center", paddingTop: 28, paddingBottom: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Ionicons
              name="shield-checkmark-outline"
              size={18}
              color="#22A047"
            />
            <Text
              style={{
                color: "#22A047",
                fontSize: 14,
                fontWeight: "700",
              }}
            >
              100% Safe and Private
            </Text>
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

function MenuRow({
  icon,
  label,
  value,
  onPress,
  iconColor,
  hideChevron,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  onPress: () => void;
  iconColor?: string;
  hideChevron?: boolean;
}) {
  const { colors, activeScheme } = useTheme();
  const isDark = activeScheme === "dark";

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        {
          backgroundColor: isDark ? colors.surface : "#FFFFFF",
          borderColor: isDark ? colors.border : "rgba(15, 23, 42, 0.04)",
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <Ionicons name={icon} size={22} color={iconColor ?? "#4673F6"} />
      <Text
        style={{
          flex: 1,
          fontSize: 16,
          fontWeight: "700",
          marginLeft: 14,
          color: colors.textPrimary,
        }}
      >
        {label}
      </Text>
      {value ? (
        <Text
          style={{
            color: "#4673F6",
            fontSize: 14,
            fontWeight: "600",
            marginRight: hideChevron ? 0 : 8,
          }}
        >
          {value}
        </Text>
      ) : null}
      {!hideChevron ? (
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
  },
  balanceChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 14,
    paddingRight: 5,
    paddingVertical: 6,
    borderRadius: 999,
  },
  plusCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 6,
  },
  heroCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 22,
    alignItems: "center",
    borderWidth: 1,
    shadowColor: "#1E293B",
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  avatarRing: {
    width: 94,
    height: 94,
    borderRadius: 47,
    backgroundColor: "#C7D2FE",
    alignItems: "center",
    justifyContent: "center",
  },
  ctaRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 18,
    width: "100%",
  },
  pillBtn: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginBottom: 10,
    paddingHorizontal: 16,
    paddingVertical: 17,
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: "#1E293B",
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
});
