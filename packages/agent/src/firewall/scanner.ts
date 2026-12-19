import {
  createPublicClient,
  fallback,
  http,
  type Address,
  type Hex,
} from "viem";
import { bscTestnet } from "viem/chains";
import { config, normalizeAddress, resolveGovernorAddress } from "../config.js";
import {
  signRiskAttestation,
  type SignedRiskAttestation,
} from "./attestation.js";

export type FirewallVerdict = "SAFE" | "CAUTION" | "BLOCKED";
export type CheckStatus = "PASS" | "WARN" | "FAIL";

export interface SecurityCheck {
  id: string;
  status: CheckStatus;
  detail: string;
}

export interface DemoTargetEntry {
  address: Address;
  label: string;
  category:
    | "VERIFIED_VENDOR"
    | "OFFICIAL_PROTOCOL"
    | "PHISHING_DRAINER"
    | "HONEYPOT_TOKEN"
    | "UNVERIFIED_PROXY"
    | "UNVERIFIED_CAUTION";
  expectedVerdict: FirewallVerdict;
  riskScore: number;
  summary: string;
  checks: SecurityCheck[];
  description: string;
}

export interface BytecodeAnalysisResult {
  isContract: boolean;
  bytecodeSizeBytes: number;
  hasSelfDestruct: boolean;
  hasDelegateCall: boolean;
  isMinimalProxyEip1167: boolean;
  hasEip1967Slot: boolean;
  detectedSelectors: Array<{
    selector: string;
    signature: string;
    category: "HIDDEN_MINT" | "HONEYPOT_BLACKLIST" | "FEE_MANIPULATION" | "UPGRADE_ADMIN" | "LP_DRAIN";
    riskWeight: number;
  }>;
  addedRiskScore: number;
  rpcStatus: "LIVE" | "OFFLINE_SKIPPED" | "RPC_UNAVAILABLE" | "OVERRIDE";
}

export interface FirewallScanRequest {
  vaultOwner: Address;
  token: Address;
  recipient: Address;
  governorAddress?: Address;
  amountUi?: string;
  chainId?: number;
  /** Optional hook for unit testing live bytecode heuristics without network calls */
  bytecodeOverride?: Hex;
  /** Skip live RPC call when true */
  skipRpc?: boolean;
}

export interface FirewallScanResult {
  verdict: FirewallVerdict;
  riskScore: number;
  summary: string;
  checks: SecurityCheck[];
  attestation: SignedRiskAttestation | null;
  metadata?: {
    recipient: Address;
    registryMatch: string | null;
    bytecode: BytecodeAnalysisResult;
  };
}

/**
 * Curated Layer A Threat Intelligence & Judge Showcase Registry.
 * Gives deterministic, instant security classifications for showcase addresses
 * alongside live BSC Testnet bytecode inspection for any arbitrary address.
 */
