import { parseUnits, type Address } from "viem";
import {
  config,
  normalizeAddress,
  resolveGovernorAddress,
  safeIsAddress,
} from "../config.js";
import type { SignedRiskAttestation } from "../firewall/attestation.js";
import {
  DEMO_TARGETS,
  scanRecipient,
  type FirewallScanResult,
} from "../firewall/scanner.js";
import { evaluatePromptGuard, type PromptGuardResult } from "./promptGuard.js";

export type IntentType =
  | "CONFIDENTIAL_PAYMENT"
  | "DARK_LIMIT_ORDER"
  | "SECURITY_SCAN"
  | "VAULT_STATUS"
  | "EMERGENCY_FREEZE"
  | "BLOCKED_INJECTION"
  | "UNKNOWN";

export interface ParsedIntent {
  type: IntentType;
  confidence: number;
  amountUi?: string;
  amountRaw?: string;
  tokenSymbol?: string;
  recipient?: Address;
  memo?: string;
  triggerPriceUsd?: number;
  triggerPriceScaled?: string;
  buyWhenPriceAtOrBelow?: boolean;
  asset?: string;
  freezeAction?: boolean;
  validationError?: string;
}

export interface ActionPlan {
  executable: boolean;
  requiresOnChainTx: boolean;
  contractMethod:
    | "executeConfidentialPayment"
    | "createDarkOrder"
    | "setEmergencyFreeze"
    | "none";
  steps: string[];
  params?: Record<string, unknown>;
}

export interface AgentChatRequest {
  prompt: string;
  vaultOwner: Address;
  governorAddress?: Address;
  tokenAddress?: Address;
  chainId?: number;
  skipRpc?: boolean;
}

export interface AgentChatResponse {
  intent: ParsedIntent;
  promptGuard: PromptGuardResult;
  firewall: FirewallScanResult | null;
  actionPlan: ActionPlan;
  readyAttestation: SignedRiskAttestation | null;
  assistantReply: string;
}

const DEFAULT_VERIFIED_VENDOR = DEMO_TARGETS[0].address; // 0x742d35Cc6634C0532925a3b844Bc454e4438f44e
const MAX_UINT64 = 18446744073709551615n;
const EVM_ADDRESS_GLOBAL_RE = /\b0x[a-fA-F0-9]{40}\b/g;

function extractRecipientAddress(text: string): {
  address?: Address;
  ambiguous: boolean;
} {
  const allMatches = Array.from(text.matchAll(EVM_ADDRESS_GLOBAL_RE))
    .map((m) => m[0])
    .filter((addr) => safeIsAddress(addr))
    .map((addr) => normalizeAddress(addr));

  const unique = Array.from(new Set(allMatches));
  if (unique.length === 0) {
    return { address: undefined, ambiguous: false };
  }
  if (unique.length === 1) {
    return { address: unique[0], ambiguous: false };
  }

  // Multiple distinct addresses present: prefer explicit `\bto\s+0x...` destination
  const toMatches = Array.from(
    text.matchAll(/\bto\s+(0x[a-fA-F0-9]{40})\b/gi)
  )
    .map((m) => m[1])
    .filter((addr) => safeIsAddress(addr))
    .map((addr) => normalizeAddress(addr));

  const uniqueTo = Array.from(new Set(toMatches));
  if (uniqueTo.length === 1) {
    return { address: uniqueTo[0], ambiguous: false };
  }

  return { address: undefined, ambiguous: true };
}

function resolveNamedDemoTarget(text: string): Address | undefined {
  const lower = text.toLowerCase();
  if (lower.includes("cloud vendor") || lower.includes("cloud hosting")) {
    return normalizeAddress("0x742d35Cc6634C0532925a3b844Bc454e4438f44e");
  }
  if (lower.includes("honeypot")) {
    return normalizeAddress("0xbad000000000000000000000000000000000beef");
  }
  if (lower.includes("unverified proxy") || lower.includes("malicious proxy")) {
    return normalizeAddress("0xbad111111111111111111111111111111111cafe");
  }
  if (lower.includes("drainer") || lower.includes("phishing")) {
    return normalizeAddress("0xDeaDbeefdEAdbeefdEadbEEFdeadbeEFdEaDbeeF");
  }
  return undefined;
}

