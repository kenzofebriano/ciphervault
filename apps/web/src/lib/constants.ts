export const BSC_TESTNET_CHAIN_ID = 97 as const;

export const BSC_TESTNET_RPC_PRIMARY = "https://bsc-testnet-rpc.publicnode.com";
export const BSC_TESTNET_RPC_FALLBACK = "https://bsc-testnet.drpc.org";
export const BSCSCAN_TESTNET_URL = "https://testnet.bscscan.com";
export const ZAMA_RELAYER_URL = "https://relayer.testnet.zama.org";

export const OFFICIAL_ZAMA_BSC_TESTNET = {
  usdcMock: "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC" as `0x${string}`,
  cUSDCMock: "0xbD875FBC6048461f703691793049Da082CeF9e78" as `0x${string}`,
  wrappersRegistry: "0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43" as `0x${string}`,
  acl: "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36" as `0x${string}`,
  fhevmExecutor: "0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08" as `0x${string}`,
  inputVerifier: "0xDd378841F0125656b97818d9d371e1027Df4c424" as `0x${string}`,
  kmsVerifier: "0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB" as `0x${string}`,
  decryptionGateway: "0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478" as `0x${string}`,
} as const;

export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000" as `0x${string}`;

const EVM_ADDR_REGEX = /^0x[0-9a-fA-F]{40}$/;

export const DEFAULT_GOVERNOR_ADDRESS = (
  import.meta.env.VITE_GOVERNOR_ADDRESS &&
  EVM_ADDR_REGEX.test(import.meta.env.VITE_GOVERNOR_ADDRESS)
    ? import.meta.env.VITE_GOVERNOR_ADDRESS
    : "0x7802F0fce2b5AeB6EE80aAa575699DB1040b898e"
) as `0x${string}`;

export const DEMO_ADDRESSES = {
  vaultOwner: "0x9A8f2C7B104E6d423e9b55C7F2a8146d3B90E112" as `0x${string}`,
  aiAgent: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC" as `0x${string}`,
  firewallSigner: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8" as `0x${string}`,
  verifiedVendor: "0x742d35Cc6634C0532925a3b844Bc454e4438f44e" as `0x${string}`,
  honeypotTrap: "0xbad000000000000000000000000000000000beef" as `0x${string}`,
  unverifiedProxy: "0xbad111111111111111111111111111111111cafe" as `0x${string}`,
  complianceAuditor: "0xA1D1700000000000000000000000000000000099" as `0x${string}`,
} as const;

export const RISK_ATTESTATION_TYPES = {
  RiskAttestation: [
    { name: "vaultOwner", type: "address" },
    { name: "token", type: "address" },
    { name: "recipient", type: "address" },
    { name: "riskScore", type: "uint8" },
    { name: "expiry", type: "uint48" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;

export const EIP712_DOMAIN_NAME = "CipherVaultGovernor";
export const EIP712_DOMAIN_VERSION = "1";

export type SpendStatusCode = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface SpendStatusMeta {
  code: SpendStatusCode;
  constant: string;
  label: string;
  description: string;
  tone: "slate" | "emerald" | "amber" | "crimson" | "cyan";
}

export const STATUS_CODES: Record<SpendStatusCode, SpendStatusMeta> = {
  0: {
    code: 0,
    constant: "STATUS_NONE",
    label: "Vault Ready",
    description: "Vault initialized; no agent spend attempted yet",
    tone: "slate",
  },
  1: {
    code: 1,
    constant: "STATUS_EXECUTED",
    label: "Executed",
    description: "Payment approved by FHE Spend Governor; full encrypted amount transferred",
    tone: "emerald",
  },
  2: {
    code: 2,
    constant: "STATUS_CLAMPED_PER_TX",
    label: "Clamped (Per-Tx Cap)",
    description: "Requested amount exceeded encrypted maxPerTx; branchlessly clamped to 0",
    tone: "amber",
  },
  3: {
    code: 3,
    constant: "STATUS_CLAMPED_DAILY_CAP",
    label: "Clamped (Daily Cap)",
    description: "Cumulative spend exceeded encrypted dailyCap; branchlessly clamped to 0",
    tone: "crimson",
  },
  4: {
    code: 4,
    constant: "STATUS_DARK_ORDER_FILLED",
    label: "Dark Order Filled",
    description: "Market price met encrypted triggerPrice; confidential order executed",
    tone: "cyan",
  },
  5: {
    code: 5,
    constant: "STATUS_DARK_ORDER_SKIPPED",
    label: "Dark Order Skipped",
    description: "Market price did not meet encrypted triggerPrice; branchlessly clamped to 0",
    tone: "amber",
  },
  6: {
    code: 6,
    constant: "STATUS_INSUFFICIENT_BALANCE",
    label: "Insufficient Balance",
    description: "ERC-7984 balance below clamped transfer amount; branchlessly settled 0",
    tone: "crimson",
  },
};

export const CUSDC_DECIMALS = 6;

export function formatUsd6(raw: number): string {
  return raw.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function truncateAddress(addr: string, start = 6, end = 4): string {
  if (!addr || addr.length <= start + end + 2) return addr;
  return `${addr.slice(0, start)}...${addr.slice(-end)}`;
}

export function truncateHandle(handle: string, start = 14, end = 10): string {
  if (!handle || handle.length <= start + end + 3) return handle;
  return `${handle.slice(0, start)}...${handle.slice(-end)}`;
}
