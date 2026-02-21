"use client";
import { useEffect, useState } from "react";
import { useWallet } from "@/lib/wallet-context";
import { getStats, getParcels, getTransfers } from "@/lib/api";
import StatusBadge from "@/components/StatusBadge";
import Link from "next/link";

interface Stats {
  totalParcels: number;
  verifiedParcels: number;
  totalTransfers: number;
  pendingTransfers: number;
  totalUsers: number;
  migrationBatches: number;
  migratedRecords: number;
}

interface Parcel {
  parcel_id: string;
  owner_wallet: string;
  location: string;
  area_sqm: number;
  land_type: string;
  status: string;
}

interface Transfer {
  id: string;
  parcel_id: string;
  from_wallet: string;
  to_wallet: string;
  status: string;
  created_at: string;
}

export default function Dashboard() {
  const { connected, connectWallet, role, name } = useWallet();
  const [stats, setStats] = useState<Stats | null>(null);
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);

  useEffect(() => {
    if (!connected) return;
    getStats().then(setStats).catch(console.error);
    getParcels().then(setParcels).catch(console.error);
    getTransfers().then(setTransfers).catch(console.error);
  }, [connected]);

  if (!connected) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6">
        <h1 className="text-3xl font-bold text-gray-900">Hybrid Blockchain Land Registry</h1>
        <p className="text-gray-600 max-w-lg text-center">
          A government-style prototype demonstrating land registration, ownership transfers,
          immutable audit trails, and legacy data migration — powered by blockchain.
        </p>
        <div className="grid grid-cols-3 gap-4 text-center text-sm text-gray-500 mt-4">
          <div className="border rounded-lg p-4">
            <div className="font-semibold text-gray-700">Hybrid Architecture</div>
            <div>PostgreSQL + Blockchain</div>
          </div>
          <div className="border rounded-lg p-4">
            <div className="font-semibold text-gray-700">Role-Based Access</div>
            <div>Admin, Officer, Citizen</div>
          </div>
          <div className="border rounded-lg p-4">
            <div className="font-semibold text-gray-700">Fraud Prevention</div>
            <div>Duplicate detection & chain validation</div>
          </div>
        </div>
        <button
          onClick={connectWallet}
          className="bg-indigo-600 text-white px-8 py-3 rounded-lg text-lg hover:bg-indigo-700 transition mt-4"
        >
          Connect Wallet to Start
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500">Welcome, {name} ({role})</p>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: "Total Parcels", value: stats.totalParcels, color: "text-indigo-600" },
            { label: "Verified", value: stats.verifiedParcels, color: "text-green-600" },
            { label: "Pending Transfers", value: stats.pendingTransfers, color: "text-orange-600" },
            { label: "Migrated Records", value: stats.migratedRecords, color: "text-purple-600" },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-lg shadow-sm border p-4">
              <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
              <div className="text-sm text-gray-500">{s.label}</div>
            </div>
          ))}
        </div>
      )}

      <div className="bg-white rounded-lg shadow-sm border p-4">
        <h2 className="font-semibold text-gray-700 mb-3">Quick Actions</h2>
        <div className="flex gap-3 flex-wrap">
          <Link href="/register" className="bg-indigo-50 text-indigo-700 px-4 py-2 rounded-lg text-sm hover:bg-indigo-100">
            Register Land
          </Link>
          <Link href="/transfer" className="bg-blue-50 text-blue-700 px-4 py-2 rounded-lg text-sm hover:bg-blue-100">
            View Transfers
          </Link>
          <Link href="/history" className="bg-green-50 text-green-700 px-4 py-2 rounded-lg text-sm hover:bg-green-100">
            Ownership History
          </Link>
          {role === "admin" && (
            <Link href="/migration" className="bg-purple-50 text-purple-700 px-4 py-2 rounded-lg text-sm hover:bg-purple-100">
              Migration Dashboard
            </Link>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border">
        <div className="p-4 border-b">
          <h2 className="font-semibold text-gray-700">Recent Land Parcels</h2>
        </div>
        <div className="divide-y">
          {parcels.slice(0, 5).map((p) => (
            <div key={p.parcel_id} className="p-4 flex items-center justify-between">
              <div>
                <div className="font-medium text-gray-900">{p.parcel_id}</div>
                <div className="text-sm text-gray-500">{p.location}</div>
                <div className="text-xs text-gray-400 font-mono mt-1">{p.owner_wallet}</div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm text-gray-500">{p.area_sqm} sqm</span>
                <StatusBadge status={p.status} />
              </div>
            </div>
          ))}
          {parcels.length === 0 && (
            <div className="p-4 text-sm text-gray-500 text-center">No parcels registered yet.</div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border">
        <div className="p-4 border-b">
          <h2 className="font-semibold text-gray-700">Recent Transfers</h2>
        </div>
        <div className="divide-y">
          {transfers.slice(0, 5).map((t) => (
            <div key={t.id} className="p-4 flex items-center justify-between">
              <div>
                <div className="font-medium text-gray-900">{t.parcel_id}</div>
                <div className="text-xs text-gray-400 font-mono">
                  {t.from_wallet.slice(0, 10)}... → {t.to_wallet.slice(0, 10)}...
                </div>
              </div>
              <StatusBadge status={t.status} />
            </div>
          ))}
          {transfers.length === 0 && (
            <div className="p-4 text-sm text-gray-500 text-center">No transfers yet.</div>
          )}
        </div>
      </div>
    </div>
  );
}
