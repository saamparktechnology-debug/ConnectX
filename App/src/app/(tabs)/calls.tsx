import type {
  CallHistoryDirection,
  CallHistoryRow as CallHistoryRowType,
} from "@/api/calls";
import { useAuthStore } from "@/auth/authStore";
import { CallHistoryRow } from "@/features/calls/CallHistoryRow";
import { useCallHistory } from "@/features/calls/useCallHistory";
import { useTheme } from "@/theme";
import { Card, Input, Screen, Text } from "@/ui";
import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  Switch,
  View,
} from "react-native";

type Filter = CallHistoryDirection;

const ALL_FILTERS: {
  key: Filter;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: "all", label: "All Calls", icon: "list-outline" },
  { key: "outgoing", label: "Outgoing", icon: "arrow-up-circle-outline" },
  { key: "incoming", label: "Incoming", icon: "arrow-down-circle-outline" },
  { key: "missed", label: "Missed", icon: "close-circle-outline" },
  { key: "starred", label: "Starred", icon: "star-outline" },
];

export default function CallsScreen() {
  const { spacing, colors, radius } = useTheme();
  const user = useAuthStore((s) => s.user);
  const isFemale = user?.gender === "female";

  const visibleFilters = useMemo(
    () =>
      isFemale
        ? ALL_FILTERS
        : ALL_FILTERS.filter(
            (f) => f.key !== "incoming" && f.key !== "outgoing",
          ),
    [isFemale],
  );

  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selected, setSelected] = useState<CallHistoryRowType | null>(null);

  const {
    data,
    isLoading,
    refetch,
    isRefetching,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useCallHistory(filter, search, onlineOnly);

  const calls = data?.pages.flatMap((p) => p.calls) ?? [];

  const sections = useMemo(() => {
    const map = new Map<string, CallHistoryRowType[]>();
    for (const c of calls) {
      const d = new Date(c.startTime);
      const key = d.toLocaleDateString("en-US", {
        month: "short",
        day: "2-digit",
        year: "numeric",
      });
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(c);
    }
    return Array.from(map.entries()).map(([title, data]) => ({ title, data }));
  }, [calls]);

  const emptyCopy = (() => {
    if (onlineOnly) return "No online peers in recents";
    if (search) return "No matching calls";
    if (filter === "all") return "No recent calls yet";
    if (filter === "missed") return "No missed calls";
    if (filter === "starred") return "No starred calls";
    return `No ${filter} calls`;
  })();

  const onEndReached = () => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  };

  return (
    <Screen padded={false}>
      {/* Clean Header matching reference screenshot */}
      <View style={styles.header}>
        <Text
          style={{
            fontSize: 22,
            fontWeight: "800",
            color: colors.textPrimary,
            flex: 1,
          }}
        >
          Recents
        </Text>

        <View style={styles.headerRight}>
          <Text
            style={{
              fontSize: 14,
              fontWeight: "700",
              color: "#4673F6",
              marginRight: 6,
            }}
          >
            Online
          </Text>
          <Switch
            value={onlineOnly}
            onValueChange={setOnlineOnly}
            trackColor={{ false: "#D1D5DB", true: "#BFD1FF" }}
            thumbColor={onlineOnly ? "#4673F6" : "#FFFFFF"}
          />
          <Pressable
            onPress={() => setMenuOpen(true)}
            hitSlop={10}
            style={{ marginLeft: 8, padding: 4 }}
          >
            <Ionicons
              name="ellipsis-vertical"
              size={20}
              color={colors.textPrimary}
            />
          </Pressable>
        </View>
      </View>

      {/* Active filter indicator pill if search or non-default filter is set */}
      {(filter !== "all" || search.trim().length > 0) && (
        <View style={styles.activeFilterRow}>
          {filter !== "all" ? (
            <Pressable
              onPress={() => setFilter("all")}
              style={[
                styles.activeChip,
                { backgroundColor: colors.primarySoft },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: colors.primary,
                }}
              >
                {visibleFilters.find((f) => f.key === filter)?.label ?? filter}
              </Text>
              <Ionicons
                name="close"
                size={14}
                color={colors.primary}
                style={{ marginLeft: 4 }}
              />
            </Pressable>
          ) : null}
          {search.trim().length > 0 ? (
            <Pressable
              onPress={() => setSearch("")}
              style={[
                styles.activeChip,
                { backgroundColor: colors.primarySoft },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: colors.primary,
                }}
              >
                “{search}”
              </Text>
              <Ionicons
                name="close"
                size={14}
                color={colors.primary}
                style={{ marginLeft: 4 }}
              />
            </Pressable>
          ) : null}
        </View>
      )}

      {isLoading ? (
        <View style={{ paddingTop: spacing["3xl"], alignItems: "center" }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : sections.length === 0 ? (
        <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
          <Card>
            <Text variant="bodyStrong">{emptyCopy}</Text>
            <Text
              variant="caption"
              color="textSecondary"
              style={{ marginTop: spacing.xs }}
            >
              {onlineOnly
                ? "Toggle Online off to view all recent calls."
                : filter === "starred"
                  ? "Calls you rate 4 or 5 stars show up here."
                  : isFemale
                    ? "When someone calls you, it will show up here."
                    : "Place your first call from the Home or Discover tab."}
            </Text>
          </Card>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.uuid}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                void refetch();
              }}
              tintColor={colors.primary}
            />
          }
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          contentContainerStyle={{ paddingBottom: spacing["3xl"] }}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section: { title } }) => (
            <Text
              style={{
                fontSize: 14,
                fontWeight: "700",
                color: colors.textSecondary,
                paddingHorizontal: 18,
                paddingTop: 12,
                paddingBottom: 10,
              }}
            >
              {title}
            </Text>
          )}
          renderItem={({ item }) => (
            <CallHistoryRow
              call={item}
              onPress={() => setSelected(item)}
              showNotify={isFemale && item.direction === "incoming"}
            />
          )}
          ListFooterComponent={
            isFetchingNextPage ? (
              <View
                style={{ paddingVertical: spacing.lg, alignItems: "center" }}
              >
                <ActivityIndicator color={colors.primary} />
              </View>
            ) : undefined
          }
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* Overflow Menu Modal (Filter + Search) */}
      <Modal
        visible={menuOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setMenuOpen(false)}
      >
        <Pressable
          style={[styles.backdrop, { backgroundColor: colors.overlay }]}
          onPress={() => setMenuOpen(false)}
        >
          <Pressable
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                borderTopLeftRadius: radius["2xl"],
                borderTopRightRadius: radius["2xl"],
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.lg,
                paddingBottom: spacing["2xl"],
              },
            ]}
            onPress={() => {}}
          >
            <View
              style={[styles.handle, { backgroundColor: colors.borderStrong }]}
            />
            <Text
              variant="h3"
              style={{ marginTop: spacing.md, marginBottom: spacing.md }}
            >
              Filter & Search Recents
            </Text>

            <Input
              placeholder="Search by name…"
              value={search}
              onChangeText={setSearch}
              autoCapitalize="none"
              autoCorrect={false}
              leftSlot={
                <Ionicons
                  name="search-outline"
                  size={18}
                  color={colors.textMuted}
                />
              }
              rightSlot={
                search ? (
                  <Pressable onPress={() => setSearch("")} hitSlop={8}>
                    <Ionicons
                      name="close-circle"
                      size={18}
                      color={colors.textMuted}
                    />
                  </Pressable>
                ) : undefined
              }
            />

            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 8,
                marginTop: spacing.md,
              }}
            >
              {visibleFilters.map((f) => {
                const active = filter === f.key;
                return (
                  <Pressable
                    key={f.key}
                    onPress={() => {
                      setFilter(f.key);
                      setMenuOpen(false);
                    }}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      height: 38,
                      paddingHorizontal: 14,
                      borderRadius: radius.full,
                      borderWidth: 1,
                      borderColor: active ? colors.primary : colors.border,
                      backgroundColor: active
                        ? colors.primary
                        : colors.surfaceRaised,
                    }}
                  >
                    <Ionicons
                      name={f.icon}
                      size={15}
                      color={active ? "#FFFFFF" : colors.textSecondary}
                    />
                    <Text
                      variant="caption"
                      color={active ? "textOnPrimary" : "textSecondary"}
                      style={{ marginLeft: 6 }}
                    >
                      {f.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={() => setMenuOpen(false)}
              style={{
                marginTop: spacing.lg,
                paddingVertical: spacing.md,
                alignItems: "center",
              }}
            >
              <Text variant="bodyStrong" color="primary">
                Done
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Call Details Bottom Sheet */}
      <Modal
        visible={!!selected}
        transparent
        animationType="slide"
        onRequestClose={() => setSelected(null)}
      >
        <Pressable
          style={[styles.backdrop, { backgroundColor: colors.overlay }]}
          onPress={() => setSelected(null)}
        >
          <Pressable
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                borderTopLeftRadius: radius["2xl"],
                borderTopRightRadius: radius["2xl"],
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.lg,
                paddingBottom: spacing["2xl"],
              },
            ]}
            onPress={() => {}}
          >
            <View
              style={[styles.handle, { backgroundColor: colors.borderStrong }]}
            />

            {selected ? (
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text
                  variant="h3"
                  style={{ marginTop: spacing.lg, marginBottom: spacing.md }}
                >
                  Call details
                </Text>

                <DetailRow label="With" value={selected.peerNickname} />
                <DetailRow
                  label="Date"
                  value={new Date(selected.startTime).toLocaleString("en-IN")}
                />
                <DetailRow
                  label="Duration"
                  value={`${Math.floor(selected.durationSeconds / 60)}m ${
                    selected.durationSeconds % 60
                  }s`}
                />
                <DetailRow
                  label="Billed minutes"
                  value={`${selected.billedMinutes} min`}
                />
                <DetailRow label="Status" value={selected.status} />
                {selected.myRating ? (
                  <DetailRow
                    label="Your rating"
                    value={`${selected.myRating}/5`}
                  />
                ) : null}

                <Pressable
                  onPress={() => setSelected(null)}
                  style={{
                    marginTop: spacing.lg,
                    paddingVertical: spacing.md,
                    alignItems: "center",
                  }}
                >
                  <Text variant="body" color="textMuted">
                    Close
                  </Text>
                </Pressable>
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        paddingVertical: 8,
      }}
    >
      <Text variant="body" color="textSecondary">
        {label}
      </Text>
      <Text variant="body">{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 10,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
  },
  activeFilterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 18,
    paddingBottom: 6,
  },
  activeChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  backdrop: { flex: 1, justifyContent: "flex-end" },
  sheet: { maxHeight: "80%", minHeight: 200 },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: "center" },
});
