const crypto = require("crypto");
const pool = require("../config/db");
const { anchorMigrationOnChain } = require("./blockchain");
const { v4: uuidv4 } = require("uuid");

function hashRecord(record) {
  const data = JSON.stringify({
    legacy_record_id: record.legacy_record_id,
    owner_name: record.owner_name,
    location: record.location,
    area_sqm: record.area_sqm,
    original_date: record.original_date,
  });
  return crypto.createHash("sha256").update(data).digest("hex");
}

function computeMerkleRoot(hashes) {
  if (hashes.length === 0) return "";
  if (hashes.length === 1) return hashes[0];

  const nextLevel = [];
  for (let i = 0; i < hashes.length; i += 2) {
    const left = hashes[i];
    const right = i + 1 < hashes.length ? hashes[i + 1] : left;
    const combined = crypto
      .createHash("sha256")
      .update(left + right)
      .digest("hex");
    nextLevel.push(combined);
  }
  return computeMerkleRoot(nextLevel);
}

// Import a batch of legacy records
async function importLegacyBatch(batchId, records) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Create batch record
    await client.query(
      `INSERT INTO migration_batches (batch_id, total_records, status)
       VALUES ($1, $2, 'processing')
       ON CONFLICT (batch_id) DO UPDATE SET total_records = $2, status = 'processing', updated_at = NOW()`,
      [batchId, records.length]
    );

    // Insert individual records
    for (const rec of records) {
      await client.query(
        `INSERT INTO migration_records (batch_id, legacy_record_id, owner_name, location, area_sqm, original_date, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'pending')
         ON CONFLICT DO NOTHING`,
        [batchId, rec.legacy_record_id, rec.owner_name, rec.location, rec.area_sqm, rec.original_date]
      );
    }

    await client.query("COMMIT");
    return { batchId, imported: records.length };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// Generate hashes for all records in a batch
async function hashBatch(batchId) {
  const { rows: records } = await pool.query(
    `SELECT * FROM migration_records WHERE batch_id = $1 AND status = 'pending'`,
    [batchId]
  );

  let processed = 0;
  for (const rec of records) {
    const hash = hashRecord(rec);
    await pool.query(
      `UPDATE migration_records SET record_hash = $1, status = 'hashed' WHERE id = $2`,
      [hash, rec.id]
    );
    processed++;
  }

  await pool.query(
    `UPDATE migration_batches SET processed_records = $1, status = 'hashed', updated_at = NOW()
     WHERE batch_id = $2`,
    [processed, batchId]
  );

  return { batchId, hashed: processed };
}

// Anchor batch to blockchain
async function anchorBatch(batchId) {
  const { rows: records } = await pool.query(
    `SELECT record_hash FROM migration_records WHERE batch_id = $1 AND status = 'hashed' ORDER BY legacy_record_id`,
    [batchId]
  );

  if (records.length === 0) throw new Error("No hashed records to anchor");

  const hashes = records.map((r) => r.record_hash);
  const merkleRoot = computeMerkleRoot(hashes);

  // Anchor to blockchain
  const { txHash } = await anchorMigrationOnChain(batchId, merkleRoot, records.length);

  // Update DB
  await pool.query(
    `UPDATE migration_batches
     SET merkle_root = $1, anchored = true, blockchain_tx_hash = $2, status = 'anchored', updated_at = NOW()
     WHERE batch_id = $3`,
    [merkleRoot, txHash, batchId]
  );

  await pool.query(
    `UPDATE migration_records SET status = 'anchored', blockchain_tx_hash = $1 WHERE batch_id = $2`,
    [txHash, batchId]
  );

  return { batchId, merkleRoot, txHash, recordCount: records.length };
}

// Get migration status
async function getMigrationStatus() {
  const { rows: batches } = await pool.query(
    `SELECT * FROM migration_batches ORDER BY created_at DESC`
  );

  const result = [];
  for (const batch of batches) {
    const { rows: records } = await pool.query(
      `SELECT status, COUNT(*) as count FROM migration_records WHERE batch_id = $1 GROUP BY status`,
      [batch.batch_id]
    );
    result.push({ ...batch, statusBreakdown: records });
  }

  return result;
}

module.exports = {
  importLegacyBatch,
  hashBatch,
  anchorBatch,
  getMigrationStatus,
  hashRecord,
  computeMerkleRoot,
};
