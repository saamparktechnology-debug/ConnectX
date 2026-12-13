import { get } from "@/api/client";
import { userMessage } from "@/api/errors";
import type { WalletTransaction } from "@/api/wallet";
import type { WithdrawalStatus } from "@/api/withdrawals";
import { showToast } from "@/lib/toast";
import { useTheme } from "@/theme";
import { Text } from "@/ui";
import { Ionicons } from "@expo/vector-icons";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { StatusBadge } from "./StatusBadge";
import { labelForTxn, signedAmount } from "./formatTxn";

const ICONS: Record<WalletTransaction["type"], keyof typeof Ionicons.glyphMap> =
  {
    recharge: "arrow-down-circle",
    call_debit: "call",
    call_credit: "call",
    withdrawal: "arrow-up-circle",
    withdrawal_refund: "refresh-circle",
    promotion: "gift",
    admin_adjustment: "construct",
  };

type RechargeInvoice = {
  invoiceNumber: string;
  rechargeUuid: string;
  issuedAt: string;
  status: string;
  currency: string;
  baseAmount: string;
  taxAmount: string;
  totalAmount: string;
  paymentMethod: string;
  transactionId: string;
  customer: {
    publicId: string | null;
    name: string;
    phone: string;
  };
};

type Props = {
  txn: WalletTransaction;
  withdrawalStatus?: WithdrawalStatus | null;
};

export function TransactionRow({ txn, withdrawalStatus }: Props) {
  const { colors, spacing } = useTheme();
  const isCredit = txn.direction === "credit";
  const [downloading, setDownloading] = useState(false);

  const date = new Date(txn.created_at);
  const dateStr = date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

  const handleDownloadInvoice = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const inv = await get<RechargeInvoice>(
        `/recharges/${txn.reference_id}/invoice`,
      );
      const issuedDate = new Date(inv.issuedAt).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });

      const html = `
        <!doctype html>
        <html>
          <head>
            <meta charset="utf-8" />
            <style>
              body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 32px; color: #111827; }
              .header { display: flex; justify-content: space-between; border-bottom: 2px solid #E5E7EB; padding-bottom: 16px; margin-bottom: 24px; }
              .brand { font-size: 24px; font-weight: 800; color: #E8457C; }
              .meta { text-align: right; font-size: 13px; color: #4B5563; }
              .box { background: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 10px; padding: 16px; margin-bottom: 24px; font-size: 14px; }
              table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
              th, td { text-align: left; padding: 12px; border-bottom: 1px solid #E5E7EB; font-size: 14px; }
              th { background: #F3F4F6; }
              .right { text-align: right; }
              .total { font-size: 16px; font-weight: 800; }
              .footer { font-size: 12px; color: #6B7280; text-align: center; margin-top: 32px; }
            </style>
          </head>
          <body>
            <div class="header">
              <div>
                <div class="brand">Connect24x</div>
                <div style="font-size:13px;color:#6B7280;margin-top:4px;">Tax & Recharge Receipt</div>
              </div>
              <div class="meta">
                <div><strong>Invoice:</strong> ${inv.invoiceNumber}</div>
                <div><strong>Date:</strong> ${issuedDate}</div>
                <div><strong>Status:</strong> ${inv.status.toUpperCase()}</div>
              </div>
            </div>

            <div class="box">
              <div><strong>Billed To:</strong> ${inv.customer.name} (${inv.customer.publicId ?? ""})</div>
              <div style="margin-top:4px;"><strong>Phone:</strong> ${inv.customer.phone}</div>
              <div style="margin-top:4px;"><strong>Payment Gateway:</strong> ${inv.paymentMethod} · Txn ID: ${inv.transactionId}</div>
            </div>

            <table>
              <thead>
                <tr>
                  <th>Description</th>
                  <th class="right">Amount (${inv.currency})</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Wallet Recharge Credit</td>
                  <td class="right">₹${Number(inv.baseAmount).toFixed(2)}</td>
                </tr>
                <tr>
                  <td>Platform / GST Charges</td>
                  <td class="right">₹${Number(inv.taxAmount).toFixed(2)}</td>
                </tr>
                <tr class="total">
                  <td>Total Paid</td>
                  <td class="right">₹${Number(inv.totalAmount).toFixed(2)}</td>
                </tr>
              </tbody>
            </table>

            <div class="footer">This is a computer-generated recharge invoice from Connect24x.</div>
          </body>
        </html>
      `;

      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: "application/pdf",
          dialogTitle: `${inv.invoiceNumber}.pdf`,
          UTI: "com.adobe.pdf",
        });
      } else {
        showToast(`Invoice saved: ${inv.invoiceNumber}`, "success");
      }
    } catch (err) {
      showToast(userMessage(err), "error");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <View
      style={[
        styles.row,
        {
          borderBottomColor: colors.divider,
          paddingVertical: spacing.md,
        },
      ]}
    >
      <View
        style={[
          styles.icon,
          {
            backgroundColor: isCredit
              ? colors.successSoft
              : colors.surfaceRaised,
          },
        ]}
      >
        <Ionicons
          name={ICONS[txn.type] ?? "ellipse"}
          size={20}
          color={isCredit ? colors.success : colors.textSecondary}
        />
      </View>

      <View style={{ flex: 1, marginLeft: spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {labelForTxn(txn)}
          </Text>
          {withdrawalStatus ? (
            <View style={{ marginLeft: spacing.sm }}>
              <StatusBadge status={withdrawalStatus} />
            </View>
          ) : null}
        </View>
        <Text variant="small" color="textMuted">
          {dateStr}
        </Text>
      </View>

      <View style={{ alignItems: "flex-end", gap: 4 }}>
        <Text variant="bodyStrong" color={isCredit ? "success" : "textPrimary"}>
          {signedAmount(txn)}
        </Text>

        {txn.type === "recharge" ? (
          <Pressable
            onPress={handleDownloadInvoice}
            disabled={downloading}
            hitSlop={8}
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 999,
              backgroundColor: colors.primarySoft,
            }}
          >
            {downloading ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <>
                <Ionicons
                  name="download-outline"
                  size={12}
                  color={colors.primary}
                />
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: colors.primary,
                    marginLeft: 4,
                  }}
                >
                  Invoice
                </Text>
              </>
            )}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
});
