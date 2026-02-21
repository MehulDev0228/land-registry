require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 4000;

// Middleware
app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use("/uploads", express.static(path.join(__dirname, "..", "uploads")));

// Routes
app.use("/api/users", require("./routes/users"));
app.use("/api/parcels", require("./routes/parcels"));
app.use("/api/transfers", require("./routes/transfers"));
app.use("/api/migration", require("./routes/migration"));

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Dashboard stats
const pool = require("./config/db");
app.get("/api/stats", async (req, res) => {
  try {
    const parcels = await pool.query("SELECT COUNT(*) as count FROM land_parcels");
    const verified = await pool.query("SELECT COUNT(*) as count FROM land_parcels WHERE status = 'verified'");
    const transfers = await pool.query("SELECT COUNT(*) as count FROM transfers");
    const pendingTransfers = await pool.query("SELECT COUNT(*) as count FROM transfers WHERE status IN ('initiated', 'buyer_confirmed', 'approved')");
    const users = await pool.query("SELECT COUNT(*) as count FROM users");
    const migrationBatches = await pool.query("SELECT COUNT(*) as count FROM migration_batches");
    const migratedRecords = await pool.query("SELECT COUNT(*) as count FROM migration_records WHERE status = 'anchored'");

    res.json({
      totalParcels: parseInt(parcels.rows[0].count),
      verifiedParcels: parseInt(verified.rows[0].count),
      totalTransfers: parseInt(transfers.rows[0].count),
      pendingTransfers: parseInt(pendingTransfers.rows[0].count),
      totalUsers: parseInt(users.rows[0].count),
      migrationBatches: parseInt(migrationBatches.rows[0].count),
      migratedRecords: parseInt(migratedRecords.rows[0].count),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Land Registry API running on http://localhost:${PORT}`);
});