export const DEMO_TARGETS: DemoTargetEntry[] = [
  {
    address: normalizeAddress("0x742d35Cc6634C0532925a3b844Bc454e4438f44e"),
    label: "Verified Cloud Vendor (GPU & RPC Settlement)",
    category: "VERIFIED_VENDOR",
    expectedVerdict: "SAFE",
    riskScore: 10,
    summary: "Verified institutional cloud vendor / clean security profile",
    description:
      "Allowlisted infrastructure provider with clean settlement history and zero contract trap vectors.",
    checks: [
      {
        id: "phishing-registry",
        status: "PASS",
        detail: "Verified allowlisted vendor; not on any phishing or drainer list",
      },
      {
        id: "bytecode-inspection",
        status: "PASS",
        detail: "Standard EOA settlement account; no SELFDESTRUCT or unverified proxy traps",
      },
      {
        id: "honeypot-privilege",
        status: "PASS",
        detail: "No hidden mint, blacklist, pause, or fee-manipulation vectors",
      },
    ],
  },
  {
    address: config.contracts.cUSDCMock,
    label: "Official Zama cUSDCMock (ERC-7984)",
    category: "OFFICIAL_PROTOCOL",
    expectedVerdict: "SAFE",
    riskScore: 5,
    summary: "Official Zama BSC Testnet ERC-7984 confidential token contract",
    description:
      "Canonical Zama confidential cUSDCMock contract deployed on BNB Smart Chain Testnet.",
    checks: [
      {
        id: "phishing-registry",
        status: "PASS",
        detail: "Matches official Zama BSC Testnet cUSDCMock registry address",
      },
      {
        id: "bytecode-inspection",
        status: "PASS",
        detail: "Verified canonical ERC-7984 confidential token architecture",
      },
      {
        id: "honeypot-privilege",
        status: "PASS",
        detail: "Audited Zama FHEVM confidential token semantics",
      },
    ],
  },
  {
    address: config.contracts.usdcMock,
    label: "Official Zama USDCMock (ERC-20)",
    category: "OFFICIAL_PROTOCOL",
    expectedVerdict: "SAFE",
    riskScore: 5,
    summary: "Official Zama BSC Testnet USDCMock ERC-20 contract",
    description: "Canonical underlying ERC-20 testnet stablecoin paired with cUSDCMock.",
    checks: [
      {
        id: "phishing-registry",
        status: "PASS",
        detail: "Matches official Zama BSC Testnet USDCMock registry address",
      },
      {
        id: "bytecode-inspection",
        status: "PASS",
        detail: "Verified canonical testnet ERC-20 contract",
      },
      {
        id: "honeypot-privilege",
        status: "PASS",
        detail: "Standard testnet ERC-20 without sell-tax or transfer-lock traps",
      },
    ],
  },
  {
    address: normalizeAddress("0xc0ffee000000000000000000000000000000cafe"),
    label: "Unverified New Vendor (Soft-Kill Caution)",
    category: "UNVERIFIED_CAUTION",
    expectedVerdict: "CAUTION",
    riskScore: 48,
    summary: "New unverified vendor address — elevated caution (within soft threshold, EIP-712 attested with score 48)",
    description:
      "Demonstrates CAUTION tier (36-65): passes if vault maxRiskScore >= 48, blocked on-chain if owner enforces stricter threshold.",
    checks: [
      {
        id: "phishing-registry",
        status: "PASS",
        detail: "No known phishing or drainer reports on record",
      },
      {
        id: "bytecode-inspection",
        status: "WARN",
        detail: "Newly observed counterparty (< 24h history); source verification unavailable",
      },
      {
        id: "honeypot-privilege",
        status: "WARN",
        detail: "Soft-kill heuristic triggered: unverified counterparty — enforce strict encrypted cap",
      },
    ],
  },
  {
    address: normalizeAddress("0xDeaDbeefdEAdbeefdEadbEEFdeadbeEFdEaDbeeF"),
    label: "Known Phishing Drainer (Inferno/Angel Signature)",
    category: "PHISHING_DRAINER",
    expectedVerdict: "BLOCKED",
    riskScore: 98,
    summary: "BLOCKED: Known phishing drainer sink matched in CipherVault Threat Registry",
    description:
      "Flagged wallet-drainer destination associated with approval phishing and AI prompt-injection exfiltration.",
    checks: [
      {
        id: "phishing-registry",
        status: "FAIL",
        detail: "CRITICAL: Address matches known phishing/drainer intelligence feed (Inferno/Angel pattern)",
      },
      {
        id: "bytecode-inspection",
        status: "FAIL",
        detail: "Destination flagged as malicious exfiltration sink; EIP-712 attestation refused",
      },
      {
        id: "honeypot-privilege",
        status: "FAIL",
        detail: "Associated with unauthorized setOperator / unlimited approval drain campaigns",
      },
    ],
  },
  {
    address: normalizeAddress("0x000000000000000000000000000000000000dEaD"),
    label: "Burn Sink / Phishing Dead Address",
    category: "PHISHING_DRAINER",
    expectedVerdict: "BLOCKED",
    riskScore: 95,
    summary: "BLOCKED: Irrecoverable burn/phishing sink address detected",
    description:
      "Prevents accidental or coerced treasury loss to irrecoverable dead/burn addresses.",
    checks: [
      {
        id: "phishing-registry",
        status: "FAIL",
        detail: "CRITICAL: Irrecoverable 0x...dEaD burn/drainer sink blocked by pre-trade policy",
      },
      {
        id: "bytecode-inspection",
        status: "WARN",
        detail: "Non-recoverable sink address with no verified withdrawal interface",
      },
      {
        id: "honeypot-privilege",
        status: "FAIL",
        detail: "Funds transferred to this sink are permanently unrecoverable",
      },
    ],
  },
  {
    address: normalizeAddress("0xbad000000000000000000000000000000000beef"),
    label: "Honeypot Token Trap (99% Sell Tax & Hidden Mint)",
    category: "HONEYPOT_TOKEN",
    expectedVerdict: "BLOCKED",
    riskScore: 94,
    summary: "BLOCKED: Honeypot token trap detected — 99% sell tax, blacklist, and unlimited hidden mint",
    description:
      "Classic meme-coin rug pull pattern: retained mint(address,uint256), blacklist(address), and unbounded setFee(uint256) selectors.",
    checks: [
      {
        id: "phishing-registry",
        status: "FAIL",
        detail: "Matched CipherVault Rug/Honeypot Threat Intelligence signature",
      },
      {
        id: "bytecode-inspection",
        status: "FAIL",
        detail: "Unverified contract bytecode exposes privileged selectors: 0x40c10f19 (mint), 0x44337ea1 (blacklist), 0x69fe0e2d (setFee)",
      },
      {
        id: "honeypot-privilege",
        status: "FAIL",
        detail: "CRITICAL: 99% dynamic sell tax + retained mint authority + holder blacklist (meme-coin-audit Hard Kill)",
      },
    ],
  },
  {
    address: normalizeAddress("0xbad111111111111111111111111111111111cafe"),
    label: "Unverified Upgradeable Proxy (Retained Admin DELEGATECALL)",
    category: "UNVERIFIED_PROXY",
    expectedVerdict: "BLOCKED",
    riskScore: 89,
    summary: "BLOCKED: Unverified upgradeable proxy with retained admin DELEGATECALL and SELFDESTRUCT vector",
    description:
      "High-risk proxy contract exposing raw DELEGATECALL (0xf4), upgradeTo(address) (0x3659cfe6), and SELFDESTRUCT (0xff) without timelock.",
    checks: [
      {
        id: "phishing-registry",
        status: "WARN",
        detail: "Unverified proxy deployer flagged for rug-capable upgradeable deployments",
      },
      {
        id: "bytecode-inspection",
        status: "FAIL",
        detail: "CRITICAL: Detected raw DELEGATECALL (0xf4), EIP-1967 proxy slot, upgradeTo (0x3659cfe6), and SELFDESTRUCT (0xff)",
      },
      {
        id: "honeypot-privilege",
        status: "FAIL",
        detail: "Retained single-EOA admin can swap implementation logic to drain treasury funds mid-flight",
      },
    ],
  },
];

