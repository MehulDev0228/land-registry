# Hybrid Blockchain Land Registry & Migration Platform

A full-stack prototype demonstrating a government-style land registry system with a **hybrid architecture** — PostgreSQL for operational data and blockchain (Ethereum/Solidity) as an immutable audit layer.

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                    Frontend                         │
│          Next.js + Tailwind + MetaMask              │
│                                                     │
│  Dashboard | Register | Transfer | History | Migrate│
└──────────────────────┬──────────────────────────────┘
                       │ REST API
┌──────────────────────▼──────────────────────────────┐
│                    Backend                          │
│              Express.js + Node.js                   │
│                                                     │
│  Workflow Orchestration | Fraud Detection            │
│  Migration Service | Hash Verification              │
├─────────────┬───────────────────────┬───────────────┤
│  PostgreSQL │                       │  Blockchain   │
│  (Operational)                      │  (Audit Layer)│
│             │                       │               │
│  • Users    │                       │  • Ownership  │
│  • Parcels  │                       │  • Transfers  │
│  • Documents│                       │  • Doc Hashes │
│  • Transfers│                       │  • Migration  │
│  • Migration│                       │    Anchors    │
└─────────────┘                       └───────────────┘
```

### Hybrid Design Rationale

| Concern | PostgreSQL | Blockchain |
|---------|-----------|------------|
| Land records (CRUD) | ✅ Primary store | Verification hash |
| Ownership history | Cached | ✅ Immutable events |
| Document integrity | File + hash | ✅ Anchored hash |
| Transfer workflow | ✅ Status tracking | ✅ Audit trail |
| Migration records | ✅ Operational data | ✅ Merkle root anchor |
| User management | ✅ Roles & profiles | Role mapping |

## Tech Stack

- **Frontend**: Next.js 15, Tailwind CSS, ethers.js, TypeScript
- **Backend**: Express.js, PostgreSQL (pg), ethers.js
- **Blockchain**: Solidity 0.8.19, Hardhat, local Ethereum network
- **Database**: PostgreSQL 15
- **Wallet**: MetaMask integration (with demo account switching)

## Features

### 1. Land Registration
- Citizens register land parcels via the UI
- Government officers verify and register parcels on-chain
- Document upload with SHA-256 hashing
- Hash anchoring to blockchain

### 2. Ownership Transfer Workflow
- **Seller** initiates transfer → **Buyer** confirms → **Officer** approves → **Officer** executes
- Smart contract enforces `transferLocked` flag — prevents duplicate sales
- Backend validates ownership chain at every step

### 3. Immutable Ownership History
- Timeline UI pulling events directly from blockchain
- Events: `LandRegistered`, `TransferExecuted`, `HashAnchored`

### 4. Role-Based System
- **Citizen**: Register land, initiate transfers, view history
- **Government Officer**: Verify parcels, approve/execute transfers, anchor hashes
- **Admin**: All officer permissions + migration management + role assignment

### 5. Document Integrity Verification
- Upload documents → SHA-256 hash computed
- Hash anchored to smart contract
- Verify endpoint compares DB hash vs on-chain hash

### 6. Legacy Migration Module
- Import historical records in batches
- Generate SHA-256 hashes for each record
- Compute Merkle root of batch
- Anchor Merkle root to blockchain via `anchorMigration()`
- Migration status dashboard with per-batch progress

### 7. Fraud Prevention
- **Duplicate sale detection**: Active transfer check before initiating
- **Transfer lock**: Smart contract `transferLocked` flag
- **Ownership chain validation**: Verified at approval step
- **Duplicate registration check**: Parcel ID uniqueness enforcement
- **Self-transfer prevention**: Cannot transfer to own wallet

## Project Structure

```
land-registry/
├── blockchain/
│   ├── contracts/LandRegistry.sol   # Smart contract
│   ├── scripts/deploy.js            # Deploy + role setup
│   ├── hardhat.config.js
│   └── package.json
├── backend/
│   ├── src/
│   │   ├── config/db.js             # PostgreSQL connection
│   │   ├── middleware/auth.js        # Wallet-based auth + role check
│   │   ├── routes/
│   │   │   ├── parcels.js           # Land CRUD + verify + hash
│   │   │   ├── transfers.js         # Transfer workflow
│   │   │   ├── migration.js         # Legacy migration
│   │   │   └── users.js             # User management
│   │   ├── services/
│   │   │   ├── blockchain.js        # ethers.js contract wrapper
│   │   │   └── migration.js         # Batch hash + Merkle root
│   │   ├── index.js                 # Express server
│   │   ├── migrate-db.js            # DB schema migration
│   │   └── seed.js                  # Demo data seeder
│   ├── .env
│   └── package.json
├── frontend/
│   ├── app/
│   │   ├── page.tsx                 # Dashboard
│   │   ├── register/page.tsx        # Land registration
│   │   ├── transfer/page.tsx        # Transfer workflow
│   │   ├── history/page.tsx         # Ownership history timeline
│   │   └── migration/page.tsx       # Migration dashboard
│   ├── components/
│   │   ├── Navbar.tsx               # Navigation + account switcher
│   │   └── StatusBadge.tsx          # Reusable status badge
│   ├── lib/
│   │   ├── api.ts                   # Backend API client
│   │   └── wallet-context.tsx       # Wallet/auth context
│   └── package.json
├── docker-compose.yml               # PostgreSQL
└── README.md
```

## Quick Start

### Prerequisites
- Node.js 18+
- Docker & Docker Compose (for PostgreSQL)
- MetaMask browser extension (optional — demo mode works without it)

### 1. Start PostgreSQL

```bash
cd land-registry
docker compose up -d
```

### 2. Setup & Deploy Blockchain

```bash
# Terminal 1: Start local Ethereum node
cd blockchain
npm install
npx hardhat node