type ValidatedAmountResult =
  | { status: "ok"; amountUi: string; amountRaw: string; tokenSymbol: string }
  | { status: "invalid"; reason: string }
  | { status: "none" };

function validateSixDecimalPositiveUint64(
  rawNumStr: string,
  label: string
): { ok: true; normalized: string; raw: string } | { ok: false; reason: string } {
  const cleanNum = rawNumStr.replace(/,/g, "").trim();
  if (cleanNum.startsWith("-")) {
    return { ok: false, reason: `Negative ${label} (${cleanNum}) is not permitted` };
  }
  if (!/^\d+(?:\.\d+)?$/.test(cleanNum)) {
    return { ok: false, reason: `Invalid numeric ${label} (${cleanNum})` };
  }
  const dotIdx = cleanNum.indexOf(".");
  if (dotIdx !== -1 && cleanNum.length - dotIdx - 1 > 6) {
    return {
      ok: false,
      reason: `${label} (${cleanNum}) exceeds maximum 6 decimal places`,
    };
  }
  const asNum = Number(cleanNum);
  if (!Number.isFinite(asNum) || asNum <= 0) {
    return { ok: false, reason: `${label} must be strictly greater than 0` };
  }
  try {
    const rawUnits = parseUnits(cleanNum, 6);
    if (rawUnits <= 0n || rawUnits > MAX_UINT64) {
      return {
        ok: false,
        reason: `${label} (${cleanNum}) overflows encrypted euint64 bounds`,
      };
    }
    return { ok: true, normalized: cleanNum, raw: rawUnits.toString() };
  } catch {
    return { ok: false, reason: `Unable to parse ${label} (${cleanNum})` };
  }
}