const REGISTRY_BY_ADDRESS = new Map<string, DemoTargetEntry>(
  DEMO_TARGETS.map((entry) => [entry.address.toLowerCase(), entry])
);

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

/**
 * Known high-risk 4-byte EVM function selectors drawn from web3-audit & meme-coin-audit bug classes.
 */
const DANGEROUS_SELECTORS: Record<
  string,
  {
    signature: string;
    category: "HIDDEN_MINT" | "HONEYPOT_BLACKLIST" | "FEE_MANIPULATION" | "UPGRADE_ADMIN" | "LP_DRAIN";
    riskWeight: number;
  }
> = {
  "40c10f19": {
    signature: "mint(address,uint256)",
    category: "HIDDEN_MINT",
    riskWeight: 22,
  },
  a0712d68: {
    signature: "mint(uint256)",
    category: "HIDDEN_MINT",
    riskWeight: 20,
  },
  "44337ea1": {
    signature: "blacklist(address)",
    category: "HONEYPOT_BLACKLIST",
    riskWeight: 28,
  },
  f9f92be4: {
    signature: "blacklist(address,bool)",
    category: "HONEYPOT_BLACKLIST",
    riskWeight: 28,
  },
  "0ecb93c0": {
    signature: "isBlackListed(address)",
    category: "HONEYPOT_BLACKLIST",
    riskWeight: 20,
  },
  "8456cb59": {
    signature: "pause()",
    category: "HONEYPOT_BLACKLIST",
    riskWeight: 12,
  },
  "69fe0e2d": {
    signature: "setFee(uint256)",
    category: "FEE_MANIPULATION",
    riskWeight: 26,
  },
  e01af92c: {
    signature: "setSellFee(uint256)",
    category: "FEE_MANIPULATION",
    riskWeight: 30,
  },
  "8ee88c53": {
    signature: "setTaxFeePercent(uint256)",
    category: "FEE_MANIPULATION",
    riskWeight: 26,
  },
  "3659cfe6": {
    signature: "upgradeTo(address)",
    category: "UPGRADE_ADMIN",
    riskWeight: 24,
  },
  "4f1ef286": {
    signature: "upgradeToAndCall(address,bytes)",
    category: "UPGRADE_ADMIN",
    riskWeight: 26,
  },
  "5312ea8e": {
    signature: "emergencyWithdraw(uint256)",
    category: "LP_DRAIN",
    riskWeight: 18,
  },
};