# Terminal 2: Deploy contracts
cd blockchain
npx hardhat run scripts/deploy.js --network localhost
```

### 3. Setup & Start Backend

```bash
cd backend
npm install
node src/migrate-db.js   # Create database tables
node src/seed.js          # Seed demo data
node src/index.js         # Start API server (port 4000)
```

### 4. Start Frontend

```bash
cd frontend
npm install
npm run dev               # Start Next.js (port 3000)
```

### 5. Open the App

Navigate to `http://localhost:3000`

## Demo Accounts

The system uses Hardhat's default accounts for demo purposes:

| Role | Name | Address |
|------|------|---------|
| Admin | System Admin | `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266` |
| Officer | Officer Patel | `0x70997970C51812dc3A010C7d01b50e0d17dc79C8` |
| Citizen | Alice Johnson | `0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC` |
| Citizen | Bob Williams | `0x90F79bf6EB2c4f870365E785982E1f101E93b906` |

Use the account switcher in the navbar to switch between roles.

## Demo Walkthrough

1. **Connect** — Click "Connect Wallet" (uses Admin account by default)
2. **Register Land** — Switch to Citizen (Alice), go to Register, create a parcel
3. **Verify** — Switch to Officer, click "Verify & Register on Chain" on the pending parcel
4. **Transfer** — Switch to Alice, initiate transfer to Bob's address
5. **Confirm** — Switch to Bob, confirm the transfer
6. **Approve & Execute** — Switch to Officer, approve then execute
7. **History** — View the blockchain event timeline for the parcel
8. **Migration** — Switch to Admin, go to Migration Dashboard, hash a batch, then anchor it

## API Endpoints

### Parcels
- `GET /api/parcels` — List parcels
- `GET /api/parcels/:id` — Get parcel with documents
- `POST /api/parcels` — Register new parcel
- `POST /api/parcels/:id/verify` — Verify & register on blockchain (officer)
- `POST /api/parcels/:id/documents` — Upload document
- `POST /api/parcels/:id/anchor-hash` — Anchor hash to blockchain (officer)
- `GET /api/parcels/:id/verify-hash` — Verify DB hash vs blockchain
- `GET /api/parcels/:id/history` — Get blockchain event history

### Transfers
- `GET /api/transfers` — List transfers
- `POST /api/transfers` — Initiate transfer
- `POST /api/transfers/:id/confirm` — Buyer confirms
- `POST /api/transfers/:id/approve` — Officer approves
- `POST /api/transfers/:id/execute` — Execute transfer
- `POST /api/transfers/:id/cancel` — Cancel transfer

### Migration
- `GET /api/migration/status` — Dashboard data
- `GET /api/migration/batches/:id/records` — Batch records
- `POST /api/migration/import` — Import legacy batch (admin)
- `POST /api/migration/batches/:id/hash` — Hash batch (admin)
- `POST /api/migration/batches/:id/anchor` — Anchor to blockchain (admin)

### Other
- `GET /api/stats` — Dashboard statistics
- `GET /api/health` — Health check
- `GET /api/users` — List users
- `POST /api/users` — Create user

## Smart Contract

The `LandRegistry.sol` contract implements:
- **Role-based access control** (None, Citizen, Officer, Admin)
- **Land registration** with document hash storage
- **Transfer workflow** (initiate → buyer confirm → officer approve → execute)
- **Transfer lock** (fraud prevention — blocks duplicate sales)
- **Hash anchoring** for document integrity
- **Migration anchoring** with Merkle root storage
- **Event emission** for complete audit trail

## License

MIT — Academic prototype for demonstration purposes.
