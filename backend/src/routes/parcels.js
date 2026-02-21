const express = require("express");
const router = express.Router();
const crypto = require("crypto");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const pool = require("../config/db");
const { authMiddleware, requireRole } = require("../middleware/auth");
const {
  registerLandOnChain,
  anchorDocumentHash,
  getParcelFromChain,
  getParcelHistory,
} = require("../services/blockchain");

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, "..", "..", "uploads");
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  },
});
const upload = multer({ storage });

// List all parcels
router.get("/", async (req, res) => {
  try {
    const { status, owner } = req.query;
    let query = "SELECT * FROM land_parcels";
    const params = [];
    const conditions = [];

    if (status) {
      conditions.push(`status = $${params.length + 1}`);
      params.push(status);
    }
    if (owner) {
      conditions.push(`LOWER(owner_wallet) = LOWER($${params.length + 1})`);
      params.push(owner);
    }

    if (conditions.length > 0) query += " WHERE " + conditions.join(" AND ");
    query += " ORDER BY created_at DESC";

    const { rows } = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get single parcel
router.get("/:parcelId", async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM land_parcels WHERE parcel_id = $1",
      [req.params.parcelId]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Parcel not found" });

    // Also fetch documents
    const docs = await pool.query(
      "SELECT * FROM documents WHERE parcel_id = $1 ORDER BY created_at",
      [req.params.parcelId]
    );

    res.json({ ...rows[0], documents: docs.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Register new land parcel
router.post("/", authMiddleware, async (req, res) => {
  const { parcel_id, owner_wallet, location, area_sqm, land_type } = req.body;
  if (!parcel_id || !owner_wallet || !location || !area_sqm) {
    return res.status(400).json({ error: "parcel_id, owner_wallet, location, area_sqm are required" });
  }

  try {
    // Check for duplicate parcel_id (fraud prevention)
    const existing = await pool.query("SELECT id FROM land_parcels WHERE parcel_id = $1", [parcel_id]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: "Parcel ID already exists — possible duplicate registration attempt" });
    }

    const { rows } = await pool.query(
      `INSERT INTO land_parcels (parcel_id, owner_wallet, location, area_sqm, land_type, status)
       VALUES ($1, LOWER($2), $3, $4, $5, 'pending')
       RETURNING *`,
      [parcel_id, owner_wallet, location, area_sqm, land_type || "residential"]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Officer verifies a parcel (registers on blockchain)
router.post("/:parcelId/verify", authMiddleware, requireRole("officer", "admin"), async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM land_parcels WHERE parcel_id = $1",
      [req.params.parcelId]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Parcel not found" });

    const parcel = rows[0];
    if (parcel.status === "verified") {
      return res.status(400).json({ error: "Already verified" });
    }

    const docHash = parcel.document_hash || "0x0";

    // Register on blockchain
    const { txHash } = await registerLandOnChain(
      parcel.parcel_id,
      parcel.owner_wallet,
      docHash
    );

    // Update DB
    await pool.query(
      `UPDATE land_parcels
       SET status = 'verified', blockchain_tx_hash = $1, verified_by = $2, updated_at = NOW()
       WHERE parcel_id = $3`,
      [txHash, req.user.id, req.params.parcelId]
    );

    res.json({ message: "Parcel verified and registered on blockchain", txHash });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Upload document for a parcel
router.post("/:parcelId/documents", authMiddleware, upload.single("document"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });

  try {
    // Compute SHA-256 hash
    const fileBuffer = fs.readFileSync(req.file.path);
    const fileHash = crypto.createHash("sha256").update(fileBuffer).digest("hex");

    // Save to DB
    const { rows } = await pool.query(
      `INSERT INTO documents (parcel_id, file_name, file_path, file_hash, uploaded_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [req.params.parcelId, req.file.originalname, req.file.path, fileHash, req.user.id || null]
    );

    // Update parcel document_hash
    await pool.query(
      "UPDATE land_parcels SET document_hash = $1, updated_at = NOW() WHERE parcel_id = $2",
      [fileHash, req.params.parcelId]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Anchor document hash to blockchain
router.post("/:parcelId/anchor-hash", authMiddleware, requireRole("officer", "admin"), async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM land_parcels WHERE parcel_id = $1",
      [req.params.parcelId]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Parcel not found" });

    const parcel = rows[0];
    if (!parcel.document_hash) {
      return res.status(400).json({ error: "No document hash to anchor" });
    }

    const { txHash } = await anchorDocumentHash(parcel.parcel_id, parcel.document_hash);

    // Mark documents as anchored
    await pool.query(
      `UPDATE documents SET blockchain_anchored = true, blockchain_tx_hash = $1
       WHERE parcel_id = $2 AND file_hash = $3`,
      [txHash, req.params.parcelId, parcel.document_hash]
    );

    res.json({ message: "Hash anchored on blockchain", txHash, hash: parcel.document_hash });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Verify document integrity against blockchain
router.get("/:parcelId/verify-hash", async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT document_hash FROM land_parcels WHERE parcel_id = $1",
      [req.params.parcelId]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Parcel not found" });

    const dbHash = rows[0].document_hash;

    let chainHash = null;
    let match = false;
    try {
      const chainParcel = await getParcelFromChain(req.params.parcelId);
      chainHash = chainParcel.documentHash;
      match = dbHash === chainHash;
    } catch (e) {
      // Parcel might not be on chain yet
      chainHash = null;
    }

    res.json({
      parcelId: req.params.parcelId,
      databaseHash: dbHash,
      blockchainHash: chainHash,
      match,
      verified: match && chainHash !== null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get ownership history from blockchain
router.get("/:parcelId/history", async (req, res) => {
  try {
    const events = await getParcelHistory(req.params.parcelId);
    res.json(events);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
