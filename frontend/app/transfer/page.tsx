"use client";
import { useEffect, useState } from "react";
import { useWallet } from "@/lib/wallet-context";
import {
  getTransfers,
  getParcels,
  initiateTransfer,
  confirmTransfer,
  approveTransfer,
  executeTransfer,
  cancelTransfer,
} from "@/lib/api";
import StatusBadge from "@/components/StatusBadge";

interface Transfer {
  id: string;
  parcel_id: string;
  from_wallet: string;
  to_wallet: string;
  status: string;
  reason: string | null;
  created_at: string;
}

interface Parcel {
  parcel_id: string;
  owner_wallet: string;
  status: string;
}

export default function TransferPage() {
  const { address, role, connected } = useWallet();
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState({ parcel_id: "", to_wallet: "" });

  const load = () => {
    getTransfers().then(setTransfers).catch(console.error);
    getParcels().then(setParcels).catch(console.error);
  };

  useEffect(() => {
    if (connected) load();
  }, [connected]);

  const myParcels = parcels.filter((p) => p.owner_wallet === address);

  const handleInitiate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMsg("");
    try {
      await initiateTransfer(form, address!);
      setMsg("Transfer initiated successfully!");
      setForm({ parcel_id: "", to_wallet: "" });
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed");
    }
  };

  const action = async (fn: (id: string, wallet: string) => Promise<unknown>, id: string, label: string) => {
    setError("");
    setMsg("");
    try {
      await fn(id, address!);
      setMsg(`${label} successful!`);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : `${label} failed`);
    }
  };

  if (!connected) return <p className="text-center mt-10 text-gray-500">Connect wallet to continue.</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Ownership Transfers</h1>

      {msg && <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-lg text-sm">{msg}</div>}
      {error && <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg text-sm">{error}</div>}

      {/* Initiate Transfer Form */}
      <div className="bg-white rounded-lg shadow-sm border p-6">
        <h2 className="font-semibold text-gray-700 mb-4">Initiate Transfer</h2>
        <form onSubmit={handleInitiate} className="flex gap-4 items-end">
          <div className="flex-1">
            <label className="block text-sm text-gray-600 mb-1">Parcel ID</label>
            <select
              className="w-full border rounded-lg px-3 py-2 text-sm"
              value={form.parcel_id}
              onChange={(e) => setForm({ ...form, parcel_id: e.target.value })}
              required
            >
              <option value="">Select a parcel you own</option>
              {myParcels.map((p) => (
                <option key={p.parcel_id} value={p.parcel_id}>
                  {p.parcel_id} ({p.status})
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1">
            <label className="block text-sm text-gray-600 mb-1">Buyer Wallet Address</label>
            <input
              className="w-full border rounded-lg px-3 py-2 text-sm font-mono"
              placeholder="0x..."
              value={form.to_wallet}
              onChange={(e) => setForm({ ...form, to_wallet: e.target.value })}
              required
            />
          </div>
          <button type="submit" className="bg-indigo-600 text-white px-6 py-2 rounded-lg text-sm hover:bg-indigo-700">
            Initiate
          </button>
        </form>
      </div>

      {/* Transfer Workflow Info */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-800">
        <strong>Transfer Workflow:</strong> Seller initiates → Buyer confirms → Officer approves → Officer executes.
        Duplicate sales are automatically blocked.
      </div>

      {/* Transfers List */}
      <div className="bg-white rounded-lg shadow-sm border">
        <div className="p-4 border-b">
          <h2 className="font-semibold text-gray-700">All Transfers</h2>
        </div>
        <div className="divide-y">
          {transfers.map((t) => (
            <div key={t.id} className="p-4">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <span className="font-medium text-gray-900">{t.parcel_id}</span>
                  <StatusBadge status={t.status} />
                </div>
                <div className="flex items-center gap-2">
                  {/* Buyer can confirm */}
                  {t.status === "initiated" && t.to_wallet === address && (
                    <button
                      onClick={() => action(confirmTransfer, t.id, "Buyer confirmation")}
                      className="bg-orange-600 text-white px-3 py-1 rounded text-xs hover:bg-orange-700"
                    >
                      Confirm as Buyer
                    </button>
                  )}
                  {/* Officer can approve */}
                  {t.status === "buyer_confirmed" && (role === "officer" || role === "admin") && (
                    <button
                      onClick={() => action(approveTransfer, t.id, "Authority approval")}
                      className="bg-blue-600 text-white px-3 py-1 rounded text-xs hover:bg-blue-700"
                    >
                      Approve
                    </button>
                  )}
                  {/* Officer can execute */}
                  {t.status === "approved" && (role === "officer" || role === "admin") && (
                    <button
                      onClick={() => action(executeTransfer, t.id, "Transfer execution")}
                      className="bg-green-600 text-white px-3 py-1 rounded text-xs hover:bg-green-700"
                    >
                      Execute
                    </button>
                  )}
                  {/* Cancel button */}
                  {!["executed", "cancelled"].includes(t.status) && (
                    <button
                      onClick={() => action(cancelTransfer, t.id, "Cancellation")}
                      className="bg-gray-200 text-gray-700 px-3 py-1 rounded text-xs hover:bg-gray-300"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
              <div className="text-xs text-gray-500 font-mono">
                From: {t.from_wallet} → To: {t.to_wallet}
              </div>
              <div className="text-xs text-gray-400 mt-1">
                Created: {new Date(t.created_at).toLocaleString()}
              </div>
              {t.reason && <div className="text-xs text-red-500 mt-1">Reason: {t.reason}</div>}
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
