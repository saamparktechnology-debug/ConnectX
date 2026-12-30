import type { WithdrawalStatus } from "@/api/withdrawals";
import { useAuthStore } from "@/auth/authStore";
import { TransactionRow } from "@/features/wallet/TransactionRow";
import { useWalletHistory } from "@/features/wallet/useWalletHistory";
import { useWithdrawalHistory } from "@/features/wallet/useWithdrawalHistory";
import { useTheme } from "@/theme";
import { Card, Screen, Text } from "@/ui";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";

export default function TransactionsScreen() {
  const router = useRouter();
  const { colors, spacing, activeScheme } = useTheme();
  const isDark = activeScheme === "dark";
  const user = useAuthStore((s) => s.user);
  const isFemale = user?.gender === "female";

  const {
    data: txs,
    isLoading,
    refetch: refetchHistory,
    isRefetching: refetchingHistory,
  } = useWalletHistory(50, 0);

  const {
    data: withdrawals,
    refetch: refetchWithdrawals,
    isRefetching: refetchingWithdrawals,
  } = useWithdrawalHistory(50, 0);

  useFocusEffect(
    useCallback(() => {
      refetchHistory();
      refetchWithdrawals();
    }, [refetchHistory, refetchWithdrawals]),
  );

  const statusById = useMemo(() => {
    const map = new Map<number, WithdrawalStatus>();
    withdrawals?.withdrawals?.forEach((w) => {
      map.set(w.id, w.status);
    });
    return map;
  }, [withdrawals]);

  return (
    <Screen padded={false}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </Pressable>
        <Text
          style={{
            fontSize: 20,
            fontWeight: "800",
            marginLeft: 10,
            color: colors.textPrimary,
          }}
        >
          Transactions
        </Text>
      </View>

      {isLoading ? (
        <View style={{ paddingTop: spacing["3xl"], alignItems: "center" }}>
          <ActivityIndicator color="#4673F6" />
        </View>
      ) : (
        <FlatList
          data={txs ?? []}
          keyExtractor={(item) => item.uuid}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: spacing["3xl"],
          }}
          refreshControl={
            <RefreshControl
              refreshing={refetchingHistory || refetchingWithdrawals}
              onRefresh={() => {
                refetchHistory();
                refetchWithdrawals();
              }}
              tintColor="#4673F6"
            />
          }
          renderItem={({ item }) => {
            const withdrawalStatus =
              item.type === "withdrawal"
                ? (statusById.get(item.reference_id) ?? null)
                : null;
            return (
              <View
                style={[
                  styles.txCard,
                  {
                    backgroundColor: isDark ? colors.surface : "#FFFFFF",
                    borderColor: isDark
                      ? colors.border
                      : "rgba(15, 23, 42, 0.04)",
                  },
                ]}
              >
                <TransactionRow
                  txn={item}
                  withdrawalStatus={withdrawalStatus}
                />
              </View>
            );
          }}
          ListEmptyComponent={
            <Card>
              <Text variant="bodyStrong">No transactions yet</Text>
              <Text
                variant="caption"
                color="textSecondary"
                style={{ marginTop: spacing.xs }}
              >
                {isFemale
                  ? "Your call earnings, bonuses, and withdrawals will appear here."
                  : "Your joining bonus, recharges, and call history will appear here."}
              </Text>
            </Card>
          }
          showsVerticalScrollIndicator={false}
        />
      )}
    </Screen>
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
  txCard: {
    borderRadius: 16,
    paddingHorizontal: 14,
    marginBottom: 10,
    borderWidth: 1,
    shadowColor: "#1E293B",
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
});
