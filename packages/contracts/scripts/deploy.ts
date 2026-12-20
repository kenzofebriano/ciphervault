import * as fs from "fs";
import * as path from "path";
import { artifacts, ethers, network } from "hardhat";

const DEFAULT_CUSDC_MOCK = "0xbD875FBC6048461f703691793049Da082CeF9e78";
const DEFAULT_USDC_MOCK = "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC";

async function main(): Promise<void> {
  const [deployer] = await ethers.getSigners();
  if (!deployer) {
    throw new Error(
      "No deployer account configured. Set DEPLOYER_PRIVATE_KEY in packages/contracts/.env"
    );
  }

  const net = await ethers.provider.getNetwork();
  const balance = await ethers.provider.getBalance(deployer.address);

  console.log("======================================================");
  console.log("CipherVaultGovernor Deployment");
  console.log(`Network:  ${network.name} (chainId: ${net.chainId.toString()})`);
  console.log(`Deployer: ${deployer.address}`);
  console.log(`Balance:  ${ethers.formatEther(balance)} BNB`);
  console.log("======================================================");

  const GovernorFactory = await ethers.getContractFactory("CipherVaultGovernor");
  const governor = await GovernorFactory.deploy();
  await governor.waitForDeployment();

  const governorAddress = await governor.getAddress();
  const deployTx = governor.deploymentTransaction();

  console.log(`CipherVaultGovernor deployed to: ${governorAddress}`);
  if (deployTx) {
    console.log(`Transaction hash: ${deployTx.hash}`);
    if (net.chainId === 97n) {
      console.log(`BscScan: https://testnet.bscscan.com/address/${governorAddress}`);
    }
  }

  const artifact = await artifacts.readArtifact("CipherVaultGovernor");
  const deploymentPath = path.resolve(
    __dirname,
    "..",
    "deployments",
    `${network.name}.json`
  );

  const deploymentPayload = {
    chainId: Number(net.chainId),
    network: network.name,
    cipherVaultGovernor: governorAddress,
    creationTransactionHash: deployTx ? deployTx.hash : null,
    cUSDCMock: process.env.CUSDC_MOCK_ADDRESS || DEFAULT_CUSDC_MOCK,
    usdcMock: process.env.USDC_MOCK_ADDRESS || DEFAULT_USDC_MOCK,
    abi: artifact.abi,
  };

  fs.mkdirSync(path.dirname(deploymentPath), { recursive: true });
  fs.writeFileSync(
    deploymentPath,
    JSON.stringify(deploymentPayload, null, 2) + "\n",
    "utf8"
  );

  console.log(`Saved deployment manifest + ABI to ${deploymentPath}`);

  // Only auto-sync VITE_GOVERNOR_ADDRESS to apps/web/.env when deploying to BSC Testnet (chainId 97)
  if (net.chainId === 97n) {
    const webEnvPath = path.resolve(
      __dirname,
      "..",
      "..",
      "..",
      "apps",
      "web",
      ".env"
    );
    let webEnvContent = fs.existsSync(webEnvPath)
      ? fs.readFileSync(webEnvPath, "utf8")
      : "";
    if (/^VITE_GOVERNOR_ADDRESS=/m.test(webEnvContent)) {
      webEnvContent = webEnvContent.replace(
        /^VITE_GOVERNOR_ADDRESS=.*$/m,
        `VITE_GOVERNOR_ADDRESS=${governorAddress}`
      );
    } else {
      webEnvContent =
        (webEnvContent ? webEnvContent.trimEnd() + "\n" : "") +
        `VITE_GOVERNOR_ADDRESS=${governorAddress}\n`;
    }
    fs.writeFileSync(webEnvPath, webEnvContent, "utf8");
    console.log(
      `Auto-synced VITE_GOVERNOR_ADDRESS=${governorAddress} to ${webEnvPath}`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
