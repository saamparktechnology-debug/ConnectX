import { Metadata } from "next";
import { GenderUsersView } from "@/module/users/GenderUsersView";

export const metadata: Metadata = {
  title: "Male Users | ConnectX24 Admin",
  description: "Manage caller accounts and wallet balances.",
};

export default function MaleUsersPage() {
  return <GenderUsersView gender="male" />;
}