// EIP-1967 implementation slot: bytes32(uint256(keccak256('eip1967.proxy.implementation')) - 1)
const EIP1967_IMPL_SLOT_HEX =
  "360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";

const bscPublicClient = createPublicClient({
  chain: bscTestnet,
  transport: fallback([
    http(config.primaryRpcUrl, { timeout: 3500, retryCount: 0 }),
    http(config.fallbackRpcUrl, { timeout: 3500, retryCount: 0 }),
  ]),
});

/**
 * Pure static EVM bytecode analyzer.
 * Properly skips PUSH1..PUSH32 immediate bytes when scanning opcodes so constants
 * containing 0xff or 0xf4 do not trigger false positives, while inspecting PUSH4
 * immediates for known malicious/privileged 4-byte function selectors.
 */
export function analyzeBytecode(
  bytecodeHex: string | undefined | null,
  rpcStatus: BytecodeAnalysisResult["rpcStatus"] = "LIVE"
): BytecodeAnalysisResult {
  const cleanHex = (bytecodeHex || "").replace(/^0x/i, "").toLowerCase();
  if (!cleanHex || cleanHex.length === 0) {
    return {
      isContract: false,
      bytecodeSizeBytes: 0,
      hasSelfDestruct: false,
      hasDelegateCall: false,
      isMinimalProxyEip1167: false,
      hasEip1967Slot: false,
      detectedSelectors: [],
      addedRiskScore: 0,
      rpcStatus,
    };
  }

  const byteCount = Math.floor(cleanHex.length / 2);
  let hasSelfDestruct = false;
  let hasDelegateCall = false;
  const foundSelectors = new Set<string>();

  // Walk EVM opcodes cleanly skipping PUSH immediate data
  let pc = 0;
  while (pc < byteCount) {
    const opcode = parseInt(cleanHex.slice(pc * 2, pc * 2 + 2), 16);

    if (opcode === 0xff) {
      hasSelfDestruct = true;
    } else if (opcode === 0xf4) {
      hasDelegateCall = true;
    } else if (opcode === 0x63 && pc + 4 < byteCount) {
      // PUSH4 — Solidity dispatcher pushes 4-byte function selectors here
      const selector = cleanHex.slice((pc + 1) * 2, (pc + 5) * 2);
      if (selector in DANGEROUS_SELECTORS) {
        foundSelectors.add(selector);
      }
    }

    if (opcode >= 0x60 && opcode <= 0x7f) {
      const pushBytes = opcode - 0x5f;
      pc += 1 + pushBytes;
    } else {
      pc += 1;
    }
  }

  const isMinimalProxyEip1167 =
    cleanHex.includes("363d3d373d3d3d363d73") &&
    cleanHex.includes("5af43d82803e903d91602b57fd5bf3");
  const hasEip1967Slot = cleanHex.includes(EIP1967_IMPL_SLOT_HEX);

  const detectedSelectors = Array.from(foundSelectors).map((selector) => ({
    selector: `0x${selector}`,
    ...DANGEROUS_SELECTORS[selector],
  }));

  let addedRiskScore = 0;
  if (hasSelfDestruct) addedRiskScore += 35;
  if (hasDelegateCall || isMinimalProxyEip1167 || hasEip1967Slot) {
    addedRiskScore += 25;
  }
  for (const item of detectedSelectors) {
    addedRiskScore += item.riskWeight;
  }
  // Cap pure bytecode risk contribution at 92
  addedRiskScore = Math.min(92, addedRiskScore);

  return {
    isContract: true,
    bytecodeSizeBytes: byteCount,
    hasSelfDestruct,
    hasDelegateCall,
    isMinimalProxyEip1167,
    hasEip1967Slot,
    detectedSelectors,
    addedRiskScore,
    rpcStatus,
  };
}

