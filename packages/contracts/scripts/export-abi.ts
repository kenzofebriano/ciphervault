import * as fs from "fs";
import * as path from "path";

const DEFAULT_CUSDC_MOCK = "0xbD875FBC6048461f703691793049Da082CeF9e78";
const DEFAULT_USDC_MOCK = "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC";
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

function main(): void {
  const rootDir = path.resolve(__dirname, "..");
  const artifactPath = path.join(
    rootDir,
    "artifacts",
    "contracts",
    "CipherVaultGovernor.sol",
    "CipherVaultGovernor.json"
  );
  const deploymentPath = path.join(rootDir, "deployments", "bscTestnet.json");

  if (!fs.existsSync(artifactPath)) {
    throw new Error(
      `Compiled artifact not found at ${artifactPath}. Run "hardhat compile" first.`
    );
  }

  const artifactRaw = fs.readFileSync(artifactPath, "utf8");
  const artifact = JSON.parse(artifactRaw) as { abi: unknown[] };

  let existingAddress = ZERO_ADDRESS;
  let existingCUsdc = DEFAULT_CUSDC_MOCK;
  let existingUsdc = DEFAULT_USDC_MOCK;

  if (fs.existsSync(deploymentPath)) {
    try {
      const existing = JSON.parse(fs.readFileSync(deploymentPath, "utf8")) as {
        cipherVaultGovernor?: string;
        cUSDCMock?: string;
        usdcMock?: string;
      };
      if (existing.cipherVaultGovernor) {
        existingAddress = existing.cipherVaultGovernor;
      }
      if (existing.cUSDCMock) {
        existingCUsdc = existing.cUSDCMock;
      }
      if (existing.usdcMock) {
        existingUsdc = existing.usdcMock;
      }
    } catch {
      // Fall back to defaults if existing JSON is malformed
    }
  }

  const deploymentPayload = {
    chainId: 97,
    network: "bscTestnet",
    cipherVaultGovernor: existingAddress,
    cUSDCMock: existingCUsdc,
    usdcMock: existingUsdc,
    abi: artifact.abi,
  };

  fs.mkdirSync(path.dirname(deploymentPath), { recursive: true });
  fs.writeFileSync(
    deploymentPath,
    JSON.stringify(deploymentPayload, null, 2) + "\n",
    "utf8"
  );

  console.log(
    `[export-abi] Wrote ${artifact.abi.length} ABI entries to ${deploymentPath}`
  );
}

main();
