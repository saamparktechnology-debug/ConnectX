import { userMessage } from "@/api/errors";
import { rechargesApi, type RechargeBonusTier } from "@/api/recharges";
import {
  computeBonusAmount,
  findMatchingBonusTier,
  useBonusTiers,
} from "@/features/recharge/useBonusTiers";
import { useBalance } from "@/features/wallet/useBalance";
import { formatMoney } from "@/lib/format";
import { showToast } from "@/lib/toast";
import { useTheme } from "@/theme";
import { Screen, Text } from "@/ui";
import { Ionicons } from "@expo/vector-icons";
import { useMutation } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";

const FALLBACK_PACK_AMOUNTS = [100, 200, 500, 1000];

function uuidv4(): string {
  try {
    return Crypto.randomUUID();
  } catch {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }
}

type PackCardModel = {
  key: string;
  amount: number;
  bonusPercent: number;
  badgeText: string | null;
  isFeatured: boolean;
};

type Props = {
  showBack?: boolean;
};

export function WalletRechargeView({ showBack = false }: Props) {
  const router = useRouter();
  const { colors, activeScheme } = useTheme();
  const isDark = activeScheme === "dark";

  const {
    data: balance,
    isLoading: loadingBalance,
    refetch: refetchBalance,
    isRefetching: refetchingBalance,
  } = useBalance();

  const {
    data: tiers = [],
    isLoading: loadingTiers,
    refetch: refetchTiers,
    isRefetching: refetchingTiers,
  } = useBonusTiers();

  useFocusEffect(
    useCallback(() => {
      refetchBalance();
      refetchTiers();
    }, [refetchBalance, refetchTiers]),
  );

  const packs: PackCardModel[] = useMemo(() => {
    if (tiers.length > 0) {
      return tiers.map((t: RechargeBonusTier) => ({
        key: String(t.id),
        amount: t.minAmount,
        bonusPercent: t.bonusPercent,
        badgeText: t.badgeText,
        isFeatured: t.isFeatured,
      }));
    }
    return FALLBACK_PACK_AMOUNTS.map((amt) => ({
      key: `amt-${amt}`,
      amount: amt,
      bonusPercent: 0,
      badgeText: null,
      isFeatured: false,
    }));
  }, [tiers]);

  const maxBonusPercent = useMemo(() => {
    return tiers.reduce((max, t) => Math.max(max, t.bonusPercent), 0);
  }, [tiers]);

  const [selectedAmount, setSelectedAmount] = useState<number | null>(null);
  const [customText, setCustomText] = useState("");

  useEffect(() => {
    if (selectedAmount === null && packs.length > 0) {
      const firstFeatured = packs.find((p) => p.isFeatured);
      setSelectedAmount((firstFeatured ?? packs[0]).amount);
    }
  }, [packs, selectedAmount]);

  const matchedTier = useMemo(
    () => findMatchingBonusTier(tiers, selectedAmount),
    [tiers, selectedAmount],
  );

  const extraBonus = useMemo(
    () => computeBonusAmount(selectedAmount, matchedTier),
    [selectedAmount, matchedTier],
  );

  const initiate = useMutation({
    mutationFn: () => {
      const idem = uuidv4();
      return rechargesApi.initiate(selectedAmount!, idem);
    },
    onSuccess: (data) => {
      router.push({
        pathname: "/recharge/webview",
        params: {
          url: data.payuCheckoutUrl,
          paramsJson: JSON.stringify(data.params),
          rechargeUuid: data.rechargeUuid,
        },
      });
    },
    onError: (err) => showToast(userMessage(err), "error"),
  });

  const handleSelectPack = (amt: number) => {
    setSelectedAmount(amt);
    setCustomText("");
  };

  const handleCustomChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, "");
    setCustomText(cleaned);
    const parsed = parseInt(cleaned, 10);
    if (!Number.isNaN(parsed) && parsed > 0) {
      setSelectedAmount(parsed);
    } else if (cleaned === "") {
      setSelectedAmount(packs[0]?.amount ?? null);
    }
  };

  const isValidAmount =
    selectedAmount !== null &&
    selectedAmount >= 100 &&
    selectedAmount <= 50000;

  return (
    <Screen padded={false}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        {/* Decorative subtle % watermarks in header area matching reference */}
        {!isDark ? (
          <View pointerEvents="none" style={styles.percentBgWrap}>
            <Text style={[styles.percentGlyph, { top: 4, left: 26, fontSize: 34, transform: [{ rotate: "-14deg" }] }]}>
              %
            </Text>
            <Text style={[styles.percentGlyph, { top: -8, left: 105, fontSize: 44, transform: [{ rotate: "16deg" }] }]}>
              %
            </Text>
            <Text style={[styles.percentGlyph, { top: 18, left: 180, fontSize: 28, transform: [{ rotate: "-18deg" }] }]}>
              %
            </Text>
            <Text style={[styles.percentGlyph, { top: 4, right: 95, fontSize: 40, transform: [{ rotate: "12deg" }] }]}>
              %
            </Text>
            <Text style={[styles.percentGlyph, { top: 46, right: 24, fontSize: 26, transform: [{ rotate: "-10deg" }] }]}>
              %
            </Text>
          </View>
        ) : null}

        {/* Top Bar */}
        <View style={styles.topBar}>
          {showBack ? (
            <Pressable
              onPress={() => router.back()}
              hitSlop={10}
              style={{ marginRight: 8 }}
            >
              <Ionicons
                name="chevron-back"
                size={26}
                color={colors.textPrimary}
              />
            </Pressable>
          ) : null}

          <Text
            style={{
              fontSize: 21,
              fontWeight: "800",
              color: colors.textPrimary,
              flex: 1,
            }}
          >
            Wallet
          </Text>

          <Pressable
            onPress={() => router.push("/wallet/transactions" as never)}
            style={[
              styles.txnPill,
              {
                borderColor: "#4673F6",
                backgroundColor: isDark
                  ? "rgba(70, 115, 246, 0.14)"
                  : "rgba(255, 255, 255, 0.7)",
              },
            ]}
          >
            <Ionicons name="swap-vertical" size={14} color="#4673F6" />
            <Text
              style={{
                color: "#4673F6",
                fontSize: 13,
                fontWeight: "700",
                marginLeft: 6,
              }}
            >
              Transactions
            </Text>
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 24 }}
          refreshControl={
            <RefreshControl
              refreshing={refetchingBalance || refetchingTiers}
              onRefresh={() => {
                refetchBalance();
                refetchTiers();
              }}
              tintColor={colors.primary}
            />
          }
        >
          {/* Flash Bonus Banner (shown dynamically when active bonus tiers exist) */}
          {maxBonusPercent > 0 ? (
            <LinearGradient
              colors={["#3A1244", "#22205A", "#19265C"]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.promoBanner}
            >
              <View style={styles.promoLeft}>
                <View style={styles.greenDotOuter}>
                  <View style={styles.greenDotInner} />
                </View>
                <Text
                  style={{
                    color: "#FFFFFF",
                    fontSize: 15,
                    fontWeight: "800",
                    marginLeft: 10,
                  }}
                >
                  Flash {maxBonusPercent}% Cashback
                </Text>
              </View>

              <View style={styles.promoPill}>
                <Ionicons name="alarm-outline" size={13} color="#FFFFFF" />
                <Text
                  style={{
                    color: "#FFFFFF",
                    fontSize: 11,
                    fontWeight: "700",
                    marginLeft: 4,
                  }}
                >
                  Active Offer
                </Text>
              </View>
            </LinearGradient>
          ) : null}

          {/* My Balance Card */}
          <View
            style={[
              styles.balanceCard,
              {
                backgroundColor: isDark ? colors.surface : "#FFFFFF",
                borderColor: isDark ? colors.border : "rgba(15, 23, 42, 0.05)",
              },
            ]}
          >
            <Text
              style={{
                fontSize: 15,
                fontWeight: "600",
                color: colors.textSecondary,
              }}
            >
              My Balance
            </Text>

            {loadingBalance ? (
              <ActivityIndicator color="#4673F6" size="small" />
            ) : (
              <Text
                style={{
                  fontSize: 22,
                  fontWeight: "800",
                  color: "#4673F6",
                }}
              >
                {formatMoney(balance?.balance ?? "0")}
              </Text>
            )}
          </View>

          {/* Add Balance Section Heading */}
          <Text
            style={{
              fontSize: 18,
              fontWeight: "800",
              color: colors.textPrimary,
              marginHorizontal: 16,
              marginTop: 20,
              marginBottom: 14,
            }}
          >
            Add Balance to Wallet
          </Text>

          {loadingTiers ? (
            <View style={{ paddingVertical: 32, alignItems: "center" }}>
              <ActivityIndicator color="#4673F6" />
            </View>
          ) : (
            <View style={styles.grid}>
              {packs.map((pack) => {
                const isSelected =
                  customText === "" && selectedAmount === pack.amount;

                if (pack.isFeatured) {
                  return (
                    <Pressable
                      key={pack.key}
                      onPress={() => handleSelectPack(pack.amount)}
                      style={[
                        styles.packCardFeatured,
                        {
                          backgroundColor: isDark ? colors.surface : "#FFFFFF",
                          borderColor: isSelected
                            ? "#4673F6"
                            : isDark
                              ? colors.border
                              : "rgba(15, 23, 42, 0.05)",
                          borderWidth: isSelected ? 2 : 1,
                        },
                      ]}
                    >
                      {/* Floating % Sale Pill */}
                      <View style={styles.saleBadge}>
                        <Text
                          style={{
                            color: "#FFFFFF",
                            fontSize: 11,
                            fontWeight: "800",
                          }}
                        >
                          {pack.badgeText || "% Sale"}
                        </Text>
                      </View>

                      <View style={styles.featuredTop}>
                        <Text
                          style={{
                            fontSize: 20,
                            fontWeight: "800",
                            color: "#4673F6",
                          }}
                        >
                          ₹{pack.amount}
                        </Text>
                      </View>

                      <View style={styles.featuredBottom}>
                        <Text
                          numberOfLines={1}
                          style={{
                            color: "#FFFFFF",
                            fontSize: 11.5,
                            fontWeight: "700",
                          }}
                        >
                          {pack.bonusPercent > 0
                            ? `+ Extra ${pack.bonusPercent}% Cashback`
                            : "Popular Pack"}
                        </Text>
                      </View>
                    </Pressable>
                  );
                }

                return (
                  <Pressable
                    key={pack.key}
                    onPress={() => handleSelectPack(pack.amount)}
                    style={[
                      styles.packCardStandard,
                      {
                        backgroundColor: isDark ? colors.surface : "#FFFFFF",
                        borderColor: isSelected
                          ? "#4673F6"
                          : isDark
                            ? colors.border
                            : "rgba(15, 23, 42, 0.05)",
                        borderWidth: isSelected ? 2 : 1,
                      },
                    ]}
                  >
                    <View style={styles.standardRow}>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            fontSize: 20,
                            fontWeight: "800",
                            color: "#4673F6",
                          }}
                        >
                          ₹{pack.amount}
                        </Text>
                        {pack.bonusPercent > 0 ? (
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: "700",
                              color: "#16A34A",
                              marginTop: 4,
                            }}
                          >
                            +{pack.bonusPercent}% Extra
                          </Text>
                        ) : (
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: "600",
                              color: colors.textMuted,
                              marginTop: 4,
                            }}
                          >
                            Instant credit
                          </Text>
                        )}
                      </View>

                      {pack.badgeText ? (
                        <View style={styles.valuePackBadge}>
                          <Text
                            numberOfLines={1}
                            style={{
                              color: "#FFFFFF",
                              fontSize: 10,
                              fontWeight: "800",
                            }}
                          >
                            {pack.badgeText}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* Custom Amount Input */}
          <View
            style={[
              styles.customCard,
              {
                backgroundColor: isDark ? colors.surface : "#FFFFFF",
                borderColor:
                  customText.length > 0
                    ? "#4673F6"
                    : isDark
                      ? colors.border
                      : "rgba(15, 23, 42, 0.05)",
              },
            ]}
          >
            <Text
              style={{
                fontSize: 13,
                fontWeight: "700",
                color: colors.textSecondary,
                marginBottom: 8,
              }}
            >
              Or enter custom amount (₹100 – ₹50,000)
            </Text>
            <View style={styles.customInputRow}>
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: "800",
                  color: "#4673F6",
                  marginRight: 6,
                }}
              >
                ₹
              </Text>
              <TextInput
                value={customText}
                onChangeText={handleCustomChange}
                placeholder="Enter amount"
                placeholderTextColor={colors.textMuted}
                keyboardType="number-pad"
                style={{
                  flex: 1,
                  fontSize: 16,
                  fontWeight: "700",
                  color: colors.textPrimary,
                  paddingVertical: 4,
                }}
              />
              {customText.length > 0 ? (
                <Pressable
                  onPress={() => {
                    setCustomText("");
                    setSelectedAmount(packs[0]?.amount ?? null);
                  }}
                  hitSlop={8}
                >
                  <Ionicons
                    name="close-circle"
                    size={18}
                    color={colors.textMuted}
                  />
                </Pressable>
              ) : null}
            </View>
          </View>
        </ScrollView>

        {/* Sticky Bottom Bar */}
        <View
          style={[
            styles.bottomDock,
            {
              backgroundColor: isDark ? colors.surface : "#FFFFFF",
              borderTopColor: isDark
                ? colors.border
                : "rgba(15, 23, 42, 0.06)",
            },
          ]}
        >
          {extraBonus > 0 ? (
            <Text
              style={{
                textAlign: "center",
                fontSize: 13,
                fontWeight: "700",
                color: isDark ? "#A5B4FC" : "#2E1A78",
                marginBottom: 10,
              }}
            >
              Get ₹{Number.isInteger(extraBonus) ? extraBonus : extraBonus.toFixed(2)} Extra cashback on this pack
            </Text>
          ) : isValidAmount ? (
            <Text
              style={{
                textAlign: "center",
                fontSize: 12,
                fontWeight: "600",
                color: colors.textSecondary,
                marginBottom: 10,
              }}
            >
              Total payable (incl. 4% tax): ₹
              {(selectedAmount! * 1.04).toFixed(2)}
            </Text>
          ) : null}

          <Pressable
            onPress={() => {
              if (!isValidAmount || initiate.isPending) return;
              initiate.mutate();
            }}
            disabled={!isValidAmount || initiate.isPending}
            style={({ pressed }) => [
              styles.addBalanceBtn,
              {
                opacity:
                  !isValidAmount || initiate.isPending
                    ? 0.55
                    : pressed
                      ? 0.9
                      : 1,
              },
            ]}
          >
            {initiate.isPending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text
                style={{
                  color: "#FFFFFF",
                  fontSize: 16,
                  fontWeight: "800",
                }}
              >
                Add Balance
              </Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  percentBgWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 110,
    overflow: "hidden",
  },
  percentGlyph: {
    position: "absolute",
    fontWeight: "900",
    color: "rgba(244, 63, 94, 0.16)",
  },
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
  promoBanner: {
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  promoLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  greenDotOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "rgba(34, 197, 94, 0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  greenDotInner: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: "#22C55E",
  },
  promoPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F04444",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  balanceCard: {
    marginHorizontal: 16,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    shadowColor: "#1E293B",
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    rowGap: 16,
  },
  packCardStandard: {
    width: "48.2%",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 16,
    minHeight: 84,
    justifyContent: "center",
    shadowColor: "#1E293B",
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  standardRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  valuePackBadge: {
    backgroundColor: "#F04444",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  packCardFeatured: {
    width: "48.2%",
    borderRadius: 16,
    overflow: "visible",
    shadowColor: "#1E293B",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  saleBadge: {
    position: "absolute",
    top: -10,
    right: 10,
    zIndex: 2,
    backgroundColor: "#1E2A8A",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  featuredTop: {
    paddingHorizontal: 14,
    paddingTop: 18,
    paddingBottom: 12,
  },
  featuredBottom: {
    backgroundColor: "#FF4757",
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
    paddingVertical: 7,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  customCard: {
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
  },
  customInputRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  bottomDock: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    borderTopWidth: 1,
    shadowColor: "#0F172A",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: -2 },
    elevation: 6,
  },
  addBalanceBtn: {
    height: 50,
    borderRadius: 999,
    backgroundColor: "#4673F6",
    alignItems: "center",
    justifyContent: "center",
  },
});
