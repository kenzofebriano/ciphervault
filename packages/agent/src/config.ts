import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getAddress, isAddress, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

export function safeIsAddress(value: unknown): value is string {
  return typeof value === "string" && isAddress(value.trim(), { strict: false });
}

export function normalizeAddress(value: string): Address {
  return getAddress(value.trim().toLowerCase() as Address);
}

/**
 * Official Zama BSC Testnet (Chain ID 97) contract addresses
 * Source of truth: docs/INTERFACE_SPEC.md
 */
export const ZAMA_BSC_TESTNET_CONTRACTS = {
  usdcMock: normalizeAddress("0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC"),
  cUSDCMock: normalizeAddress("0xbD875FBC6048461f703691793049Da082CeF9e78"),
  wrappersRegistry: normalizeAddress("0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43"),
  acl: normalizeAddress("0x9Adac873Ae2f737AF011f0778305Cff0B220ac36"),
  fhevmExecutor: normalizeAddress("0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08"),
  inputVerifier: normalizeAddress("0xDd378841F0125656b97818d9d371e1027Df4c424"),
  kmsVerifier: normalizeAddress("0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB"),
  decryptionGateway: normalizeAddress("0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478"),
} as const;

/**
 * Encrypted spend status codes stored on-chain as euint8
 * Source of truth: docs/INTERFACE_SPEC.md Section 3
 */
export const SPEND_STATUS = {
  STATUS_NONE: 0,
  STATUS_EXECUTED: 1,
  STATUS_CLAMPED_PER_TX: 2,
  STATUS_CLAMPED_DAILY_CAP: 3,
  STATUS_DARK_ORDER_FILLED: 4,
  STATUS_DARK_ORDER_SKIPPED: 5,
} as const;

export type SpendStatusCode = (typeof SPEND_STATUS)[keyof typeof SPEND_STATUS];

export const SPEND_STATUS_LABELS: Record<SpendStatusCode, string> = {
  [SPEND_STATUS.STATUS_NONE]: "STATUS_NONE",
  [SPEND_STATUS.STATUS_EXECUTED]: "STATUS_EXECUTED",
  [SPEND_STATUS.STATUS_CLAMPED_PER_TX]: "STATUS_CLAMPED_PER_TX",
  [SPEND_STATUS.STATUS_CLAMPED_DAILY_CAP]: "STATUS_CLAMPED_DAILY_CAP",
  [SPEND_STATUS.STATUS_DARK_ORDER_FILLED]: "STATUS_DARK_ORDER_FILLED",
  [SPEND_STATUS.STATUS_DARK_ORDER_SKIPPED]: "STATUS_DARK_ORDER_SKIPPED",
};

/**
 * DEMO-ONLY deterministic development keypairs (Hardhat/Anvil test accounts #1 and #2).
 * NEVER use in production or with real mainnet funds. Override via .env for custom testnet deployments.
 */
const DEMO_FIREWALL_SIGNER_PRIVATE_KEY: Hex =
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d";
const DEMO_AGENT_PRIVATE_KEY: Hex =
  "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a";

function normalizePrivateKey(raw: string | undefined, fallback: Hex): Hex {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (/^0x[0-9a-fA-F]{64}$/.test(trimmed)) {
    return trimmed as Hex;
  }
  return fallback;
}

function readDeployedGovernorAddress(): Address {
  const envGov = process.env.GOVERNOR_ADDRESS?.trim();
  if (envGov && safeIsAddress(envGov) && envGov.toLowerCase() !== "0x0000000000000000000000000000000000000000") {
    return normalizeAddress(envGov);
  }

  try {
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const deploymentPath = path.resolve(
      __dirname,
      "../../contracts/deployments/bscTestnet.json"
    );
    if (fs.existsSync(deploymentPath)) {
      const parsed = JSON.parse(fs.readFileSync(deploymentPath, "utf8")) as {
        cipherVaultGovernor?: string;
      };
      if (parsed.cipherVaultGovernor && safeIsAddress(parsed.cipherVaultGovernor)) {
        return normalizeAddress(parsed.cipherVaultGovernor);
      }
    }
  } catch {
    // Fallback to zero address if deployment artifact does not exist yet
  }

  return "0x0000000000000000000000000000000000000000";
}

const firewallSignerPrivateKey = normalizePrivateKey(
  process.env.FIREWALL_SIGNER_PRIVATE_KEY,
  DEMO_FIREWALL_SIGNER_PRIVATE_KEY
);
const agentPrivateKey = normalizePrivateKey(
  process.env.AGENT_PRIVATE_KEY,
  DEMO_AGENT_PRIVATE_KEY
);

const firewallSignerAccount = privateKeyToAccount(firewallSignerPrivateKey);
const agentAccount = privateKeyToAccount(agentPrivateKey);

export const config = {
  serviceName: "ciphervault-agent" as const,
  port: Number(process.env.PORT || 4000),
  chainId: Number(process.env.CHAIN_ID || 97),
  networkName: "BNB Smart Chain Testnet",
  primaryRpcUrl:
    process.env.BSC_TESTNET_RPC_URL ||
    "https://data-seed-prebsc-1-s1.binance.org:8545/",
  fallbackRpcUrl:
    process.env.BSC_TESTNET_FALLBACK_RPC_URL ||
    "https://bsc-testnet-rpc.publicnode.com",
  blockExplorerUrl: "https://testnet.bscscan.com",
  zamaRelayerUrl: "https://relayer.testnet.zama.org",
  contracts: ZAMA_BSC_TESTNET_CONTRACTS,
  defaultGovernorAddress: readDeployedGovernorAddress(),
  firewallSignerPrivateKey,
  firewallSignerAddress: firewallSignerAccount.address,
  agentPrivateKey,
  agentAddress: agentAccount.address,
  usingDemoKeys:
    !process.env.FIREWALL_SIGNER_PRIVATE_KEY || !process.env.AGENT_PRIVATE_KEY,
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || "",
  offlineMode: process.env.OFFLINE_MODE === "true",
  attestationTtlSeconds: Number(process.env.ATTESTATION_TTL_SECONDS || 600),
  allowedCorsOrigins: [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
  ],
};

export function resolveGovernorAddress(override?: string): Address {
  if (override && safeIsAddress(override)) {
    return normalizeAddress(override);
  }
  // Re-check deployment file lazily in case contracts were deployed after agent startup
  return readDeployedGovernorAddress();
}
