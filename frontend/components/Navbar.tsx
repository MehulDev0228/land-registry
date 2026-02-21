"use client";
import Link from "next/link";
import { useWallet, DEMO_ACCOUNTS } from "@/lib/wallet-context";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard" },
  { href: "/register", label: "Register Land" },
  { href: "/transfer", label: "Transfers" },
  { href: "/history", label: "History" },
  { href: "/migration", label: "Migration" },
];

const ROLE_COLORS: Record<string, string> = {
  admin: "bg-red-100 text-red-800",
  officer: "bg-blue-100 text-blue-800",
  citizen: "bg-green-100 text-green-800",
};

export default function Navbar() {
  const { address, name, role, connected, connectWallet, switchAccount, disconnect } = useWallet();

  return (
    <nav className="bg-white shadow-sm border-b">
      <div className="max-w-7xl mx-auto px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/" className="text-lg font-bold text-gray-900">
              🏛️ Land Registry
            </Link>
            {connected && (
              <div className="flex gap-4">
                {NAV_ITEMS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="text-sm text-gray-600 hover:text-gray-900 transition-colors"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            {connected ? (
              <>
                <select
                  className="text-xs border rounded px-2 py-1 bg-gray-50"
                  value={address || ""}
                  onChange={(e) => switchAccount(e.target.value)}
                >
                  {DEMO_ACCOUNTS.map((acc) => (
                    <option key={acc.address} value={acc.address}>
                      {acc.name} ({acc.role})
                    </option>
                  ))}
                </select>
                <span className={`text-xs px-2 py-1 rounded-full font-medium ${ROLE_COLORS[role] || ""}`}>
                  {role}
                </span>
                <span className="text-xs text-gray-500 font-mono">
                  {address?.slice(0, 6)}...{address?.slice(-4)}
                </span>
                <button onClick={disconnect} className="text-xs text-red-500 hover:text-red-700">
                  Disconnect
                </button>
              </>
            ) : (
              <button
                onClick={connectWallet}
                className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-indigo-700 transition"
              >
                Connect Wallet
              </button>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
