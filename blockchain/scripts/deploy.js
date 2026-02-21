const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer, officer, citizen1, citizen2] = await hre.ethers.getSigners();

  console.log("Deploying LandRegistry with account:", deployer.address);

  const LandRegistry = await hre.ethers.getContractFactory("LandRegistry");
  const registry = await LandRegistry.deploy();
  await registry.waitForDeployment();

  const contractAddress = await registry.getAddress();
  console.log("LandRegistry deployed to:", contractAddress);

  // Assign roles: deployer is already Admin
  // Make second account an Officer
  let tx = await registry.assignRole(officer.address, 2); // Officer
  await tx.wait();
  console.log("Officer role assigned to:", officer.address);

  // Make third and fourth accounts Citizens
  tx = await registry.assignRole(citizen1.address, 1); // Citizen
  await tx.wait();
  console.log("Citizen role assigned to:", citizen1.address);

  tx = await registry.assignRole(citizen2.address, 1); // Citizen
  await tx.wait();
  console.log("Citizen role assigned to:", citizen2.address);

  // Write deployment info for backend consumption
  const deploymentInfo = {
    contractAddress,
    deployer: deployer.address,
    officer: officer.address,
    citizen1: citizen1.address,
    citizen2: citizen2.address,
    network: hre.network.name,
    chainId: (await hre.ethers.provider.getNetwork()).chainId.toString(),
    deployedAt: new Date().toISOString(),
  };

  const outDir = path.join(__dirname, "..", "..", "backend", "src", "config");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(
    path.join(outDir, "deployment.json"),
    JSON.stringify(deploymentInfo, null, 2)
  );

  // Also copy ABI
  const artifactPath = path.join(
    __dirname,
    "..",
    "artifacts",
    "contracts",
    "LandRegistry.sol",
    "LandRegistry.json"
  );
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
  fs.writeFileSync(
    path.join(outDir, "LandRegistryABI.json"),
    JSON.stringify(artifact.abi, null, 2)
  );

  // Copy to frontend too
  const frontendConfigDir = path.join(__dirname, "..", "..", "frontend", "src", "config");
  fs.mkdirSync(frontendConfigDir, { recursive: true });
  fs.writeFileSync(
    path.join(frontendConfigDir, "deployment.json"),
    JSON.stringify(deploymentInfo, null, 2)
  );
  fs.writeFileSync(
    path.join(frontendConfigDir, "LandRegistryABI.json"),
    JSON.stringify(artifact.abi, null, 2)
  );

  console.log("\nDeployment info written to backend/src/config/ and frontend/src/config/");
  console.log("Done!");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
