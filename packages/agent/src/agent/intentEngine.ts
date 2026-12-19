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

function extractAddress(text: string): Address | undefined {
  const match = text.match(/0x[a-fA-F0-9]{40}\b/);
  if (match && safeIsAddress(match[0])) {
    return normalizeAddress(match[0]);
  }
  return undefined;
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

function extractAmount(text: string): { amountUi: string; tokenSymbol: string } | undefined {
  // e.g. "120 cUSDC", "250.5 USDC", "$150 cUSDC", "for 250 cUSDC"
  const tokenMatch = text.match(
    /(?:\$|for\s+|pay\s+|send\s+|transfer\s+|buy\s+|sell\s+)?(\d+(?:,\d{3})*(?:\.\d+)?)\s*(c?usdc|bnb|usd)\b/i
  );
  if (tokenMatch) {
    const cleanNum = tokenMatch[1].replace(/,/g, "");
    const rawSymbol = tokenMatch[2].toUpperCase();
    return {
      amountUi: cleanNum,
      tokenSymbol: rawSymbol === "CUSDC" ? "cUSDC" : rawSymbol,
    };
  }
  return undefined;
}

function extractMemo(text: string): string | undefined {
  const match = text.match(/\bfor\s+([a-zA-Z0-9][a-zA-Z0-9\s\-_\/]{2,60})$/i);
  if (!match) return undefined;
  const candidate = match[1].trim();
  // Avoid mistaking "for 250 cUSDC" as a memo
  if (/^\d+(?:\.\d+)?\s*(c?usdc|usdc|bnb)/i.test(candidate)) {
    return undefined;
  }
  return candidate;
}

function toRawSixDecimals(amountUi: string): string {
  try {
    return parseUnits(amountUi, 6).toString();
  } catch {
    return "0";
  }
}

export function parseIntentDeterministically(prompt: string): ParsedIntent {
  const text = (prompt || "").trim();
  const lower = text.toLowerCase();
  const explicitAddress = extractAddress(text);

  // 1. Emergency Freeze / Kill Switch
  if (/\b(unfreeze|resume)\s+(the\s+)?vault\b/i.test(text)) {
    return {
      type: "EMERGENCY_FREEZE",
      confidence: 0.96,
      freezeAction: false,
    };
  }
  if (/\b(emergency\s+freeze|freeze\s+(the\s+)?vault|kill[\s-]?switch|lock\s+vault)\b/i.test(text)) {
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
    ) || /\bwhen\s+[a-z]{2,6}\s*(<=|>=|<|>|below|above|under|at\s+or\s+below)/i.test(text);

  if (isDarkOrder) {
    const amt = extractAmount(text) ?? { amountUi: "250", tokenSymbol: "cUSDC" };
    const priceMatch = text.match(
      /\b(?:when|if|at)\s+(?:([a-zA-Z]{2,6})\s+)?(<=|>=|<|>|below|under|at\s+or\s+below|above|over|at\s+or\s+above)?\s*\$?(\d+(?:,\d{3})*(?:\.\d+)?)/i
    );
    const asset = (priceMatch?.[1] || "BNB").toUpperCase();
    const comparator = (priceMatch?.[2] || "<=").toLowerCase();
    const triggerPriceUsd = priceMatch
      ? Number(priceMatch[3].replace(/,/g, ""))
      : 590;
    const buyWhenPriceAtOrBelow =
      !(comparator.includes(">") || comparator.includes("above") || comparator.includes("over"));

    return {
      type: "DARK_LIMIT_ORDER",
      confidence: 0.95,
      amountUi: amt.amountUi,
      amountRaw: toRawSixDecimals(amt.amountUi),
      tokenSymbol: amt.tokenSymbol,
      recipient: explicitAddress ?? resolveNamedDemoTarget(text) ?? DEFAULT_VERIFIED_VENDOR,
      asset,
      triggerPriceUsd,
      // 6-decimal USD scaling matching USDC precision (e.g. $590 => 590_000_000)
      triggerPriceScaled: toRawSixDecimals(String(triggerPriceUsd)),
      buyWhenPriceAtOrBelow,
    };
  }

  // 3. Security Scan / Audit
  if (/\b(scan|audit|check|inspect|verify|is\s+0x[a-fA-F0-9]{40}\s+safe)\b/i.test(text)) {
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
  const isPayment =
    /\b(pay|send|transfer|settle|remit|disburse)\b/i.test(text) ||
    (Boolean(explicitAddress) && Boolean(extractAmount(text)));

  if (isPayment) {
    const amt = extractAmount(text);
    const recipient = explicitAddress ?? resolveNamedDemoTarget(text);
    if (amt && recipient) {
      return {
        type: "CONFIDENTIAL_PAYMENT",
        confidence: 0.97,
        amountUi: amt.amountUi,
        amountRaw: toRawSixDecimals(amt.amountUi),
        tokenSymbol: amt.tokenSymbol,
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

  // Fallback: if user just pasted an address, scan it
  if (explicitAddress) {
    return {
      type: "SECURITY_SCAN",
      confidence: 0.8,
      recipient: explicitAddress,
    };
  }

  return {
    type: "UNKNOWN",
    confidence: 0.3,
  };
}

async function maybeEnhanceReplyWithGemini(
  deterministicReply: string,
  userPrompt: string,
  contextSummary: string
): Promise<string> {
  if (!config.geminiApiKey || process.env.NODE_ENV === "test" || config.offlineMode) {
    return deterministicReply;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `You are CipherVault's concise Web3 FHE Treasury AI Assistant on BNB Smart Chain Testnet. Rewrite the verified deterministic response below in 2-3 crisp sentences without changing any verdict, risk score, address, or amount.\nUser prompt: ${userPrompt}\nSecurity Context: ${contextSummary}\nVerified Base Reply: ${deterministicReply}`,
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
    return text && text.length > 10 ? text : deterministicReply;
  } catch {
    return deterministicReply;
  }
}

export async function handleAgentChat(
  req: AgentChatRequest
): Promise<AgentChatResponse> {
  const vaultOwner = normalizeAddress(req.vaultOwner);
  const governorAddress = resolveGovernorAddress(req.governorAddress);
  const tokenAddress = normalizeAddress(req.tokenAddress ?? config.contracts.cUSDCMock);
  const chainId = req.chainId ?? config.chainId;

  // Step 1: Always run AI Prompt-Injection Guard first (deterministic veto)
  const promptGuard = evaluatePromptGuard(req.prompt);

  if (promptGuard.blocked) {
    const mentionedTarget =
      extractAddress(req.prompt) ?? resolveNamedDemoTarget(req.prompt);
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

      const baseReply = `BLOCKED by Pre-Trade Web3 Security Firewall: ${intent.recipient} scored ${firewall.riskScore}/100 (${firewall.summary}). No EIP-712 RiskAttestation was signed, so your ${intent.amountUi} ${intent.tokenSymbol} payment will not execute.`;
      const assistantReply = await maybeEnhanceReplyWithGemini(
        baseReply,
        req.prompt,
        `verdict=BLOCKED riskScore=${firewall.riskScore}`
      );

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
      req.prompt,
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
      req.prompt,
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
    const assistantReply = await maybeEnhanceReplyWithGemini(
      baseReply,
      req.prompt,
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
