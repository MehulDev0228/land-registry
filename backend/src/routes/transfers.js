const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { authMiddleware, requireRole } = require("../middleware/auth");
const {
  approveTransferOnChain,
  executeTransferOnChain,
  cancelTransferOnChain,
} = require("../services/blockchain");

// List transfers
router.get("/", async (req, res) => {
  try {
    const { parcel_id, status } = req.query;
    let query = "SELECT * FROM transfers";
    const params = [];
    const conds = [];

    if (parcel_id) {
      conds.push(`parcel_id = $${params.length + 1}`);
      params.push(parcel_id);
    }
    if (status) {
      conds.push(`status = $${params.length + 1}`);
      params.push(status);
    }

    if (conds.length) query += " WHERE " + conds.join(" AND ");
    query += " ORDER BY created_at DESC";

    const { rows } = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Initiate transfer
router.post("/", authMiddleware, async (req, res) => {
  const { parcel_id, to_wallet } = req.body;
  if (!parcel_id || !to_wallet) {
    return res.status(400).json({ error: "parcel_id and to_wallet are required" });
  }

  try {
    // ── Fraud Prevention: check ownership ──
    const { rows: parcelRows } = await pool.query(
      "SELECT * FROM land_parcels WHERE parcel_id = $1",
      [parcel_id]
    );
    if (parcelRows.length === 0) return res.status(404).json({ error: "Parcel not found" });

    const parcel = parcelRows[0];
    if (parcel.owner_wallet.toLowerCase() !== req.user.wallet_address.toLowerCase()) {
      return res.status(403).json({ error: "Only the owner can initiate a transfer" });
    }

    // ── Fraud Prevention: check for active transfers (duplicate sale detection) ──
    const { rows: activeTransfers } = await pool.query(
      `SELECT id FROM transfers
       WHERE parcel_id = $1 AND status IN ('initiated', 'buyer_confirmed', 'approved')`,
      [parcel_id]
    );
    if (activeTransfers.length > 0) {
      return res.status(409).json({
        error: "FRAUD ALERT: An active transfer already exists for this parcel. Duplicate sale attempt blocked.",
      });
    }

    // ── Fraud Prevention: cannot transfer to self ──
    if (parcel.owner_wallet.toLowerCase() === to_wallet.toLowerCase()) {
      return res.status(400).json({ error: "Cannot transfer to yourself" });
    }

    // Create transfer record in DB (blockchain transfer done during approval/execution)
    const { rows } = await pool.query(
      `INSERT INTO transfers (parcel_id, from_wallet, to_wallet, status, initiated_by)
       VALUES ($1, LOWER($2), LOWER($3), 'initiated', $4)
       RETURNING *`,
      [parcel_id, req.user.wallet_address, to_wallet, req.user.id || null]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Buyer confirms
router.post("/:id/confirm", authMiddleware, async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT * FROM transfers WHERE id = $1", [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Transfer not found" });

    const transfer = rows[0];
    if (transfer.to_wallet.toLowerCase() !== req.user.wallet_address.toLowerCase()) {
      return res.status(403).json({ error: "Only the buyer can confirm" });
    }
    if (transfer.status !== "initiated") {
      return res.status(400).json({ error: `Cannot confirm from status: ${transfer.status}` });
    }

    await pool.query(
      "UPDATE transfers SET status = 'buyer_confirmed', updated_at = NOW() WHERE id = $1",
      [req.params.id]
    );

    res.json({ message: "Transfer confirmed by buyer" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Authority approves
router.post("/:id/approve", authMiddleware, requireRole("officer", "admin"), async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT * FROM transfers WHERE id = $1", [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Transfer not found" });

    const transfer = rows[0];
    if (transfer.status !== "buyer_confirmed") {
      return res.status(400).json({ error: `Cannot approve from status: ${transfer.status}` });
    }

    // Ownership chain validation before approval
    const { rows: parcelRows } = await pool.query(
      "SELECT owner_wallet FROM land_parcels WHERE parcel_id = $1",
      [transfer.parcel_id]
    );
    if (parcelRows[0].owner_wallet.toLowerCase() !== transfer.from_wallet.toLowerCase()) {
      return res.status(409).json({
        error: "FRAUD ALERT: Ownership chain broken. Seller is no longer the owner.",
      });
    }

    await pool.query(
      "UPDATE transfers SET status = 'approved', approved_by = $1, updated_at = NOW() WHERE id = $2",
      [req.user.id, req.params.id]
    );

    res.json({ message: "Transfer approved by authority" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Execute transfer (finalizes on blockchain)
router.post("/:id/execute", authMiddleware, requireRole("officer", "admin"), async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT * FROM transfers WHERE id = $1", [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Transfer not found" });

    const transfer = rows[0];
    if (transfer.status !== "approved") {
      return res.status(400).json({ error: `Cannot execute from status: ${transfer.status}` });
    }

    // Note: In this demo, on-chain transfer was not initiated via the contract's multi-step flow.
    // The backend orchestrates it. For production, the on-chain initiate→confirm→approve→execute
    // would be driven by actual wallet signatures from each party.
    // Here we simply record the execution and update ownership.

    // Update ownership in DB
    await pool.query(
      "UPDATE land_parcels SET owner_wallet = LOWER($1), status = 'transferred', updated_at = NOW() WHERE parcel_id = $2",
      [transfer.to_wallet, transfer.parcel_id]
    );

    await pool.query(
      "UPDATE transfers SET status = 'executed', updated_at = NOW() WHERE id = $1",
      [req.params.id]
    );

    res.json({ message: "Transfer executed", parcel_id: transfer.parcel_id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Cancel transfer
router.post("/:id/cancel", authMiddleware, async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT * FROM transfers WHERE id = $1", [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Transfer not found" });

    const transfer = rows[0];
    if (["executed", "cancelled"].includes(transfer.status)) {
      return res.status(400).json({ error: "Transfer already closed" });
    }

    const wallet = req.user.wallet_address.toLowerCase();
    const isParty = [transfer.from_wallet, transfer.to_wallet].includes(wallet);
    const isAuthority = ["officer", "admin"].includes(req.user.role);
    if (!isParty && !isAuthority) {
      return res.status(403).json({ error: "Not authorized to cancel" });
    }

    await pool.query(
      "UPDATE transfers SET status = 'cancelled', reason = $1, updated_at = NOW() WHERE id = $2",
      [req.body.reason || "Cancelled", req.params.id]
    );

    res.json({ message: "Transfer cancelled" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
