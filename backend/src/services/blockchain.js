const { ethers } = require("ethers");
const path = require("path");
const fs = require("fs");
require("dotenv").config();

let provider, adminWallet, officerWallet, contract, contractAddress;

function loadConfig() {
  const deploymentPath = path.join(__dirname, "..", "config", "deployment.json");
  const abiPath = path.join(__dirname, "..", "config", "LandRegistryABI.json");

  if (!fs.existsSync(deploymentPath) || !fs.existsSync(abiPath)) {
    console.warn("Blockchain config not found. Deploy the contract first.");
    return false;
  }

  const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
  const abi = JSON.parse(fs.readFileSync(abiPath, "utf8"));

  contractAddress = deployment.contractAddress;
  provider = new ethers.JsonRpcProvider(process.env.BLOCKCHAIN_RPC_URL);
  adminWallet = new ethers.Wallet(process.env.ADMIN_PRIVATE_KEY, provider);
  officerWallet = new ethers.Wallet(process.env.OFFICER_PRIVATE_KEY, provider);
  contract = new ethers.Contract(contractAddress, abi, adminWallet);

  return true;
}

function getContract(signer = "admin") {
  if (!contract) {
    if (!loadConfig()) throw new Error("Blockchain not configured");
  }
  if (signer === "officer") {
    return contract.connect(officerWallet);
  }
  return contract;
}

function getProvider() {
  if (!provider) loadConfig();
  return provider;
}

// ─── Land Registration (officer signs) ───
async function registerLandOnChain(parcelId, ownerAddress, documentHash) {
  const c = getContract("officer");
  const tx = await c.registerLand(parcelId, ownerAddress, documentHash);
  const receipt = await tx.wait();
  return { txHash: receipt.hash, blockNumber: receipt.blockNumber };
}

// ─── Anchor document hash ───
async function anchorDocumentHash(parcelId, hash) {
  const c = getContract("officer");
  const tx = await c.anchorHash(parcelId, hash);
  const receipt = await tx.wait();
  return { txHash: receipt.hash };
}

// ─── Transfer workflow ───
async function initiateTransferOnChain(parcelId, fromPrivateKey, toAddress) {
  const wallet = new ethers.Wallet(fromPrivateKey, getProvider());
  const c = new ethers.Contract(
    contractAddress,
    JSON.parse(fs.readFileSync(path.join(__dirname, "..", "config", "LandRegistryABI.json"), "utf8")),
    wallet
  );
  const tx = await c.initiateTransfer(parcelId, toAddress);
  const receipt = await tx.wait();

  // Extract transfer ID from event
  const iface = c.interface;
  let transferId = null;
  for (const log of receipt.logs) {
    try {
      const parsed = iface.parseLog({ topics: log.topics, data: log.data });
      if (parsed && parsed.name === "TransferInitiated") {
        transferId = Number(parsed.args[0]);
        break;
      }
    } catch (e) { /* skip non-matching logs */ }
  }

  return { txHash: receipt.hash, transferId };
}

async function confirmTransferBuyerOnChain(transferId, buyerPrivateKey) {
  const wallet = new ethers.Wallet(buyerPrivateKey, getProvider());
  const c = new ethers.Contract(
    contractAddress,
    JSON.parse(fs.readFileSync(path.join(__dirname, "..", "config", "LandRegistryABI.json"), "utf8")),
    wallet
  );
  const tx = await c.confirmTransferBuyer(transferId);
  const receipt = await tx.wait();
  return { txHash: receipt.hash };
}

async function approveTransferOnChain(transferId) {
  const c = getContract("officer");
  const tx = await c.approveTransfer(transferId);
  const receipt = await tx.wait();
  return { txHash: receipt.hash };
}

async function executeTransferOnChain(transferId) {
  const c = getContract("admin");
  const tx = await c.executeTransfer(transferId);
  const receipt = await tx.wait();
  return { txHash: receipt.hash };
}

async function cancelTransferOnChain(transferId) {
  const c = getContract("officer");
  const tx = await c.cancelTransfer(transferId);
  const receipt = await tx.wait();
  return { txHash: receipt.hash };
}

// ─── Migration anchoring ───
async function anchorMigrationOnChain(batchId, merkleRoot, recordCount) {
  const c = getContract("admin");
  const tx = await c.anchorMigration(batchId, merkleRoot, recordCount);
  const receipt = await tx.wait();
  return { txHash: receipt.hash };
}

// ─── Read operations ───
async function getParcelFromChain(parcelId) {
  const c = getContract();
  return await c.getParcel(parcelId);
}

async function getTransferFromChain(transferId) {
  const c = getContract();
  return await c.getTransfer(transferId);
}

// ─── Event history ───
async function getParcelHistory(parcelId) {
  const c = getContract();
  const events = [];

  // Get all relevant events for this parcel
  const regFilter = c.filters.LandRegistered(parcelId);
  const regEvents = await c.queryFilter(regFilter, 0, "latest");
  for (const e of regEvents) {
    const block = await e.getBlock();
    events.push({
      type: "registered",
      parcelId: e.args[0],
      owner: e.args[1],
      documentHash: e.args[2],
      timestamp: Number(block.timestamp),
      txHash: e.transactionHash,
      blockNumber: e.blockNumber,
    });
  }

  const hashFilter = c.filters.HashAnchored(parcelId);
  const hashEvents = await c.queryFilter(hashFilter, 0, "latest");
  for (const e of hashEvents) {
    const block = await e.getBlock();
    events.push({
      type: "hash_anchored",
      parcelId: e.args[0],
      hash: e.args[1],
      timestamp: Number(block.timestamp),
      txHash: e.transactionHash,
      blockNumber: e.blockNumber,
    });
  }

  // Transfer events (not indexed by parcelId, so filter manually)
  const execFilter = c.filters.TransferExecuted();
  const execEvents = await c.queryFilter(execFilter, 0, "latest");
  for (const e of execEvents) {
    if (e.args[1] === parcelId) {
      const block = await e.getBlock();
      events.push({
        type: "transfer_executed",
        transferId: Number(e.args[0]),
        parcelId: e.args[1],
        from: e.args[2],
        to: e.args[3],
        timestamp: Number(block.timestamp),
        txHash: e.transactionHash,
        blockNumber: e.blockNumber,
      });
    }
  }

  events.sort((a, b) => a.timestamp - b.timestamp);
  return events;
}

// ─── Assign role on-chain ───
async function assignRoleOnChain(address, role) {
  const roleMap = { citizen: 1, officer: 2, admin: 3 };
  const c = getContract("admin");
  const tx = await c.assignRole(address, roleMap[role] || 0);
  const receipt = await tx.wait();
  return { txHash: receipt.hash };
}

module.exports = {
  loadConfig,
  registerLandOnChain,
  anchorDocumentHash,
  initiateTransferOnChain,
  confirmTransferBuyerOnChain,
  approveTransferOnChain,
  executeTransferOnChain,
  cancelTransferOnChain,
  anchorMigrationOnChain,
  getParcelFromChain,
  getTransferFromChain,
  getParcelHistory,
  assignRoleOnChain,
  getProvider,
};
