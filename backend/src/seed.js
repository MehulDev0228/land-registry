require("dotenv").config();
const pool = require("./config/db");

// Hardhat default accounts
const ACCOUNTS = {
  admin: "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266",
  officer: "0x70997970c51812dc3a010c7d01b50e0d17dc79c8",
  citizen1: "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc",
  citizen2: "0x90f79bf6eb2c4f870365e785982e1f101e93b906",
};

async function seed() {
  try {
    // Seed users
    const users = [
      { wallet: ACCOUNTS.admin, name: "System Admin", role: "admin", email: "admin@landregistry.gov" },
      { wallet: ACCOUNTS.officer, name: "Officer Patel", role: "officer", email: "patel@landregistry.gov" },
      { wallet: ACCOUNTS.citizen1, name: "Alice Johnson", role: "citizen", email: "alice@email.com" },
      { wallet: ACCOUNTS.citizen2, name: "Bob Williams", role: "citizen", email: "bob@email.com" },
    ];

    for (const u of users) {
      await pool.query(
        `INSERT INTO users (wallet_address, name, role, email)
         VALUES (LOWER($1), $2, $3, $4)
         ON CONFLICT (wallet_address) DO UPDATE SET name = $2, role = $3, email = $4`,
        [u.wallet, u.name, u.role, u.email]
      );
    }
    console.log("✓ Users seeded");

    // Seed land parcels
    const parcels = [
      { id: "LP-2024-001", owner: ACCOUNTS.citizen1, location: "123 Main St, District A", area: 500, type: "residential" },
      { id: "LP-2024-002", owner: ACCOUNTS.citizen1, location: "456 Oak Ave, District B", area: 1200, type: "commercial" },
      { id: "LP-2024-003", owner: ACCOUNTS.citizen2, location: "789 Pine Rd, District C", area: 800, type: "agricultural" },
      { id: "LP-2024-004", owner: ACCOUNTS.citizen2, location: "321 Elm St, District A", area: 350, type: "residential" },
    ];

    for (const p of parcels) {
      await pool.query(
        `INSERT INTO land_parcels (parcel_id, owner_wallet, location, area_sqm, land_type, status)
         VALUES ($1, LOWER($2), $3, $4, $5, 'pending')
         ON CONFLICT (parcel_id) DO NOTHING`,
        [p.id, p.owner, p.location, p.area, p.type]
      );
    }
    console.log("✓ Land parcels seeded");

    // Seed legacy migration data (historical records)
    const legacyRecords = [
      { batch: "LEGACY-1990", records: [
        { legacy_record_id: "OLD-1990-001", owner_name: "John Smith Sr.", location: "10 Heritage Lane, Old Town", area_sqm: 600, original_date: "1990-03-15" },
        { legacy_record_id: "OLD-1990-002", owner_name: "Mary O'Brien", location: "22 Colonial Way, Old Town", area_sqm: 450, original_date: "1990-07-22" },
        { legacy_record_id: "OLD-1990-003", owner_name: "Robert Chen", location: "5 Dynasty Rd, Old Town", area_sqm: 1100, original_date: "1990-11-01" },
        { legacy_record_id: "OLD-1990-004", owner_name: "Sarah Williams", location: "8 Founders Blvd, Old Town", area_sqm: 780, original_date: "1990-05-10" },
      ]},
      { batch: "LEGACY-2000", records: [
        { legacy_record_id: "OLD-2000-001", owner_name: "James Anderson", location: "15 Millennium Dr, New District", area_sqm: 920, original_date: "2000-01-15" },
        { legacy_record_id: "OLD-2000-002", owner_name: "Patricia Lee", location: "42 Century Ave, New District", area_sqm: 1500, original_date: "2000-06-30" },
        { legacy_record_id: "OLD-2000-003", owner_name: "Michael Torres", location: "7 Innovation Park, New District", area_sqm: 2200, original_date: "2000-09-12" },
        { legacy_record_id: "OLD-2000-004", owner_name: "Linda Nakamura", location: "33 Progress St, New District", area_sqm: 670, original_date: "2000-12-05" },
        { legacy_record_id: "OLD-2000-005", owner_name: "David Gupta", location: "19 Future Lane, New District", area_sqm: 850, original_date: "2000-04-18" },
      ]},
      { batch: "LEGACY-2010", records: [
        { legacy_record_id: "OLD-2010-001", owner_name: "Jennifer Kim", location: "1 Digital Way, Tech Zone", area_sqm: 3000, original_date: "2010-02-28" },
        { legacy_record_id: "OLD-2010-002", owner_name: "Christopher Okafor", location: "88 Cloud St, Tech Zone", area_sqm: 1800, original_date: "2010-08-15" },
        { legacy_record_id: "OLD-2010-003", owner_name: "Amanda Silva", location: "55 Silicon Blvd, Tech Zone", area_sqm: 2400, original_date: "2010-11-20" },
      ]},
    ];

    for (const batch of legacyRecords) {
      await pool.query(
        `INSERT INTO migration_batches (batch_id, total_records, status)
         VALUES ($1, $2, 'pending')
         ON CONFLICT (batch_id) DO NOTHING`,
        [batch.batch, batch.records.length]
      );

      for (const rec of batch.records) {
        await pool.query(
          `INSERT INTO migration_records (batch_id, legacy_record_id, owner_name, location, area_sqm, original_date, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'pending')
           ON CONFLICT DO NOTHING`,
          [batch.batch, rec.legacy_record_id, rec.owner_name, rec.location, rec.area_sqm, rec.original_date]
        );
      }
    }
    console.log("✓ Legacy migration data seeded");

    console.log("\nSeed completed successfully!");
    console.log("\nDemo accounts:");
    console.log("  Admin:    ", ACCOUNTS.admin);
    console.log("  Officer:  ", ACCOUNTS.officer);
    console.log("  Citizen1: ", ACCOUNTS.citizen1);
    console.log("  Citizen2: ", ACCOUNTS.citizen2);
  } catch (err) {
    console.error("Seed failed:", err.message);
  } finally {
    await pool.end();
  }
}

seed();
