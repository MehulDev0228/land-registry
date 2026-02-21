import type { Metadata } from "next";
import "./globals.css";
import { WalletProvider } from "@/lib/wallet-context";
import Navbar from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Hybrid Blockchain Land Registry",
  description: "Government-style land registry prototype with blockchain audit layer",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-gray-50 min-h-screen">
        <WalletProvider>
          <Navbar />
          <main className="max-w-7xl mx-auto px-4 py-6">{children}</main>
        </WalletProvider>
      </body>
    </html>
  );
}
