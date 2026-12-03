import type { Metadata } from "next";

import "./globals.css";

import Navbar from "@/components/layout/Navbar";
import BottomNav from "@/components/layout/BottomNav";
import Providers from "@/components/providers";

export const metadata: Metadata = {
  title: {
    default: "ROBIX | Trade NFT Floors",
    template: "%s | ROBIX",
  },

  applicationName: "ROBIX",

  description:
    "Trade NFT floor prices with leverage. Open long and short positions on your favorite NFT collections with ROBIX.",

  icons: {
    icon: "/icon.png",
    apple: "/icon.png",
  },

  openGraph: {
    title: "ROBIX | Trade NFT Floors",
    description: "A decentralized NFT perpetual trading platform.",
    siteName: "ROBIX",
    type: "website",
  },

  twitter: {
    card: "summary",
    title: "ROBIX | Trade NFT Floors",
    description: "Long or short your favorite NFT collections on ROBIX.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body
        suppressHydrationWarning
        className="min-h-screen overflow-x-hidden bg-[#05050A] text-white"
      >
        <Providers>
          <Navbar />

          <main className="min-h-screen w-full pt-20 pb-32">{children}</main>

          <BottomNav />
        </Providers>
      </body>
    </html>
  );
}
