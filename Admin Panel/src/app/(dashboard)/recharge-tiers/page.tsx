import { Metadata } from "next";
import { RechargeTiersView } from "@/module/recharge-tiers";

export const metadata: Metadata = {
  title: "Recharge Bonus Tiers | Connect24x Admin",
  description:
    "Configure amount threshold master rules for automatic recharge cashback bonuses.",
};

export default function RechargeTiersPage() {
  return (
    <div className="w-full">
      <RechargeTiersView />
    </div>
  );
}