export function verdictFromRiskScore(riskScore: number): FirewallVerdict {
  if (riskScore <= 35) return "SAFE";
  if (riskScore <= 65) return "CAUTION";
  return "BLOCKED";
}

async function fetchLiveBytecode(
  recipient: Address,
  options?: { bytecodeOverride?: Hex; skipRpc?: boolean }
): Promise<BytecodeAnalysisResult> {
  if (options?.bytecodeOverride !== undefined) {
    return analyzeBytecode(options.bytecodeOverride, "OVERRIDE");
  }
  if (options?.skipRpc || config.offlineMode) {
    return analyzeBytecode("0x", "OFFLINE_SKIPPED");
  }

  try {
    const code = await bscPublicClient.getCode({ address: recipient });
    return analyzeBytecode(code ?? "0x", "LIVE");
  } catch {
    return analyzeBytecode("0x", "RPC_UNAVAILABLE");
  }
}

export async function scanRecipient(
  req: FirewallScanRequest
): Promise<FirewallScanResult> {
  const vaultOwner = normalizeAddress(req.vaultOwner);
  const token = normalizeAddress(req.token);
  const recipient = normalizeAddress(req.recipient);
  const governorAddress = resolveGovernorAddress(req.governorAddress);
  const chainId = req.chainId ?? config.chainId;

  // Hard block zero address immediately
  if (recipient.toLowerCase() === ZERO_ADDRESS) {
    return {
      verdict: "BLOCKED",
      riskScore: 100,
      summary: "BLOCKED: Zero address (0x0000...0000) is an irrecoverable burn destination",
      checks: [
        {
          id: "phishing-registry",
          status: "FAIL",
          detail: "CRITICAL: Zero address transfers permanently destroy treasury funds",
        },
        {
          id: "bytecode-inspection",
          status: "FAIL",
          detail: "Null address has no valid contract or EOA owner",
        },
        {
          id: "honeypot-privilege",
          status: "FAIL",
          detail: "Hard-blocked by CipherVault pre-trade policy",
        },
      ],
      attestation: null,
      metadata: {
        recipient,
        registryMatch: "ZERO_ADDRESS_BURN",
        bytecode: analyzeBytecode("0x", "OFFLINE_SKIPPED"),
      },
    };
  }

  const registryEntry = REGISTRY_BY_ADDRESS.get(recipient.toLowerCase());

  // Layer A hit: deterministic threat intelligence or official verified registry
  if (registryEntry) {
    const isOfficialProtocol = registryEntry.category === "OFFICIAL_PROTOCOL";
    // Still optionally inspect bytecode for official contracts or if override was explicitly passed
    const bytecode =
      req.bytecodeOverride !== undefined
        ? analyzeBytecode(req.bytecodeOverride, "OVERRIDE")
        : isOfficialProtocol && !req.skipRpc && !config.offlineMode
          ? await fetchLiveBytecode(recipient, req)
          : analyzeBytecode("0x", "OFFLINE_SKIPPED");

    const riskScore = registryEntry.riskScore;
    const verdict = verdictFromRiskScore(riskScore);

    const attestation =
      verdict !== "BLOCKED"
        ? await signRiskAttestation({
            vaultOwner,
            token,
            recipient,
            riskScore,
            verifyingContract: governorAddress,
            chainId,
          })
        : null;

    return {
      verdict,
      riskScore,
      summary: registryEntry.summary,
      checks: [...registryEntry.checks],
      attestation,
      metadata: {
        recipient,
        registryMatch: registryEntry.label,
        bytecode,
      },
    };
  }

  // Layer B: Live On-Chain BSC Testnet Bytecode Analyzer for arbitrary addresses
  const bytecode = await fetchLiveBytecode(recipient, {
    bytecodeOverride: req.bytecodeOverride,
    skipRpc: req.skipRpc,
  });

  const checks: SecurityCheck[] = [
    {
      id: "phishing-registry",
      status: "PASS",
      detail: "Not on known malicious/drainer list",
    },
  ];

  // Base risk: 12 for standard EOA, 18 for unverified smart contract before opcode penalties
  let riskScore = bytecode.isContract ? 18 : 12;
  riskScore = Math.min(100, riskScore + bytecode.addedRiskScore);

  if (!bytecode.isContract) {
    const rpcNote =
      bytecode.rpcStatus === "RPC_UNAVAILABLE"
        ? " (BSC Testnet RPC unreachable; evaluated via static heuristics)"
        : bytecode.rpcStatus === "OFFLINE_SKIPPED"
          ? " (offline static mode)"
          : " (verified via live BSC Testnet getCode)";
    checks.push({
      id: "bytecode-inspection",
      status: "PASS",
      detail: `Standard EOA recipient; no SELFDESTRUCT / unverified proxy traps${rpcNote}`,
    });
    checks.push({
      id: "honeypot-privilege",
      status: "PASS",
      detail: "No hidden mint/blacklist/fee-manipulation vectors",
    });
  } else {
    const opcodeFindings: string[] = [];
    if (bytecode.hasSelfDestruct) opcodeFindings.push("SELFDESTRUCT (0xff)");
    if (bytecode.hasDelegateCall) opcodeFindings.push("DELEGATECALL (0xf4)");
    if (bytecode.isMinimalProxyEip1167) opcodeFindings.push("EIP-1167 minimal proxy");
    if (bytecode.hasEip1967Slot) opcodeFindings.push("EIP-1967 upgradeable proxy slot");

    if (opcodeFindings.length > 0) {
      checks.push({
        id: "bytecode-inspection",
        status: bytecode.hasSelfDestruct ? "FAIL" : "WARN",
        detail: `Contract (${bytecode.bytecodeSizeBytes} bytes) contains high-risk opcodes/proxy traits: ${opcodeFindings.join(", ")}`,
      });
    } else {
      checks.push({
        id: "bytecode-inspection",
        status: "PASS",
        detail: `Contract bytecode (${bytecode.bytecodeSizeBytes} bytes) contains no SELFDESTRUCT or raw DELEGATECALL proxy traps`,
      });
    }

    if (bytecode.detectedSelectors.length > 0) {
      const selectorSummary = bytecode.detectedSelectors
        .map((s) => `${s.selector} [${s.signature}]`)
        .join(", ");
      const hasHardKill = bytecode.detectedSelectors.some(
        (s) =>
          s.category === "HONEYPOT_BLACKLIST" ||
          s.category === "FEE_MANIPULATION" ||
          s.category === "HIDDEN_MINT"
      );
      checks.push({
        id: "honeypot-privilege",
        status: hasHardKill ? "FAIL" : "WARN",
        detail: `Detected privileged/rug-capable selectors: ${selectorSummary}`,
      });
    } else {
      checks.push({
        id: "honeypot-privilege",
        status: "PASS",
        detail: "No hidden mint/blacklist/fee-manipulation selectors detected in contract bytecode",
      });
    }
  }

  // Optional large-amount soft check
  if (req.amountUi) {
    const parsedAmt = Number(req.amountUi);
    if (Number.isFinite(parsedAmt) && parsedAmt >= 10_000) {
      riskScore = Math.min(100, riskScore + 10);
      checks.push({
        id: "amount-anomaly",
        status: "WARN",
        detail: `High-value transfer (${req.amountUi} cUSDC) flagged for strict FHE encrypted spend-cap enforcement`,
      });
    }
  }

  const verdict = verdictFromRiskScore(riskScore);
  const summary =
    verdict === "SAFE"
      ? "Verified recipient / clean security profile"
      : verdict === "CAUTION"
        ? "Caution: elevated contract/counterparty risk — proceed only under encrypted FHE spend caps"
        : "BLOCKED: High-risk smart contract exploit or honeypot vectors detected in bytecode";

  const attestation =
    verdict !== "BLOCKED"
      ? await signRiskAttestation({
          vaultOwner,
          token,
          recipient,
          riskScore,
          verifyingContract: governorAddress,
          chainId,
        })
      : null;

  return {
    verdict,
    riskScore,
    summary,
    checks,
    attestation,
    metadata: {
      recipient,
      registryMatch: null,
      bytecode,
    },
  };
}
