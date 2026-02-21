require("dotenv").config();
const pool = require("./config/db");

const migration = `
-- Users table
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address VARCHAR(42) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('citizen', 'officer', 'admin')),
  email VARCHAR(255),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Land parcels
CREATE TABLE IF NOT EXISTS land_parcels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parcel_id VARCHAR(50) UNIQUE NOT NULL,
  owner_wallet VARCHAR(42) NOT NULL,
  location VARCHAR(500) NOT NULL,
  area_sqm NUMERIC(12,2) NOT NULL,
  land_type VARCHAR(50) DEFAULT 'residential',
  status VARCHAR(30) DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'transferred', 'disputed')),
  document_hash VARCHAR(66),
  blockchain_tx_hash VARCHAR(66),
  verified_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Documents
CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parcel_id VARCHAR(50) REFERENCES land_parcels(parcel_id),
  file_name VARCHAR(255) NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  file_hash VARCHAR(66) NOT NULL,
  blockchain_anchored BOOLEAN DEFAULT false,
  blockchain_tx_hash VARCHAR(66),
  uploaded_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Transfer requests
CREATE TABLE IF NOT EXISTS transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parcel_id VARCHAR(50) REFERENCES land_parcels(parcel_id),
  from_wallet VARCHAR(42) NOT NULL,
  to_wallet VARCHAR(42) NOT NULL,
  status VARCHAR(30) DEFAULT 'initiated'
    CHECK (status IN ('initiated', 'buyer_confirmed', 'approved', 'executed', 'cancelled', 'rejected')),
  blockchain_transfer_id INTEGER,
  blockchain_tx_hash VARCHAR(66),
  initiated_by UUID REFERENCES users(id),
  approved_by UUID REFERENCES users(id),
  reason TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Migration records (legacy data)
CREATE TABLE IF NOT EXISTS migration_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id VARCHAR(50) NOT NULL,
  legacy_record_id VARCHAR(100) NOT NULL,
  owner_name VARCHAR(255) NOT NULL,
  location VARCHAR(500) NOT NULL,
  area_sqm NUMERIC(12,2),
  original_date VARCHAR(50),
  record_hash VARCHAR(66),
  status VARCHAR(30) DEFAULT 'pending'
    CHECK (status IN ('pending', 'hashed', 'anchored', 'verified', 'failed')),
  blockchain_tx_hash VARCHAR(66),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Migration batches
CREATE TABLE IF NOT EXISTS migration_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id VARCHAR(50) UNIQUE NOT NULL,
  total_records INTEGER DEFAULT 0,
  processed_records INTEGER DEFAULT 0,
  anchored BOOLEAN DEFAULT false,
  merkle_root VARCHAR(66),
  blockchain_tx_hash VARCHAR(66),
  status VARCHAR(30) DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'hashed', 'anchored', 'completed', 'failed')),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_parcels_owner ON land_parcels(owner_wallet);
CREATE INDEX IF NOT EXISTS idx_transfers_parcel ON transfers(parcel_id);
CREATE INDEX IF NOT EXISTS idx_migration_batch ON migration_records(batch_id);
`;

async function migrate() {
  try {
    await pool.query(migration);
    console.log("Database migration completed successfully.");
  } catch (err) {
    console.error("Migration failed:", err.message);
  } finally {
    await pool.end();
  }
}

migrate();
