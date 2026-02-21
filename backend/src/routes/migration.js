const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { authMiddleware, requireRole } = require("../middleware/auth");
const {
  importLegacyBatch,
  hashBatch,
  anchorBatch,
  getMigrationStatus,
} = require("../services/migration");

// Get migration dashboard data
router.get("/status", async (req, res) => {
  try {
    const status = await getMigrationStatus();
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get records for a batch
router.get("/batches/:batchId/records", async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM migration_records WHERE batch_id = $1 ORDER BY legacy_record_id",
      [req.params.batchId]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Import legacy records
router.post("/import", authMiddleware, requireRole("admin"), async (req, res) => {
  const { batch_id, records } = req.body;
  if (!batch_id || !records || !Array.isArray(records)) {
    return res.status(400).json({ error: "batch_id and records array required" });
  }

  try {
    const result = await importLegacyBatch(batch_id, records);
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Hash all records in a batch
router.post("/batches/:batchId/hash", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const result = await hashBatch(req.params.batchId);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Anchor batch to blockchain
router.post("/batches/:batchId/anchor", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const result = await anchorBatch(req.params.batchId);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
