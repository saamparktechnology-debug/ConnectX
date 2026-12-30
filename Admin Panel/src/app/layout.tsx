import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  preload: true,
  variable: "--font-inter",
});

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://admin.connectx24.com";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#090d16" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: "ConnectX24",
  title: {
    default: "ConnectX24 Admin Console",
    template: "%s | ConnectX24",
  },
  description:
    "ConnectX24 operations, voice KYC, wallet ledger, recharge bonus tiers, preset avatars, and payout administration console.",
  keywords: ["ConnectX24", "voice calling", "admin console", "companion platform"],
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
  openGraph: {
    type: "website",
    siteName: "ConnectX24",
    title: "ConnectX24 Admin Console",
    description:
      "Manage ConnectX24 users, voice KYC, recharges, withdrawals, and monthly targets.",
    url: siteUrl,
  },
  twitter: {
    card: "summary",
    title: "ConnectX24 Admin Console",
    description:
      "Manage ConnectX24 users, voice KYC, recharges, withdrawals, and monthly targets.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={inter.variable}>
      <body
        className={`${inter.className} bg-background text-foreground antialiased`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
