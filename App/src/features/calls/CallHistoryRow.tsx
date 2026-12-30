import type { CallHistoryRow as CallHistoryRowType } from "@/api/calls";
import { callsApi } from "@/api/calls";
import { userMessage } from "@/api/errors";
import { useAuthStore } from "@/auth/authStore";
import { useCallStore } from "@/features/calls/callStore";
import { showToast } from "@/lib/toast";
import { useTheme } from "@/theme";
import { Avatar, Text } from "@/ui";
import { Ionicons } from "@expo/vector-icons";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";

type Props = {
  call: CallHistoryRowType;
  onPress?: () => void;
  showNotify?: boolean;
};

function formatDurationHuman(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}

function formatActiveAgo(iso?: string | null): string {
  if (!iso) return "Recently active";
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "Active just now";
  if (mins < 60) return `Active ${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Active ${hrs} hour${hrs === 1 ? "" : "s"} ago`;
  const days = Math.floor(hrs / 24);
  return `Active ${days} day${days === 1 ? "" : "s"} ago`;
}

export function CallHistoryRow({ call, onPress, showNotify }: Props) {
  const { colors, activeScheme } = useTheme();
  const router = useRouter();
  const viewer = useAuthStore((s) => s.user);
  const startOutgoing = useCallStore((s) => s.startOutgoing);

  const isDark = activeScheme === "dark";
  const date = new Date(call.startTime);
  const timeStr = date.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  const durationStr = formatDurationHuman(call.durationSeconds);

  const notify = useMutation({
    mutationFn: async () => {
      const { post } = await import("@/api/client");
      return post<{ sent: number }>("/users/me/notify-online", {});
    },
    onSuccess: (res) => {
      showToast(
        res.sent > 0
          ? `Notified ${res.sent} caller${res.sent > 1 ? "s" : ""}`
          : "No recent callers to notify",
        "success",
      );
    },
    onError: (err) => showToast(userMessage(err), "error"),
  });

  const callBack = useMutation({
    mutationFn: () => callsApi.initiate(call.peerUuid),
    onSuccess: (data) => {
      startOutgoing({
        sessionUuid: data.sessionUuid,
        roomId: data.roomId,
        peerNickname: data.receiverNickname,
        peerUuid: data.receiverUuid,
        peerAvatarUrl: call.peerAvatar,
        token: data.callerToken,
      });
      router.push({
        pathname: "/call/outgoing",
        params: { sessionUuid: data.sessionUuid },
      });
    },
    onError: (err) => showToast(userMessage(err), "error"),
  });

  const showCallNow = viewer?.gender === "male" && Boolean(call.peerUuid);
  const isOnline = Boolean(call.peerIsOnline);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: isDark ? colors.surface : "#FFFFFF",
          borderColor: isDark ? colors.border : "rgba(15, 23, 42, 0.04)",
          opacity: pressed ? 0.94 : 1,
        },
      ]}
    >
      {/* Left Avatar + Status Dot + Status Pill */}
      <View style={styles.avatarWrap}>
        <Avatar uri={call.peerAvatar} name={call.peerNickname} size={52} />
        <View
          style={[
            styles.statusDot,
            {
              backgroundColor: isOnline ? "#22C55E" : "#9CA3AF",
              borderColor: isDark ? colors.surface : "#FFFFFF",
            },
          ]}
        />
        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: isDark ? colors.surfaceRaised : "#FFFFFF",
              borderColor: isOnline
                ? "#86EFAC"
                : isDark
                  ? colors.border
                  : "#E5E7EB",
            },
          ]}
        >
          <Text
            style={{
              fontSize: 10,
              fontWeight: "600",
              color: isOnline ? "#16A34A" : "#8E939E",
              lineHeight: 12,
            }}
          >
            {isOnline ? "Online" : "Offline"}
          </Text>
        </View>
      </View>

      {/* Center Details */}
      <View style={styles.center}>
        <Text
          numberOfLines={1}
          style={{
            fontSize: 16,
            fontWeight: "800",
            color: colors.textPrimary,
          }}
        >
          {call.peerNickname}
        </Text>

        <Text
          numberOfLines={1}
          style={{
            fontSize: 13,
            fontWeight: "500",
            color: isDark ? colors.textSecondary : "#374151",
            marginTop: 2,
          }}
        >
          {durationStr} · {timeStr}
        </Text>

        <Text
          numberOfLines={1}
          style={{
            fontSize: 12,
            fontWeight: "500",
            color: isOnline ? "#16A34A" : colors.textMuted,
            marginTop: 2,
          }}
        >
          {isOnline
            ? "Online now"
            : formatActiveAgo(call.peerLastSeenAt ?? call.endTime)}
        </Text>
      </View>

      {/* Right Circular Action Button */}
      {showCallNow ? (
        <Pressable
          onPress={(e) => {
            e.stopPropagation?.();
            if (callBack.isPending) return;
            if (!isOnline) {
              showToast("Companion is offline right now", "warning");
              return;
            }
            callBack.mutate();
          }}
          hitSlop={8}
          disabled={callBack.isPending}
          style={[
            styles.callCircle,
            {
              backgroundColor: isOnline
                ? "#4673F6"
                : isDark
                  ? colors.surfaceRaised
                  : "#B0B4BC",
              opacity: callBack.isPending ? 0.55 : 1,
            },
          ]}
        >
          <Ionicons name="call-outline" size={22} color="#FFFFFF" />
        </Pressable>
      ) : showNotify ? (
        <Pressable
          onPress={(e) => {
            e.stopPropagation?.();
            if (!notify.isPending) notify.mutate();
          }}
          hitSlop={8}
          style={[
            styles.callCircle,
            {
              backgroundColor: colors.primarySoft,
              opacity: notify.isPending ? 0.55 : 1,
            },
          ]}
        >
          <Ionicons
            name="megaphone-outline"
            size={20}
            color={colors.primary}
          />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: "#1E293B",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  avatarWrap: {
    width: 56,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: 6,
  },
  statusDot: {
    position: "absolute",
    top: 2,
    right: 2,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    borderWidth: 2,
  },
  statusPill: {
    position: "absolute",
    bottom: 0,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  center: {
    flex: 1,
    marginLeft: 14,
    marginRight: 10,
  },
  callCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
});
