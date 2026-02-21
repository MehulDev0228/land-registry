"use client";
import { useEffect, useState } from "react";
import { useWallet } from "@/lib/wallet-context";
import { getParcels, createParcel, verifyParcel, verifyHash } from "@/lib/api";
import StatusBadge from "@/components/StatusBadge";

interface Parcel {
  parcel_id: string;
  owner_wallet: string;
  location: string;
  area_sqm: number;
  land_type: string;
  status: string;
  document_hash: string | null;
  blockchain_tx_hash: string | null;
}

export default function RegisterPage() {
  const { address, role, connected } = useWallet();
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    parcel_id: "",
    owner_wallet: "",
    location: "",
    area_sqm: "",
    land_type: "residential",
  });

  const load = () => {
    getParcels().then(setParcels).catch(console.error);
  };

  useEffect(() => {
    if (connected) load();
  }, [connected]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMsg("");
    try {
      await createParcel(
        { ...form, area_sqm: parseFloat(form.area_sqm), owner_wallet: form.owner_wallet || address },
        address!
      );
      setMsg("Land parcel registered successfully!");
      setForm({ parcel_id: "", owner_wallet: "", location: "", area_sqm: "", land_type: "residential" });
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to register");
    }
  };

  const handleVerify = async (parcelId: string) => {
    setError("");
    setMsg("");
    try {
      const result = await verifyParcel(parcelId, address!);
      setMsg(`Parcel ${parcelId} verified! TX: ${result.txHash?.slice(0, 16)}...`);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Verification failed");
    }
  };

  const handleVerifyHash = async (parcelId: string) => {
    try {
      const result = await verifyHash(parcelId);
      if (result.verified) {
        setMsg(`Hash verified for ${parcelId}: DB and blockchain match!`);
      } else {
        setError(`Hash mismatch for ${parcelId}. DB: ${result.databaseHash?.slice(0, 16)}... Chain: ${result.blockchainHash?.slice(0, 16) || "N/A"}...`);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Hash verification failed");
    }
  };

  if (!connected) return <p className="text-center mt-10 text-gray-500">Connect wallet to continue.</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Register Land</h1>

      {msg && <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-lg text-sm">{msg}</div>}
      {error && <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg text-sm">{error}</div>}

      {/* Registration Form */}
      <div className="bg-white rounded-lg shadow-sm border p-6">
        <h2 className="font-semibold text-gray-700 mb-4">New Land Parcel</h2>
        <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm text-gray-600 mb-1">Parcel ID</label>
            <input
              className="w-full border rounded-lg px-3 py-2 text-sm"
              placeholder="e.g. LP-2024-005"
              value={form.parcel_id}
              onChange={(e) => setForm({ ...form, parcel_id: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-1">Owner Wallet</label>
            <input
              className="w-full border rounded-lg px-3 py-2 text-sm font-mono"
              placeholder={address || "0x..."}
              value={form.owner_wallet}
              onChange={(e) => setForm({ ...form, owner_wallet: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-1">Location</label>
            <input
              className="w-full border rounded-lg px-3 py-2 text-sm"
              placeholder="123 Main St, District A"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-1">Area (sqm)</label>
            <input
              type="number"
              className="w-full border rounded-lg px-3 py-2 text-sm"
              placeholder="500"
              value={form.area_sqm}
              onChange={(e) => setForm({ ...form, area_sqm: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-1">Land Type</label>
            <select
              className="w-full border rounded-lg px-3 py-2 text-sm"
              value={form.land_type}
              onChange={(e) => setForm({ ...form, land_type: e.target.value })}
            >
              <option value="residential">Residential</option>
              <option value="commercial">Commercial</option>
              <option value="agricultural">Agricultural</option>
              <option value="industrial">Industrial</option>
            </select>
          </div>
          <div className="flex items-end">
            <button type="submit" className="bg-indigo-600 text-white px-6 py-2 rounded-lg text-sm hover:bg-indigo-700">
              Register
            </button>
          </div>
        </form>
      </div>

      {/* Parcels List */}
      <div className="bg-white rounded-lg shadow-sm border">
        <div className="p-4 border-b">
          <h2 className="font-semibold text-gray-700">All Land Parcels</h2>
        </div>
        <div className="divide-y">
          {parcels.map((p) => (
            <div key={p.parcel_id} className="p-4">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <span className="font-medium text-gray-900">{p.parcel_id}</span>
                  <span className="text-sm text-gray-500 ml-2">{p.land_type}</span>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={p.status} />
                  {p.status === "pending" && (role === "officer" || role === "admin") && (
                    <button
                      onClick={() => handleVerify(p.parcel_id)}
                      className="bg-green-600 text-white px-3 py-1 rounded text-xs hover:bg-green-700"
                    >
                      Verify & Register on Chain
                    </button>
                  )}
                  {p.status === "verified" && (
                    <button
                      onClick={() => handleVerifyHash(p.parcel_id)}
                      className="bg-blue-600 text-white px-3 py-1 rounded text-xs hover:bg-blue-700"
                    >
                      Verify Hash
                    </button>
                  )}
                </div>
              </div>
              <div className="text-sm text-gray-500">{p.location} · {p.area_sqm} sqm</div>
              <div className="text-xs text-gray-400 font-mono mt-1">Owner: {p.owner_wallet}</div>
              {p.blockchain_tx_hash && (
                <div className="text-xs text-indigo-500 font-mono mt-1">TX: {p.blockchain_tx_hash}</div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