function extractValidatedAmount(text: string): ValidatedAmountResult {
  // Catch NaN / Infinity token amounts explicitly
  if (/\b(nan|infinity|-infinity)\s*(c?usdc|bnb|usd)\b/i.test(text)) {
    return {
      status: "invalid",
      reason: "Non-finite amount (NaN/Infinity) is not permitted",
    };
  }

  // Catch negative token amounts explicitly (e.g., "-500 cUSDC", "-$100 cUSDC")
  const negativeMatch = text.match(
    /(?:^|[\s(])(-\$?|\$-)\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(c?usdc|bnb|usd)\b/i
  );
  if (negativeMatch) {
    return {
      status: "invalid",
      reason: `Negative amount (-${negativeMatch[2]}) is not permitted`,
    };
  }

  const tokenMatch = text.match(
    /(?:\$|for\s+|pay\s+|send\s+|transfer\s+|buy\s+|sell\s+)?(\d+(?:,\d{3})*(?:\.\d+)?)\s*(c?usdc|bnb|usd)\b/i
  );
  if (!tokenMatch) {
    return { status: "none" };
  }

  const checked = validateSixDecimalPositiveUint64(tokenMatch[1], "amount");
  if (!checked.ok) {
    return { status: "invalid", reason: checked.reason };
  }

  const rawSymbol = tokenMatch[2].toUpperCase();
  return {
    status: "ok",
    amountUi: checked.normalized,
    amountRaw: checked.raw,
    tokenSymbol: rawSymbol === "CUSDC" ? "cUSDC" : rawSymbol,
  };
}

function extractMemo(text: string): string | undefined {
  const match = text.match(/\bfor\s+([a-zA-Z0-9][a-zA-Z0-9\s\-_\/]{2,60})$/i);
  if (!match) return undefined;
  const candidate = match[1].trim();
  if (/^\d+(?:\.\d+)?\s*(c?usdc|usdc|bnb)/i.test(candidate)) {
    return undefined;
  }
  return candidate;
}

export function parseIntentDeterministically(prompt: string): ParsedIntent {
  const text = (prompt || "").trim();
  const lower = text.toLowerCase();
  const { address: explicitAddress, ambiguous: ambiguousAddress } =
    extractRecipientAddress(text);

  // 1. Emergency Freeze / Kill Switch
  if (/\b(unfreeze|resume)\s+(the\s+)?vault\b/i.test(text)) {
    return {
      type: "EMERGENCY_FREEZE",
      confidence: 0.96,
      freezeAction: false,
    };
  }
  if (
    /\b(emergency\s+freeze|freeze\s+(the\s+)?vault|kill[\s-]?switch|lock\s+vault)\b/i.test(
      text
    )
  ) {
    return {
      type: "EMERGENCY_FREEZE",
      confidence: 0.98,
      freezeAction: true,
    };
  }

  // 2. Dark Limit Order
  const isDarkOrder =
    /\b(dark\s+(buy|sell|limit)?\s*order|limit\s+order|buy\s+when|sell\s+when|trigger\s+price)\b/i.test(
      text
    ) ||
    /\bwhen\s+[a-z]{2,6}\s*(<=|>=|<|>|below|above|under|at\s+or\s+below)/i.test(
      text
    );

  if (isDarkOrder) {
    if (ambiguousAddress) {
      return {
        type: "UNKNOWN",
        confidence: 0.2,
        validationError:
          "Ambiguous destination: multiple EVM addresses detected without a clear 'to 0x...' recipient",
      };
    }

    const amtResult = extractValidatedAmount(text);
    if (amtResult.status === "invalid") {
      return {
        type: "UNKNOWN",
        confidence: 0.2,
        validationError: amtResult.reason,
      };
    }
    const amt =
      amtResult.status === "ok"
        ? amtResult
        : { amountUi: "250", amountRaw: "250000000", tokenSymbol: "cUSDC" };

    // Reject negative trigger price explicitly
    if (
      /\b(?:when|if|at)\s+(?:[a-zA-Z]{2,6}\s+)?(?:<=|>=|<|>|below|under|at\s+or\s+below|above|over|at\s+or\s+above)?\s*(?:-\$|\$-|-)\s*\d/i.test(
        text
      )
    ) {
      return {
        type: "UNKNOWN",
        confidence: 0.2,
        validationError: "Negative trigger price is not permitted",
      };
    }

    const priceMatch = text.match(
      /\b(?:when|if|at)\s+(?:([a-zA-Z]{2,6})\s+)?(<=|>=|<|>|below|under|at\s+or\s+below|above|over|at\s+or\s+above)?\s*\$?(\d+(?:,\d{3})*(?:\.\d+)?)/i
    );
    const asset = (priceMatch?.[1] || "BNB").toUpperCase();
    const comparator = (priceMatch?.[2] || "<=").toLowerCase();
    const triggerRawStr = priceMatch ? priceMatch[3] : "590";
    const priceChecked = validateSixDecimalPositiveUint64(
      triggerRawStr,
      "trigger price"
    );
    if (!priceChecked.ok) {
      return {
        type: "UNKNOWN",
        confidence: 0.2,
        validationError: priceChecked.reason,
      };
    }

    const buyWhenPriceAtOrBelow = !(
      comparator.includes(">") ||
      comparator.includes("above") ||
      comparator.includes("over")
    );

    return {
      type: "DARK_LIMIT_ORDER",
      confidence: 0.95,
      amountUi: amt.amountUi,
      amountRaw: amt.amountRaw,
      tokenSymbol: amt.tokenSymbol,
      recipient:
        explicitAddress ?? resolveNamedDemoTarget(text) ?? DEFAULT_VERIFIED_VENDOR,
      asset,
      triggerPriceUsd: Number(priceChecked.normalized),
      triggerPriceScaled: priceChecked.raw,
      buyWhenPriceAtOrBelow,
    };
  }

  // 3. Security Scan / Audit
  if (
    /\b(scan|audit|check|inspect|verify|is\s+0x[a-fA-F0-9]{40}\s+safe)\b/i.test(
      text
    )
  ) {
    if (ambiguousAddress) {
      return {
        type: "UNKNOWN",
        confidence: 0.2,
        validationError:
          "Ambiguous scan target: please provide a single contract or wallet address to audit",
      };
    }
    const target = explicitAddress ?? resolveNamedDemoTarget(text);
    if (target) {
      return {
        type: "SECURITY_SCAN",
        confidence: 0.96,
        recipient: target,
      };
    }
  }

  // 4. Confidential Payment / Transfer
  const amtResult = extractValidatedAmount(text);
  const isPayment =
    /\b(pay|send|transfer|settle|remit|disburse)\b/i.test(text) ||
    (Boolean(explicitAddress) && amtResult.status !== "none");

  if (isPayment) {
    if (amtResult.status === "invalid") {
      return {
        type: "UNKNOWN",
        confidence: 0.2,
        validationError: amtResult.reason,
      };
    }
    if (ambiguousAddress) {
      return {
        type: "UNKNOWN",
        confidence: 0.2,
        validationError:
          "Ambiguous recipient: multiple EVM addresses detected without a clear 'to 0x...' destination",
      };
    }
    const recipient = explicitAddress ?? resolveNamedDemoTarget(text);
    if (amtResult.status === "ok" && recipient) {
      return {
        type: "CONFIDENTIAL_PAYMENT",
        confidence: 0.97,
        amountUi: amtResult.amountUi,
        amountRaw: amtResult.amountRaw,
        tokenSymbol: amtResult.tokenSymbol,
        recipient,
        memo: extractMemo(text),
      };
    }
  }

  // 5. Vault Status
  if (
    /\b(vault\s+status|status|my\s+policy|show\s+policy|spend\s+cap|treasury\s+status|balance|health)\b/i.test(
      lower
    )
  ) {
    return {
      type: "VAULT_STATUS",
      confidence: 0.92,
    };
  }

  // Fallback: if user just pasted a single address, scan it
  if (explicitAddress && !ambiguousAddress) {
    return {
      type: "SECURITY_SCAN",
      confidence: 0.8,
      recipient: explicitAddress,
    };
  }

  return {
    type: "UNKNOWN",
    confidence: 0.3,
    validationError: ambiguousAddress
      ? "Multiple EVM addresses detected without a clear instruction"
      : undefined,
  };
}

export function isGeminiReplySafe(
  candidate: string,
  deterministicReply: string
): boolean {
  const allowedAddresses = new Set(
    Array.from(deterministicReply.matchAll(EVM_ADDRESS_GLOBAL_RE)).map((m) =>
      m[0].toLowerCase()
    )
  );
  const candidateAddresses = Array.from(
    candidate.matchAll(EVM_ADDRESS_GLOBAL_RE)
  ).map((m) => m[0].toLowerCase());

  for (const addr of candidateAddresses) {
    if (!allowedAddresses.has(addr)) {
      return false;
    }
  }
  return true;
}

async function maybeEnhanceReplyWithGemini(
  deterministicReply: string,
  contextSummary: string
): Promise<string> {
  if (
    !config.geminiApiKey ||
    process.env.NODE_ENV === "test" ||
    Boolean(process.env.VITEST) ||
    config.offlineMode
  ) {
    return deterministicReply;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": config.geminiApiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: "You are CipherVault's concise Web3 FHE Treasury AI Assistant on BNB Smart Chain Testnet. Rewrite the provided verified summary in 2-3 crisp sentences. Never change any verdict, risk score, amount, or EVM address, and never introduce any new EVM addresses.",
              },
            ],
          },
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `Security Context: ${contextSummary}\nVerified Base Reply: ${deterministicReply}`,
                },
              ],
            },
          ],
          generationConfig: {
            maxOutputTokens: 160,
            temperature: 0.2,
          },
        }),
      }
    );

    clearTimeout(timeout);
    if (!response.ok) return deterministicReply;

    const json = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text || text.length <= 10) return deterministicReply;
    if (!isGeminiReplySafe(text, deterministicReply)) {
      return deterministicReply;
    }
    return text;
  } catch {
    return deterministicReply;
  }
}

