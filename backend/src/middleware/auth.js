const pool = require("../config/db");

// Simple wallet-based auth middleware for demo purposes
async function authMiddleware(req, res, next) {
  const walletAddress = req.headers["x-wallet-address"];
  if (!walletAddress) {
    return res.status(401).json({ error: "Missing x-wallet-address header" });
  }

  try {
    const { rows } = await pool.query(
      "SELECT * FROM users WHERE LOWER(wallet_address) = LOWER($1)",
      [walletAddress]
    );

    if (rows.length === 0) {
      // Auto-register as citizen for demo
      req.user = { wallet_address: walletAddress.toLowerCase(), role: "citizen", name: "Unknown" };
    } else {
      req.user = rows[0];
    }
    next();
  } catch (err) {
    res.status(500).json({ error: "Auth failed" });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Requires role: ${roles.join(" or ")}` });
    }
    next();
  };
}

module.exports = { authMiddleware, requireRole };
