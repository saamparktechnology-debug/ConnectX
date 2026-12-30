"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  CreditCard,
  PhoneCall,
  ShieldCheck,
  Banknote,
  Star,
  Users,
  TrendingUp,
  Activity,
  BookOpen,
  Gift,
  Percent,
  ShieldAlert,
  UserCheck,
  Clock,
  Trophy,
} from "lucide-react";
import { apiClient } from "@/lib/api";
import { StatsGrid } from "@/components/common/StatsGrid";

interface DashboardMetrics {
  totalUsers: number;
  maleUsers: number;
  femaleUsers: number;
  onlineCompanions: number;
  suspendedUsers: number;
  newUsersToday: number;
  activeLiveCalls: number;
  pendingKycCount: number;
  pendingWithdrawalCount: number;
  pendingWithdrawalAmount: string;
  totalPaidWithdrawals: string;
  paidWithdrawalCount: number;
  totalPlatformMargin: string;
  totalCalls: number;
  totalBilledMinutes: number;
  callsToday: number;
  revenueToday: string;
  totalGrossRecharged: string;
  rechargesToday: string;
  rechargesTodayCount: number;
  flaggedReviewsCount: number;
  activePromotions: number;
  activeRechargeTiers: number;
}

const fmtInr = (val?: string | number) =>
  `₹${parseFloat(String(val || "0")).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function DashboardOverviewPage() {
  const { data: metrics, isLoading } = useQuery<DashboardMetrics>({
    queryKey: ["admin", "dashboard", "metrics"],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: DashboardMetrics;
        error: null;
      }>("/admin/dashboard/overview");
      return res.data.data;
    },
    refetchInterval: 15000,
  });

  const quickModules = [
    {
      href: "/users/male",
      title: "Male Users",
      desc: "Callers, wallet balances & suspension",
      badge: `${metrics?.maleUsers ?? 0}`,
      icon: Users,
    },
    {
      href: "/users/female",
      title: "Female Companions",
      desc: "Online status, categories & KYC",
      badge: `${metrics?.onlineCompanions ?? 0} online / ${metrics?.femaleUsers ?? 0}`,
      icon: UserCheck,
    },
    {
      href: "/verification",
      title: "Voice KYC Queue",
      desc: "Review pending companion voice notes",
      badge: `${metrics?.pendingKycCount ?? 0} pending`,
      icon: ShieldCheck,
    },
    {
      href: "/withdrawals",
      title: "UPI Withdrawals",
      desc: "Settle companion payout requests",
      badge: `${metrics?.pendingWithdrawalCount ?? 0} pending`,
      icon: Banknote,
    },
    {
      href: "/recharges",
      title: "PayU Recharges",
      desc: "Gateway transactions & manual reconcile",
      badge: fmtInr(metrics?.totalGrossRecharged),
      icon: CreditCard,
    },
    {
      href: "/recharge-tiers",
      title: "Recharge Bonus Tiers",
      desc: "Amount threshold cashback master",
      badge: `${metrics?.activeRechargeTiers ?? 0} active`,
      icon: Percent,
    },
    {
      href: "/calls",
      title: "Call Sessions",
      desc: "Billed minutes, margins & live logs",
      badge: `${metrics?.totalCalls ?? 0} calls`,
      icon: PhoneCall,
    },
    {
      href: "/ledger",
      title: "Financial Ledger",
      desc: "Double-entry credits, debits & adjustments",
      badge: "Ledger",
      icon: BookOpen,
    },
    {
      href: "/targets",
      title: "Monthly Prize Targets",
      desc: "Companion monthly minute milestones",
      badge: "Targets",
      icon: Trophy,
    },
    {
      href: "/promotions",
      title: "Promotions",
      desc: "Welcome & campaign bonus grants",
      badge: `${metrics?.activePromotions ?? 0} active`,
      icon: Gift,
    },
    {
      href: "/reviews",
      title: "Flagged Reviews",
      desc: "Low ratings & safety moderation",
      badge: `${metrics?.flaggedReviewsCount ?? 0} flagged`,
      icon: Star,
    },
    {
      href: "/audit-logs",
      title: "Audit Logs",
      desc: "Admin actions & compliance trail",
      badge: "Trail",
      icon: ShieldAlert,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-5 flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Platform Operations Hub
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Live telecommunication metrics, queue triage states, and financial
            margins.
          </p>
        </div>

        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-500 text-xs font-mono font-semibold">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          <span>{metrics?.activeLiveCalls ?? 0} Live Ongoing Calls</span>
        </div>
      </div>

      {/* Row 1: Financial & Revenue KPIs */}
      <StatsGrid
        isLoading={isLoading}
        items={[
          {
            label: "Platform Retained Margin",
            value: fmtInr(metrics?.totalPlatformMargin),
            sublabel: `Today: ${fmtInr(metrics?.revenueToday)}`,
            tone: "primary",
            icon: <TrendingUp className="h-4 w-4 text-emerald-500" />,
          },
          {
            label: "Gross Wallet Recharges",
            value: fmtInr(metrics?.totalGrossRecharged),
            sublabel: `Today: ${fmtInr(metrics?.rechargesToday)} (${metrics?.rechargesTodayCount ?? 0} orders)`,
            tone: "emerald",
            icon: <CreditCard className="h-4 w-4 text-emerald-500" />,
          },
          {
            label: "Pending UPI Payouts",
            value: fmtInr(metrics?.pendingWithdrawalAmount),
            sublabel: `${metrics?.pendingWithdrawalCount ?? 0} requests · Paid: ${fmtInr(metrics?.totalPaidWithdrawals)}`,
            tone: "amber",
            icon: <Banknote className="h-4 w-4 text-amber-500" />,
          },
          {
            label: "Total Call Volume",
            value: `${(metrics?.totalBilledMinutes ?? 0).toLocaleString("en-IN")} min`,
            sublabel: `${metrics?.totalCalls ?? 0} total calls · ${metrics?.callsToday ?? 0} today`,
            tone: "sky",
            icon: <Clock className="h-4 w-4 text-sky-500" />,
          },
        ]}
      />

      {/* Row 2: Users, Companions & Triage KPIs */}
      <StatsGrid
        isLoading={isLoading}
        items={[
          {
            label: "Total Users",
            value: (metrics?.totalUsers ?? 0).toLocaleString("en-IN"),
            sublabel: `${metrics?.maleUsers ?? 0} male · ${metrics?.femaleUsers ?? 0} female · +${metrics?.newUsersToday ?? 0} today`,
            icon: <Users className="h-4 w-4" />,
          },
          {
            label: "Online Companions",
            value: metrics?.onlineCompanions ?? 0,
            sublabel: `${metrics?.suspendedUsers ?? 0} suspended accounts`,
            tone: "emerald",
            icon: <Activity className="h-4 w-4 text-emerald-500" />,
          },
          {
            label: "Pending Voice KYC",
            value: metrics?.pendingKycCount ?? 0,
            sublabel: "Awaiting manual audio review",
            tone: (metrics?.pendingKycCount ?? 0) > 0 ? "amber" : "default",
            icon: <ShieldCheck className="h-4 w-4 text-amber-500" />,
          },
          {
            label: "Flagged Reviews",
            value: metrics?.flaggedReviewsCount ?? 0,
            sublabel: `${metrics?.activePromotions ?? 0} promos · ${metrics?.activeRechargeTiers ?? 0} bonus tiers`,
            tone: (metrics?.flaggedReviewsCount ?? 0) > 0 ? "rose" : "default",
            icon: <Star className="h-4 w-4 text-rose-500" />,
          },
        ]}
      />

      {/* Quick Module Navigation Grid */}
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
          Operational Modules
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {quickModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.href}
                href={mod.href}
                className="rounded-xl border border-border bg-card p-4 hover:border-primary/40 transition-colors flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {mod.title}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {mod.desc}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md bg-muted text-foreground whitespace-nowrap">
                  {mod.badge}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
