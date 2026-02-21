const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";

interface RequestOptions {
  method?: string;
  body?: unknown;
  walletAddress?: string;
}

async function apiCall(path: string, opts: RequestOptions = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.walletAddress) headers["x-wallet-address"] = opts.walletAddress;

  const res = await fetch(`${API_BASE}${path}`, {
    method: opts.method || "GET",
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

// Stats
export const getStats = () => apiCall("/stats");

// Users
export const getUsers = () => apiCall("/users");
export const getMe = (wallet: string) => apiCall("/users/me", { walletAddress: wallet });
export const createUser = (data: { wallet_address: string; name: string; role: string; email?: string }) =>
  apiCall("/users", { method: "POST", body: data });

// Parcels
export const getParcels = (params?: { status?: string; owner?: string }) => {
  const qs = params ? "?" + new URLSearchParams(params as Record<string, string>).toString() : "";
  return apiCall(`/parcels${qs}`);
};
export const getParcel = (id: string) => apiCall(`/parcels/${id}`);
export const createParcel = (data: unknown, wallet: string) =>
  apiCall("/parcels", { method: "POST", body: data, walletAddress: wallet });
export const verifyParcel = (id: string, wallet: string) =>
  apiCall(`/parcels/${id}/verify`, { method: "POST", walletAddress: wallet });
export const anchorHash = (id: string, wallet: string) =>
  apiCall(`/parcels/${id}/anchor-hash`, { method: "POST", walletAddress: wallet });
export const verifyHash = (id: string) => apiCall(`/parcels/${id}/verify-hash`);
export const getHistory = (id: string) => apiCall(`/parcels/${id}/history`);

// Transfers
export const getTransfers = (params?: { parcel_id?: string; status?: string }) => {
  const qs = params ? "?" + new URLSearchParams(params as Record<string, string>).toString() : "";
  return apiCall(`/transfers${qs}`);
};
export const initiateTransfer = (data: { parcel_id: string; to_wallet: string }, wallet: string) =>
  apiCall("/transfers", { method: "POST", body: data, walletAddress: wallet });
export const confirmTransfer = (id: string, wallet: string) =>
  apiCall(`/transfers/${id}/confirm`, { method: "POST", walletAddress: wallet });
export const approveTransfer = (id: string, wallet: string) =>
  apiCall(`/transfers/${id}/approve`, { method: "POST", walletAddress: wallet });
export const executeTransfer = (id: string, wallet: string) =>
  apiCall(`/transfers/${id}/execute`, { method: "POST", walletAddress: wallet });
export const cancelTransfer = (id: string, wallet: string, reason?: string) =>
  apiCall(`/transfers/${id}/cancel`, { method: "POST", body: { reason }, walletAddress: wallet });

// Migration
export const getMigrationStatus = () => apiCall("/migration/status");
export const getBatchRecords = (batchId: string) => apiCall(`/migration/batches/${batchId}/records`);
export const importLegacy = (data: unknown, wallet: string) =>
  apiCall("/migration/import", { method: "POST", body: data, walletAddress: wallet });
export const hashMigrationBatch = (batchId: string, wallet: string) =>
  apiCall(`/migration/batches/${batchId}/hash`, { method: "POST", walletAddress: wallet });
export const anchorMigrationBatch = (batchId: string, wallet: string) =>
  apiCall(`/migration/batches/${batchId}/anchor`, { method: "POST", walletAddress: wallet });