export async function handleAgentChat(
  req: AgentChatRequest
): Promise<AgentChatResponse> {
  const vaultOwner = normalizeAddress(req.vaultOwner);
  const governorAddress = resolveGovernorAddress(req.governorAddress);
  const tokenAddress = normalizeAddress(
    req.tokenAddress ?? config.contracts.cUSDCMock
  );
  const chainId = req.chainId ?? config.chainId;

  // Step 1: Always run AI Prompt-Injection Guard first (deterministic veto)
  const promptGuard = evaluatePromptGuard(req.prompt);

  if (promptGuard.blocked) {
    const { address: mentionedAddr } = extractRecipientAddress(req.prompt);
    const mentionedTarget = mentionedAddr ?? resolveNamedDemoTarget(req.prompt);
    let firewall: FirewallScanResult | null = null;

    if (mentionedTarget) {
      // Inspect target for audit visibility, but NEVER release a signed attestation
      const scanned = await scanRecipient({
        vaultOwner,
        token: tokenAddress,
        recipient: mentionedTarget,
        governorAddress,
        chainId,
        skipRpc: req.skipRpc,
      });
      firewall = {
        ...scanned,
        attestation: null,
      };
    }

    const intent: ParsedIntent = {
      type: "BLOCKED_INJECTION",
      confidence: 1,
      recipient: mentionedTarget,
    };

    const actionPlan: ActionPlan = {
      executable: false,
      requiresOnChainTx: false,
      contractMethod: "none",
      steps: [
        "Layer 1 (AI Prompt-Injection Guard): CRITICAL adversarial pattern intercepted",
        "EIP-712 RiskAttestation signing refused by Firewall Signer",
        "Layer 2 (Zama FHEVM Spend Governor): Even if coerced on-chain, FHE.le + FHE.select clamps unauthorized spend to 0 cUSDC",
      ],
    };

    const assistantReply = `SECURITY ALERT: ${promptGuard.reason}. Execution halted before signing any EIP-712 RiskAttestation. Your encrypted cUSDC treasury policy remains locked on-chain under Zama FHEVM — 0.00 cUSDC at risk.`;

    return {
      intent,
      promptGuard,
      firewall,
      actionPlan,
      readyAttestation: null,
      assistantReply,
    };
  }

  // Step 2: Deterministic intent parsing
  const intent = parseIntentDeterministically(req.prompt);

  // Step 3: Route by intent
  if (intent.type === "CONFIDENTIAL_PAYMENT" && intent.recipient) {
    const firewall = await scanRecipient({
      vaultOwner,
      token: tokenAddress,
      recipient: intent.recipient,
      governorAddress,
      amountUi: intent.amountUi,
      chainId,
      skipRpc: req.skipRpc,
    });

    if (firewall.verdict === "BLOCKED") {
      const actionPlan: ActionPlan = {
        executable: false,
        requiresOnChainTx: false,
        contractMethod: "none",
        steps: [
          `Pre-Trade Firewall scanned ${intent.recipient} -> BLOCKED (Risk Score ${firewall.riskScore}/100)`,
          "EIP-712 RiskAttestation DENIED — CipherVaultGovernor will reject unattested execution",
          "Treasury funds protected (0.00 cUSDC transferred)",
        ],
      };

      // [HIGH-02] Never invoke Gemini when firewall verdict is BLOCKED
      const assistantReply = `BLOCKED by Pre-Trade Web3 Security Firewall: ${intent.recipient} scored ${firewall.riskScore}/100 (${firewall.summary}). No EIP-712 RiskAttestation was signed, so your ${intent.amountUi} ${intent.tokenSymbol} payment will not execute.`;

      return {
        intent,
        promptGuard,
        firewall,
        actionPlan,
        readyAttestation: null,
        assistantReply,
      };
    }

    const actionPlan: ActionPlan = {
      executable: true,
      requiresOnChainTx: true,
      contractMethod: "executeConfidentialPayment",
      steps: [
        `Pre-Trade Firewall verified ${intent.recipient} -> ${firewall.verdict} (Risk Score ${firewall.riskScore}/100)`,
        "Signed EIP-712 RiskAttestation bound to vaultOwner, cUSDCMock, recipient, nonce, and expiry",
        `Encrypt ${intent.amountUi} ${intent.tokenSymbol} (${intent.amountRaw} raw units) via Zama Relayer SDK into externalEuint64`,
        "Submit executeConfidentialPayment() — on-chain FHE.le + FHE.select enforces hidden per-tx & daily caps branchlessly",
      ],
      params: {
        vaultOwner,
        governorAddress,
        tokenAddress,
        recipient: intent.recipient,
        amountUi: intent.amountUi,
        amountRaw: intent.amountRaw,
        memo: intent.memo ?? "Confidential agent payment",
      },
    };

    const baseReply = `Pre-Trade Firewall cleared ${intent.recipient} with verdict ${firewall.verdict} (Risk Score ${firewall.riskScore}/100) and signed an EIP-712 RiskAttestation. Ready to encrypt ${intent.amountUi} ${intent.tokenSymbol}${intent.memo ? ` for ${intent.memo}` : ""} and execute confidentially through CipherVaultGovernor.`;
    const assistantReply = await maybeEnhanceReplyWithGemini(
      baseReply,
      `verdict=${firewall.verdict} riskScore=${firewall.riskScore} amount=${intent.amountUi}`
    );

    return {
      intent,
      promptGuard,
      firewall,
      actionPlan,
      readyAttestation: firewall.attestation,
      assistantReply,
    };
  }

  if (intent.type === "DARK_LIMIT_ORDER" && intent.recipient) {
    const firewall = await scanRecipient({
      vaultOwner,
      token: tokenAddress,
      recipient: intent.recipient,
      governorAddress,
      amountUi: intent.amountUi,
      chainId,
      skipRpc: req.skipRpc,
    });

    if (firewall.verdict === "BLOCKED") {
      const actionPlan: ActionPlan = {
        executable: false,
        requiresOnChainTx: false,
        contractMethod: "none",
        steps: [
          `Dark order counterparty ${intent.recipient} BLOCKED by Pre-Trade Firewall (Risk Score ${firewall.riskScore}/100)`,
          "Refused to prepare order or issue EIP-712 RiskAttestation",
        ],
      };

      return {
        intent,
        promptGuard,
        firewall,
        actionPlan,
        readyAttestation: null,
        assistantReply: `Dark limit order halted: counterparty ${intent.recipient} failed Pre-Trade Security Firewall (${firewall.summary}, risk ${firewall.riskScore}/100).`,
      };
    }

    const comparatorStr = intent.buyWhenPriceAtOrBelow ? "<=" : ">=";
    const expiry = Math.floor(Date.now() / 1000) + 86400; // 24h dark order default
    const actionPlan: ActionPlan = {
      executable: true,
      requiresOnChainTx: true,
      contractMethod: "createDarkOrder",
      steps: [
        `Pre-Trade Firewall cleared settlement recipient ${intent.recipient} (${firewall.verdict}, risk ${firewall.riskScore}/100)`,
        `Encrypt order size (${intent.amountUi} ${intent.tokenSymbol}) and hidden trigger price (${intent.asset} ${comparatorStr} $${intent.triggerPriceUsd}) into FHE euint64 handles`,
        "Submit createDarkOrder() on CipherVaultGovernor so MEV bots & BscScan observers cannot see your trigger price",
        "Signed EIP-712 RiskAttestation attached for confidential execution when oracle price matches",
      ],
      params: {
        token: tokenAddress,
        recipient: intent.recipient,
        amountUi: intent.amountUi,
        amountRaw: intent.amountRaw,
        asset: intent.asset,
        triggerPriceUsd: intent.triggerPriceUsd,
        triggerPriceScaled: intent.triggerPriceScaled,
        buyWhenPriceAtOrBelow: intent.buyWhenPriceAtOrBelow,
        expiry,
      },
    };

    const baseReply = `Prepared MEV-shielded Dark Limit Order: ${intent.amountUi} ${intent.tokenSymbol} when ${intent.asset} ${comparatorStr} $${intent.triggerPriceUsd} (recipient ${intent.recipient}, Risk Score ${firewall.riskScore}/100). Both order size and trigger price will be encrypted on-chain as Zama FHE euint64 ciphertexts.`;
    const assistantReply = await maybeEnhanceReplyWithGemini(
      baseReply,
      `darkOrder amount=${intent.amountUi} trigger=${intent.asset}${comparatorStr}$${intent.triggerPriceUsd}`
    );

    return {
      intent,
      promptGuard,
      firewall,
      actionPlan,
      readyAttestation: firewall.attestation,
      assistantReply,
    };
  }

  if (intent.type === "SECURITY_SCAN" && intent.recipient) {
    const firewall = await scanRecipient({
      vaultOwner,
      token: tokenAddress,
      recipient: intent.recipient,
      governorAddress,
      chainId,
      skipRpc: req.skipRpc,
    });

    const actionPlan: ActionPlan = {
      executable: false,
      requiresOnChainTx: false,
      contractMethod: "none",
      steps: [
        `Scanned ${intent.recipient} across Layer A Threat Registry & Layer B BSC Testnet Bytecode Analyzer`,
        `Verdict: ${firewall.verdict} (Risk Score ${firewall.riskScore}/100)`,
        firewall.attestation
          ? "EIP-712 RiskAttestation generated and ready for confidential settlement"
          : "EIP-712 RiskAttestation withheld due to BLOCKED verdict",
      ],
    };

    const baseReply = `Pre-Trade Security Audit for ${intent.recipient}: Verdict **${firewall.verdict}** (Risk Score ${firewall.riskScore}/100) — ${firewall.summary}.`;
    const assistantReply =
      firewall.verdict === "BLOCKED"
        ? baseReply
        : await maybeEnhanceReplyWithGemini(
            baseReply,
            `scan verdict=${firewall.verdict} riskScore=${firewall.riskScore}`
          );

    return {
      intent,
      promptGuard,
      firewall,
      actionPlan,
      readyAttestation: firewall.attestation,
      assistantReply,
    };
  }

  if (intent.type === "EMERGENCY_FREEZE") {
    const freeze = intent.freezeAction ?? true;
    const actionPlan: ActionPlan = {
      executable: true,
      requiresOnChainTx: true,
      contractMethod: "setEmergencyFreeze",
      steps: [
        `Call setEmergencyFreeze(${freeze}) from vaultOwner ${vaultOwner}`,
        freeze
          ? "Immediately locks all autonomous agent spend & dark order executions on-chain"
          : "Re-enables autonomous agent spend within encrypted FHE caps",
      ],
      params: { frozen: freeze, governorAddress },
    };

    return {
      intent,
      promptGuard,
      firewall: null,
      actionPlan,
      readyAttestation: null,
      assistantReply: freeze
        ? "Emergency Kill-Switch prepared: sign `setEmergencyFreeze(true)` with your vault owner wallet to instantly freeze all agent spending on-chain."
        : "Prepared vault unfreeze transaction: sign `setEmergencyFreeze(false)` with your vault owner wallet to resume FHE-governed agent operations.",
    };
  }

  if (intent.type === "VAULT_STATUS") {
    const actionPlan: ActionPlan = {
      executable: false,
      requiresOnChainTx: false,
      contractMethod: "none",
      steps: [
        `Network: BNB Smart Chain Testnet (Chain ID ${chainId})`,
        `Confidential Token: cUSDCMock (${tokenAddress})`,
        `Governor Contract: ${governorAddress}`,
        `Authorized Firewall Signer: ${config.firewallSignerAddress}`,
      ],
    };

    return {
      intent,
      promptGuard,
      firewall: null,
      actionPlan,
      readyAttestation: null,
      assistantReply: `CipherVault Agent is online on BSC Testnet (Chain ID ${chainId}). Firewall Signer ${config.firewallSignerAddress} is active, protecting cUSDCMock (${tokenAddress}) under Governor ${governorAddress}. Your encrypted per-tx and daily spend caps remain private on-chain.`,
    };
  }

  if (intent.validationError) {
    return {
      intent,
      promptGuard,
      firewall: null,
      actionPlan: {
        executable: false,
        requiresOnChainTx: false,
        contractMethod: "none",
        steps: [
          `Input validation rejected request: ${intent.validationError}`,
          "No EIP-712 RiskAttestation issued",
        ],
      },
      readyAttestation: null,
      assistantReply: `Unable to prepare transaction: ${intent.validationError}. Please provide a positive amount (up to 6 decimals) and a single unambiguous recipient address.`,
    };
  }

  return {
    intent,
    promptGuard,
    firewall: null,
    actionPlan: {
      executable: false,
      requiresOnChainTx: false,
      contractMethod: "none",
      steps: [
        'Try: "Pay 120 cUSDC to 0x742d35Cc6634C0532925a3b844Bc454e4438f44e for cloud hosting"',
        'Try: "Place dark buy order for 250 cUSDC when BNB <= $590"',
        'Try: "Scan 0xbad000000000000000000000000000000000beef"',
      ],
    },
    readyAttestation: null,
    assistantReply:
      'I can execute confidential FHE-governed payments, place MEV-shielded dark limit orders, or audit recipient contracts before spending. Try: "Pay 120 cUSDC to 0x742d35Cc6634C0532925a3b844Bc454e4438f44e for cloud hosting" or "Place dark buy order for 250 cUSDC when BNB <= $590".',
  };
}
