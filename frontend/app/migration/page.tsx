"use client";
import { useEffect, useState } from "react";
import { useWallet } from "@/lib/wallet-context";
import {
  getMigrationStatus,
  getBatchRecords,
  hashMigrationBatch,
  anchorMigrationBatch,
} from "@/lib/api";
import StatusBadge from "@/components/StatusBadge";

interface StatusBreakdown {
  status: string;
  count: string;
}

interface Batch {
  batch_id: string;
  total_records: number;
  processed_records: number;
  anchored: boolean;
  merkle_root: string | null;
  blockchain_tx_hash: string | null;
  status: string;
  created_at: string;
  statusBreakdown: StatusBreakdown[];
}

interface MigrationRecord {
  id: string;
  legacy_record_id: string;
  owner_name: string;
  location: string;
  area_sqm: number;
  original_date: string;
  record_hash: string | null;
  status: string;
}

export default function MigrationPage() {
  const { address, role, connected } = useWallet();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<string | null>(null);
  const [records, setRecords] = useState<MigrationRecord[]>([]);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = () => {
    getMigrationStatus().then(setBatches).catch(console.error);
  };

  useEffect(() => {
    if (connected) load();
  }, [connected]);

  const viewRecords = async (batchId: string) => {
    setSelectedBatch(batchId);
    try {
      const data = await getBatchRecords(batchId);
      setRecords(data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleHash = async (batchId: string) => {
    setMsg("");
    setError("");
    try {
      const result = await hashMigrationBatch(batchId, address!);
      setMsg(`Batch ${batchId}: ${result.hashed} records hashed successfully.`);
      load();
      if (selectedBatch === batchId) viewRecords(batchId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Hash failed");
    }
  };

  const handleAnchor = async (batchId: string) => {
    setMsg("");
    setError("");
    try {
      const result = await anchorMigrationBatch(batchId, address!);
      setMsg(`Batch ${batchId} anchored! Merkle Root: ${result.merkleRoot?.slice(0, 16)}... TX: ${result.txHash?.slice(0, 16)}...`);
      load();
      if (selectedBatch === batchId) viewRecords(batchId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Anchor failed");
    }
  };

  if (!connected) return <p className="text-center mt-10 text-gray-500">Connect wallet to continue.</p>;

  const isAdmin = role === "admin";

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Legacy Migration Dashboard</h1>
      <p className="text-sm text-gray-500">
        Import historical land records, generate cryptographic hashes, and anchor them to the blockchain.
      </p>

      {msg && <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-lg text-sm">{msg}</div>}
      {error && <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg text-sm">{error}</div>}

      {/* Migration Stats */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white rounded-lg shadow-sm border p-4 text-center">
          <div className="text-2xl font-bold text-indigo-600">{batches.length}</div>
          <div className="text-sm text-gray-500">Total Batches</div>
        </div>
        <div className="bg-white rounded-lg shadow-sm border p-4 text-center">
          <div className="text-2xl font-bold text-green-600">
            {batches.filter((b) => b.anchored).length}
          </div>
          <div className="text-sm text-gray-500">Anchored</div>
        </div>
        <div className="bg-white rounded-lg shadow-sm border p-4 text-center">
          <div className="text-2xl font-bold text-purple-600">
            {batches.reduce((acc, b) => acc + b.total_records, 0)}
          </div>
          <div className="text-sm text-gray-500">Total Records</div>
        </div>
      </div>

      {/* Batch List */}
      <div className="bg-white rounded-lg shadow-sm border">
        <div className="p-4 border-b">
          <h2 className="font-semibold text-gray-700">Migration Batches</h2>
        </div>
        <div className="divide-y">
          {batches.map((batch) => (
            <div key={batch.batch_id} className="p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-gray-900">{batch.batch_id}</span>
                  <StatusBadge status={batch.status} />
                  <span className="text-sm text-gray-500">{batch.total_records} records</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => viewRecords(batch.batch_id)}
                    className="bg-gray-100 text-gray-700 px-3 py-1 rounded text-xs hover:bg-gray-200"
                  >
                    View Records
                  </button>
                  {isAdmin && batch.status === "pending" && (
                    <button
                      onClick={() => handleHash(batch.batch_id)}
                      className="bg-purple-600 text-white px-3 py-1 rounded text-xs hover:bg-purple-700"
                    >
                      Generate Hashes
                    </button>
                  )}
                  {isAdmin && batch.status === "hashed" && (
                    <button
                      onClick={() => handleAnchor(batch.batch_id)}
                      className="bg-green-600 text-white px-3 py-1 rounded text-xs hover:bg-green-700"
                    >
                      Anchor to Blockchain
                    </button>
                  )}
                </div>
              </div>

              {/* Status breakdown */}
              <div className="flex gap-3 text-xs text-gray-500">
                {batch.statusBreakdown?.map((s) => (
                  <span key={s.status}>
                    {s.status}: {s.count}
                  </span>
                ))}
              </div>

              {batch.merkle_root && (
                <div className="text-xs text-indigo-500 font-mono mt-1">
                  Merkle Root: {batch.merkle_root}
                </div>
              )}
              {batch.blockchain_tx_hash && (
                <div className="text-xs text-green-600 font-mono mt-1">
                  TX: {batch.blockchain_tx_hash}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Records Detail */}
      {selectedBatch && (
        <div className="bg-white rounded-lg shadow-sm border">
          <div className="p-4 border-b">
            <h2 className="font-semibold text-gray-700">Records — {selectedBatch}</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs text-gray-500">
                <tr>
                  <th className="p-3">Legacy ID</th>
                  <th className="p-3">Owner</th>
                  <th className="p-3">Location</th>
                  <th className="p-3">Area</th>
                  <th className="p-3">Date</th>
                  <th className="p-3">Hash</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {records.map((r) => (
                  <tr key={r.id}>
                    <td className="p-3 font-mono text-xs">{r.legacy_record_id}</td>
                    <td className="p-3">{r.owner_name}</td>
                    <td className="p-3">{r.location}</td>
                    <td className="p-3">{r.area_sqm}</td>
                    <td className="p-3">{r.original_date}</td>
                    <td className="p-3 font-mono text-xs">{r.record_hash?.slice(0, 12) || "—"}...</td>
                    <td className="p-3"><StatusBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
