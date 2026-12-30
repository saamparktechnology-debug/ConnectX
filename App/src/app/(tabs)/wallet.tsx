import type { WithdrawalStatus } from "@/api/withdrawals";
import { useAuthStore } from "@/auth/authStore";
import { WalletRechargeView } from "@/features/recharge/WalletRechargeView";
import { TransactionRow } from "@/features/wallet/TransactionRow";
import { useBalance } from "@/features/wallet/useBalance";
import { useWalletHistory } from "@/features/wallet/useWalletHistory";
import { useWithdrawalHistory } from "@/features/wallet/useWithdrawalHistory";
import { formatMoney } from "@/lib/format";
import { useTheme } from "@/theme";
import { Button, Card, Screen, Text } from "@/ui";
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

export default function WalletScreen() {
  const user = useAuthStore((s) => s.user);
  const isFemale = user?.gender === "female";

  if (!isFemale) {
    return <WalletRechargeView showBack={false} />;
  }

  return <FemaleEarningsScreen />;
}

function FemaleEarningsScreen() {
  const router = useRouter();
  const { spacing, colors, activeScheme } = useTheme();
  const isDark = activeScheme === "dark";

  const {
    data: balance,
    isLoading: loadingBalance,
    refetch: refetchBalance,
    isRefetching: refetchingBalance,
  } = useBalance();

  const {
    data: txs,
    isLoading: loadingHistory,
    refetch: refetchHistory,
    isRefetching: refetchingHistory,
  } = useWalletHistory(30, 0);

  const {
    data: withdrawals,
    refetch: refetchWithdrawals,
    isRefetching: refetchingWithdrawals,
  } = useWithdrawalHistory(30, 0);

  useFocusEffect(
    useCallback(() => {
      refetchBalance();
      refetchHistory();
      refetchWithdrawals();
    }, [refetchBalance, refetchHistory, refetchWithdrawals]),
  );

  const statusById = useMemo(() => {
    const map = new Map<number, WithdrawalStatus>();
    withdrawals?.withdrawals?.forEach((w) => {
      map.set(w.id, w.status);
    });
    return map;
  }, [withdrawals]);

  const refresh = () => {
    refetchBalance();
    refetchHistory();
    refetchWithdrawals();
  };

  return (
    <Screen padded={false}>
      <View style={styles.topBar}>
        <Text
          style={{
            fontSize: 21,
            fontWeight: "800",
            color: colors.textPrimary,
            flex: 1,
          }}
        >
          Earnings
        </Text>
        <Pressable
          onPress={() => router.push("/withdraw/history" as never)}
          style={[
            styles.txnPill,
            {
              borderColor: "#4673F6",
              backgroundColor: isDark
                ? "rgba(70, 115, 246, 0.14)"
                : "rgba(255, 255, 255, 0.75)",
            },
          ]}
        >
          <Ionicons name="receipt-outline" size={14} color="#4673F6" />
          <Text
            style={{
              color: "#4673F6",
              fontSize: 13,
              fontWeight: "700",
              marginLeft: 6,
            }}
          >
            Withdrawals
          </Text>
        </Pressable>
      </View>

      <View
        style={[
          styles.balanceCard,
          {
            backgroundColor: isDark ? colors.surface : "#FFFFFF",
            borderColor: isDark ? colors.border : "rgba(15, 23, 42, 0.05)",
          },
        ]}
      >
        <Text variant="caption" color="textSecondary">
          Available balance
        </Text>

        {loadingBalance ? (
          <ActivityIndicator
            color="#4673F6"
            style={{ marginTop: spacing.md }}
          />
        ) : (
          <Text
            variant="display"
            style={{ marginTop: spacing.xs, color: "#4673F6" }}
          >
            {formatMoney(balance?.balance ?? "0")}
          </Text>
        )}

        <View style={{ marginTop: spacing.lg }}>
          <Button
            label="Withdraw to UPI"
            variant="rose"
            onPress={() => router.push("/withdraw/request" as never)}
          />
        </View>
      </View>

      <Text
        variant="h3"
        style={{ marginHorizontal: 16, marginBottom: spacing.md }}
      >
        Recent activity
      </Text>

      {loadingHistory ? (
        <View style={{ paddingTop: spacing.xl, alignItems: "center" }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={txs ?? []}
          keyExtractor={(item) => item.uuid}
          renderItem={({ item }) => {
            const withdrawalStatus =
              item.type === "withdrawal"
                ? (statusById.get(item.reference_id) ?? null)
                : null;
            return (
              <View style={{ paddingHorizontal: 16 }}>
                <TransactionRow
                  txn={item}
                  withdrawalStatus={withdrawalStatus}
                />
              </View>
            );
          }}
          contentContainerStyle={{ paddingBottom: spacing["3xl"] }}
          refreshControl={
            <RefreshControl
              refreshing={
                refetchingBalance || refetchingHistory || refetchingWithdrawals
              }
              onRefresh={refresh}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={{ paddingHorizontal: 16 }}>
              <Card>
                <Text variant="bodyStrong">No transactions yet</Text>
                <Text
                  variant="caption"
                  color="textSecondary"
                  style={{ marginTop: spacing.xs }}
                >
                  Calls you receive and bonuses will show up here.
                </Text>
              </Card>
            </View>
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
  txnPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1.2,
  },
  balanceCard: {
    marginHorizontal: 16,
    marginBottom: 18,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    shadowColor: "#1E293B",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
});
