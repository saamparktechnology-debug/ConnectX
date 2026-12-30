import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ConnectX24 Admin Console",
    short_name: "ConnectX24",
    description: "ConnectX24 voice calling and companion platform administration.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#090d16",
    theme_color: "#3b6df5",
  };
}
