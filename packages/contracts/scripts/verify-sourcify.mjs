import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const contractsRoot = path.resolve(__dirname, "..");

const SOURCIFY_API_BASE = "https://sourcify.dev/server";
const DEFAULT_CREATION_TX_HASH =
  "0x58d0815830ae50f1c11c3adfb13e0376ae0a76e4c48da3bbbaacfd0672d43384";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const deploymentPath = path.join(contractsRoot, "deployments", "bscTestnet.json");
  if (!fs.existsSync(deploymentPath)) {
    throw new Error(`Deployment file not found: ${deploymentPath}`);
  }
  const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
  const chainId = deployment.chainId || 97;
  const address = deployment.cipherVaultGovernor;

  const dbgPath = path.join(
    contractsRoot,
    "artifacts",
    "contracts",
    "CipherVaultGovernor.sol",
    "CipherVaultGovernor.dbg.json"
  );
  if (!fs.existsSync(dbgPath)) {
    throw new Error(
      `Build debug artifact not found at ${dbgPath}. Run 'npm run compile' first.`
    );
  }
  const dbg = JSON.parse(fs.readFileSync(dbgPath, "utf8"));
  const buildInfoPath = path.resolve(path.dirname(dbgPath), dbg.buildInfo);
  const buildInfo = JSON.parse(fs.readFileSync(buildInfoPath, "utf8"));

  const payload = {
    stdJsonInput: buildInfo.input,
    compilerVersion: buildInfo.solcLongVersion,
    contractIdentifier: "contracts/CipherVaultGovernor.sol:CipherVaultGovernor",
    creationTransactionHash:
      process.env.CREATION_TX_HASH ||
      deployment.creationTransactionHash ||
      DEFAULT_CREATION_TX_HASH,
  };

  console.log("======================================================");
  console.log("CipherVaultGovernor Sourcify v2 Verification");
  console.log(`Chain ID:   ${chainId}`);
  console.log(`Contract:   ${address}`);
  console.log(`Compiler:   ${payload.compilerVersion}`);
  console.log(`CreationTx: ${payload.creationTransactionHash}`);
  console.log("======================================================");

  // Check if already verified
  const checkRes = await fetch(
    `${SOURCIFY_API_BASE}/v2/contract/${chainId}/${address}`
  );
  if (checkRes.ok) {
    const existing = await checkRes.json();
    if (existing && existing.match) {
      console.log(`Already verified on Sourcify! Match status: ${existing.match}`);
      console.log(`Sourcify Repo: https://repo.sourcify.dev/${chainId}/${address}`);
      return;
    }
  }

  const submitUrl = `${SOURCIFY_API_BASE}/v2/verify/${chainId}/${address}`;
  const res = await fetch(submitUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const bodyText = await res.text();
  let bodyJson = {};
  try {
    bodyJson = JSON.parse(bodyText);
  } catch {
    bodyJson = { raw: bodyText };
  }

  if (res.status === 409) {
    console.log("Contract is already verified on Sourcify (HTTP 409):", bodyJson);
    console.log(`Sourcify Repo: https://repo.sourcify.dev/${chainId}/${address}`);
    return;
  }

  if (!res.ok) {
    throw new Error(
      `Sourcify verification submission failed (HTTP ${res.status}): ${bodyText}`
    );
  }

  const verificationId = bodyJson.verificationId;
  console.log(`Verification job accepted! Ticket ID: ${verificationId}`);

  if (!verificationId) {
    console.log("Response:", bodyJson);
    return;
  }

  for (let attempt = 1; attempt <= 24; attempt++) {
    await sleep(2500);
    const pollRes = await fetch(`${SOURCIFY_API_BASE}/v2/verify/${verificationId}`);
    const pollData = await pollRes.json();
    console.log(
      `[Poll ${attempt}/24] isJobCompleted=${pollData.isJobCompleted}` +
        (pollData.contract?.match ? ` match=${pollData.contract.match}` : "")
    );

    if (pollData.isJobCompleted) {
      if (pollData.error) {
        throw new Error(
          `Sourcify job completed with error: ${JSON.stringify(pollData.error)}`
        );
      }
      const matchType =
        pollData.contract?.match ||
        pollData.contract?.runtimeMatch ||
        pollData.contract?.creationMatch ||
        "verified";
      console.log("======================================================");
      console.log(`VERIFIED SUCCESSFULLY (${matchType})`);
      console.log(`Sourcify Repo:   https://repo.sourcify.dev/${chainId}/${address}`);
      console.log(`Sourcify Lookup: https://sourcify.dev/#/lookup/${address}`);
      console.log("======================================================");
      return;
    }
  }

  throw new Error("Timed out waiting for Sourcify verification job to complete.");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
