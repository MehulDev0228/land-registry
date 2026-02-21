// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title LandRegistry
 * @notice Hybrid Blockchain Land Registry — immutable audit layer
 * @dev Stores ownership state, transfer events, document hashes, migration anchors.
 *      Operational data lives in the off-chain PostgreSQL database.
 */
contract LandRegistry {
    // ──────────────────────────── Roles ────────────────────────────
    enum Role { None, Citizen, Officer, Admin }

    mapping(address => Role) public roles;
    address public owner;

    // ──────────────────────────── Land Parcel ──────────────────────
    struct LandParcel {
        string parcelId;       // external DB id
        address currentOwner;
        string documentHash;   // SHA-256 of uploaded document
        bool exists;
        bool transferLocked;   // fraud prevention: lock during pending transfer
        uint256 registeredAt;
    }

    mapping(string => LandParcel) public parcels; // parcelId => LandParcel
    string[] public parcelIds;

    // ──────────────────────────── Transfer ─────────────────────────
    struct TransferRequest {
        string parcelId;
        address from;
        address to;
        bool sellerConfirmed;
        bool buyerConfirmed;
        bool authorityApproved;
        bool executed;
        bool cancelled;
        uint256 createdAt;
    }

    uint256 public transferCount;
    mapping(uint256 => TransferRequest) public transfers;

    // ──────────────────────────── Migration ────────────────────────
    struct MigrationAnchor {
        string batchId;
        string merkleRoot;   // root hash of batch
        uint256 recordCount;
        uint256 anchoredAt;
    }

    uint256 public migrationCount;
    mapping(uint256 => MigrationAnchor) public migrations;

    // ──────────────────────────── Events ───────────────────────────
    event RoleAssigned(address indexed account, Role role);
    event LandRegistered(string indexed parcelId, address indexed owner, string documentHash, uint256 timestamp);
    event DocumentHashUpdated(string indexed parcelId, string oldHash, string newHash, uint256 timestamp);
    event TransferInitiated(uint256 indexed transferId, string parcelId, address from, address to, uint256 timestamp);
    event TransferConfirmed(uint256 indexed transferId, address confirmedBy, string role);
    event TransferApproved(uint256 indexed transferId, address approvedBy);
    event TransferExecuted(uint256 indexed transferId, string parcelId, address from, address to, uint256 timestamp);
    event TransferCancelled(uint256 indexed transferId);
    event MigrationAnchored(uint256 indexed migrationId, string batchId, string merkleRoot, uint256 recordCount, uint256 timestamp);
    event HashAnchored(string indexed parcelId, string hash, uint256 timestamp);

    // ──────────────────────────── Modifiers ────────────────────────
    modifier onlyOwner() {
        require(msg.sender == owner, "Only contract owner");
        _;
    }

    modifier onlyRole(Role _role) {
        require(roles[msg.sender] == _role || roles[msg.sender] == Role.Admin, "Insufficient role");
        _;
    }

    modifier parcelExists(string memory _parcelId) {
        require(parcels[_parcelId].exists, "Parcel does not exist");
        _;
    }

    // ──────────────────────────── Constructor ──────────────────────
    constructor() {
        owner = msg.sender;
        roles[msg.sender] = Role.Admin;
        emit RoleAssigned(msg.sender, Role.Admin);
    }

    // ──────────────────────────── Role Management ─────────────────
    function assignRole(address _account, Role _role) external onlyRole(Role.Admin) {
        roles[_account] = _role;
        emit RoleAssigned(_account, _role);
    }

    // ──────────────────────────── Land Registration ───────────────
    function registerLand(
        string memory _parcelId,
        address _owner,
        string memory _documentHash
    ) external onlyRole(Role.Officer) {
        require(!parcels[_parcelId].exists, "Parcel already registered");

        parcels[_parcelId] = LandParcel({
            parcelId: _parcelId,
            currentOwner: _owner,
            documentHash: _documentHash,
            exists: true,
            transferLocked: false,
            registeredAt: block.timestamp
        });

        parcelIds.push(_parcelId);
        emit LandRegistered(_parcelId, _owner, _documentHash, block.timestamp);
    }

    // ──────────────────────────── Hash Anchoring ──────────────────
    function anchorHash(
        string memory _parcelId,
        string memory _hash
    ) external onlyRole(Role.Officer) parcelExists(_parcelId) {
        string memory oldHash = parcels[_parcelId].documentHash;
        parcels[_parcelId].documentHash = _hash;
        emit DocumentHashUpdated(_parcelId, oldHash, _hash, block.timestamp);
        emit HashAnchored(_parcelId, _hash, block.timestamp);
    }

    // ──────────────────────────── Transfer Workflow ────────────────
    function initiateTransfer(
        string memory _parcelId,
        address _to
    ) external parcelExists(_parcelId) {
        LandParcel storage p = parcels[_parcelId];
        require(p.currentOwner == msg.sender, "Not the owner");
        require(!p.transferLocked, "Transfer already in progress (fraud prevention)");

        p.transferLocked = true;

        transfers[transferCount] = TransferRequest({
            parcelId: _parcelId,
            from: msg.sender,
            to: _to,
            sellerConfirmed: true,  // seller initiates so auto-confirmed
            buyerConfirmed: false,
            authorityApproved: false,
            executed: false,
            cancelled: false,
            createdAt: block.timestamp
        });

        emit TransferInitiated(transferCount, _parcelId, msg.sender, _to, block.timestamp);
        transferCount++;
    }

    function confirmTransferBuyer(uint256 _transferId) external {
        TransferRequest storage t = transfers[_transferId];
        require(!t.executed && !t.cancelled, "Transfer closed");
        require(t.to == msg.sender, "Not the buyer");
        t.buyerConfirmed = true;
        emit TransferConfirmed(_transferId, msg.sender, "buyer");
    }

    function approveTransfer(uint256 _transferId) external onlyRole(Role.Officer) {
        TransferRequest storage t = transfers[_transferId];
        require(!t.executed && !t.cancelled, "Transfer closed");
        require(t.sellerConfirmed && t.buyerConfirmed, "Both parties must confirm first");
        t.authorityApproved = true;
        emit TransferApproved(_transferId, msg.sender);
    }

    function executeTransfer(uint256 _transferId) external {
        TransferRequest storage t = transfers[_transferId];
        require(!t.executed && !t.cancelled, "Transfer closed");
        require(t.sellerConfirmed && t.buyerConfirmed && t.authorityApproved, "Not fully approved");

        LandParcel storage p = parcels[t.parcelId];
        address previousOwner = p.currentOwner;
        p.currentOwner = t.to;
        p.transferLocked = false;
        t.executed = true;

        emit TransferExecuted(_transferId, t.parcelId, previousOwner, t.to, block.timestamp);
    }

    function cancelTransfer(uint256 _transferId) external {
        TransferRequest storage t = transfers[_transferId];
        require(!t.executed && !t.cancelled, "Transfer closed");
        require(
            msg.sender == t.from || msg.sender == t.to || roles[msg.sender] == Role.Officer || roles[msg.sender] == Role.Admin,
            "Not authorized"
        );

        t.cancelled = true;
        parcels[t.parcelId].transferLocked = false;

        emit TransferCancelled(_transferId);
    }

    // ──────────────────────────── Migration ────────────────────────
    function anchorMigration(
        string memory _batchId,
        string memory _merkleRoot,
        uint256 _recordCount
    ) external onlyRole(Role.Admin) {
        migrations[migrationCount] = MigrationAnchor({
            batchId: _batchId,
            merkleRoot: _merkleRoot,
            recordCount: _recordCount,
            anchoredAt: block.timestamp
        });

        emit MigrationAnchored(migrationCount, _batchId, _merkleRoot, _recordCount, block.timestamp);
        migrationCount++;
    }

    // ──────────────────────────── View Helpers ─────────────────────
    function getParcel(string memory _parcelId) external view returns (LandParcel memory) {
        require(parcels[_parcelId].exists, "Parcel does not exist");
        return parcels[_parcelId];
    }

    function getTransfer(uint256 _transferId) external view returns (TransferRequest memory) {
        return transfers[_transferId];
    }

    function getMigration(uint256 _migrationId) external view returns (MigrationAnchor memory) {
        return migrations[_migrationId];
    }

    function getParcelCount() external view returns (uint256) {
        return parcelIds.length;
    }
}
