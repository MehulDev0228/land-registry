"use client";
import { useState } from "react";
import { useWallet } from "@/lib/wallet-context";
import { getHistory, getParcels } from "@/lib/api";
import { useEffect } from "react";

interface HistoryEvent {
  type: string;
  parcelId: string;
  owner?: string;
  from?: string;
  to?: string;
  documentHash?: string;
  hash?: string;
  timestamp: number;
  txHash: string;
  blockNumber: number;
}

interface Parcel {
  parcel_id: string;
  location: string;
  status: string;
}

const EVENT_ICONS: Record<string, string> = {
  registered: "📋",
  hash_anchored: "🔗",
  transfer_executed: "🔄",
};

const EVENT_COLORS: Record<string, string> = {
  registered: "border-green-500 bg-green-50",
  hash_anchored: "border-blue-500 bg-blue-50",
  transfer_executed: "border-purple-500 bg-purple-50",
};

export default function HistoryPage() {
  const { connected } = useWallet();
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [selectedParcel, setSelectedParcel] = useState("");
  const [events, setEvents] = useState<HistoryEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    if (connected) getParcels().then(setParcels).catch(console.error);
  }, [connected]);

  const handleSearch = async () => {
    if (!selectedParcel) return;
    setLoading(true);
    setSearched(true);
    try {
      const data = await getHistory(selectedParcel);
      setEvents(data);
    } catch (err) {
      console.error(err);
      setEvents([]);
    } finally {
      setLoading(false);
    }
  };

  if (!connected) return <p className="text-center mt-10 text-gray-500">Connect wallet to continue.</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Ownership History</h1>
      <p className="text-sm text-gray-500">View the immutable blockchain event history for any land parcel.</p>

      <div className="bg-white rounded-lg shadow-sm border p-4 flex gap-4 items-end">
        <div className="flex-1">
          <label className="block text-sm text-gray-600 mb-1">Select Parcel</label>
          <select
            className="w-full border rounded-lg px-3 py-2 text-sm"
            value={selectedParcel}
            onChange={(e) => setSelectedParcel(e.target.value)}
          >
            <option value="">Choose a parcel...</option>
            {parcels.map((p) => (
              <option key={p.parcel_id} value={p.parcel_id}>
                {p.parcel_id} — {p.location}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm text-gray-600 mb-1">Or enter Parcel ID</label>
          <input
            className="border rounded-lg px-3 py-2 text-sm"
            placeholder="LP-2024-001"
            value={selectedParcel}
            onChange={(e) => setSelectedParcel(e.target.value)}
          />
        </div>
        <button
          onClick={handleSearch}
          disabled={!selectedParcel || loading}
          className="bg-indigo-600 text-white px-6 py-2 rounded-lg text-sm hover:bg-indigo-700 disabled:opacity-50"
        >
          {loading ? "Loading..." : "View History"}
        </button>
      </div>

      {/* Timeline */}
      {searched && (
        <div className="bg-white rounded-lg shadow-sm border p-6">
          <h2 className="font-semibold text-gray-700 mb-4">
            Blockchain Event Timeline — {selectedParcel}
          </h2>

          {events.length === 0 ? (
            <p className="text-sm text-gray-500">
              No blockchain events found. The parcel may not be verified on-chain yet.
            </p>
          ) : (
            <div className="space-y-4">
              {events.map((ev, idx) => (
                <div
                  key={`${ev.txHash}-${idx}`}
                  className={`border-l-4 rounded-lg p-4 ${EVENT_COLORS[ev.type] || "border-gray-300 bg-gray-50"}`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{EVENT_ICONS[ev.type] || "📌"}</span>
                      <span className="font-medium text-gray-900 capitalize">
                        {ev.type.replace(/_/g, " ")}
                      </span>
                    </div>
                    <span className="text-xs text-gray-500">
                      Block #{ev.blockNumber} · {new Date(ev.timestamp * 1000).toLocaleString()}
                    </span>
                  </div>

                  {ev.type === "registered" && (
                    <div className="text-sm text-gray-600">
                      <div>Owner: <span className="font-mono text-xs">{ev.owner}</span></div>
                      {ev.documentHash && <div>Document Hash: <span className="font-mono text-xs">{ev.documentHash}</span></div>}
                    </div>
                  )}

                  {ev.type === "hash_anchored" && (
                    <div className="text-sm text-gray-600">
                      Hash: <span className="font-mono text-xs">{ev.hash}</span>
                    </div>
                  )}

                  {ev.type === "transfer_executed" && (
                    <div className="text-sm text-gray-600">
                      <div>From: <span className="font-mono text-xs">{ev.from}</span></div>
                      <div>To: <span className="font-mono text-xs">{ev.to}</span></div>
                    </div>
                  )}

                  <div className="text-xs text-gray-400 font-mono mt-2">TX: {ev.txHash}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
