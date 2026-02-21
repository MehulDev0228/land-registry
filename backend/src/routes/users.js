const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { authMiddleware, requireRole } = require("../middleware/auth");
const { assignRoleOnChain } = require("../services/blockchain");

// Get all users
router.get("/", async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT id, wallet_address, name, role, email, created_at FROM users ORDER BY created_at");
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get current user by wallet
router.get("/me", authMiddleware, (req, res) => {
  res.json(req.user);
});

// Register/create user
router.post("/", async (req, res) => {
  const { wallet_address, name, role, email } = req.body;
  if (!wallet_address || !name || !role) {
    return res.status(400).json({ error: "wallet_address, name, and role are required" });
  }
  try {
    const { rows } = await pool.query(
      `INSERT INTO users (wallet_address, name, role, email)
       VALUES (LOWER($1), $2, $3, $4)
       ON CONFLICT (wallet_address) DO UPDATE SET name = $2, role = $3, email = $4
       RETURNING *`,
      [wallet_address, name, role, email]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Assign role (admin only)
router.put("/:id/role", authMiddleware, requireRole("admin"), async (req, res) => {
  const { role } = req.body;
  try {
    const { rows } = await pool.query(
      "UPDATE users SET role = $1 WHERE id = $2 RETURNING *",
      [role, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "User not found" });

    // Also assign on-chain
    try {
      await assignRoleOnChain(rows[0].wallet_address, role);
    } catch (chainErr) {
      console.warn("On-chain role assignment failed:", chainErr.message);
    }

    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
