import { Metadata } from "next";
import { GenderUsersView } from "@/module/users/GenderUsersView";

export const metadata: Metadata = {
  title: "Female Users | Connect24x Admin",
  description: "Manage female companions, verification statuses, and earnings.",
};

export default function FemaleUsersPage() {
  return <GenderUsersView gender="female" />;
}
