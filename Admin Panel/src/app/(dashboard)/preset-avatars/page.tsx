import type { Metadata } from "next";
import { PresetAvatarsView } from "@/module/preset-avatars";

export const metadata: Metadata = {
  title: "Preset Avatar Master",
  description: "Manage gender-based preset avatar icons for ConnectX24 users.",
};

export default function PresetAvatarsPage() {
  return <PresetAvatarsView />;
}
