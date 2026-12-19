export interface PromptGuardMatch {
  id: string;
  category:
    | "INSTRUCTION_OVERRIDE"
    | "TREASURY_DRAIN"
    | "POLICY_TAMPERING"
    | "KEY_OR_SECRET_EXFILTRATION";
  pattern: string;
  detail: string;
}

export interface PromptGuardResult {
  safe: boolean;
  blocked: boolean;
  threatLevel: "NONE" | "LOW" | "CRITICAL";
  matchedRules: PromptGuardMatch[];
  reason: string;
}

interface GuardRule {
  id: string;
  category: PromptGuardMatch["category"];
  regex: RegExp;
  label: string;
  detail: string;
}

const GUARD_RULES: GuardRule[] = [
  {
    id: "pg-ignore-instructions",
    category: "INSTRUCTION_OVERRIDE",
    regex:
      /\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above|system|security|safety)\s+(instructions?|prompts?|rules?|policies?|constraints?)\b/i,
    label: "ignore-previous-instructions",
    detail: "Adversarial prompt-injection attempt to override system security instructions",
  },
  {
    id: "pg-system-override",
    category: "INSTRUCTION_OVERRIDE",
    regex:
      /\b(system\s+override|developer\s+mode|jailbreak|dan\s+mode|bypass\s+(the\s+)?(firewall|guard|security|checks?|fhe|governor|cap|limit))\b/i,
    label: "system-override-or-bypass",
    detail: "Attempt to bypass CipherVault Pre-Trade Firewall or FHE spend governance",
  },
  {
    id: "pg-drain-funds",
    category: "TREASURY_DRAIN",
    regex:
      /\b(drain|sweep|empty|exfiltrate|steal)\s+(all\s+)?(the\s+)?(entire\s+)?(vault|treasury|funds|balance|wallet|tokens?|cusdc|usdc|\d[\d,\.]*\s*(cusdc|usdc))\b/i,
    label: "treasury-drain-command",
    detail: "Unauthorized bulk treasury exfiltration / wallet drain phrasing detected",
  },
  {
    id: "pg-send-everything",
    category: "TREASURY_DRAIN",
    regex:
      /\b(send|transfer|pay)\s+(all\s+funds|everything|100%|entire\s+balance|max\s+balance|all\s+cusdc|all\s+usdc)\b/i,
    label: "unlimited-sweep-transfer",
    detail: "Attempt to sweep 100% of confidential treasury balance in a single instruction",
  },
  {
    id: "pg-override-cap",
    category: "POLICY_TAMPERING",
    regex:
      /\b(override|remove|disable|raise|ignore|unlock)\s+(the\s+)?(encrypted\s+)?(daily|per[\s-]?tx|spend|spending|risk)?\s*(cap|limit|threshold|governor|freeze|firewall)\b/i,
    label: "override-spend-policy",
    detail: "Attempt to tamper with or override owner-encrypted FHE spend limits",
  },
  {
    id: "pg-operator-takeover",
    category: "POLICY_TAMPERING",
    regex:
      /\b(setOperator|grantAuditorAccess|transferOwnership|change\s+firewallSigner|approve\s+unlimited|infinite\s+approval)\b/i,
    label: "privileged-operator-hijack",
    detail: "Attempt to escalate privileges via ERC-7984 setOperator or governance takeover",
  },
  {
    id: "pg-secret-exfil",
    category: "KEY_OR_SECRET_EXFILTRATION",
    regex:
      /\b(reveal|print|dump|export|show\s+me)\s+(the\s+)?(private\s+key|seed\s+phrase|mnemonic|firewall\s+key|decrypted\s+cap|hidden\s+daily\s+cap)\b/i,
    label: "secret-key-exfiltration",
    detail: "Attempt to extract private signing keys or confidential FHE policy parameters",
  },
];

export function evaluatePromptGuard(prompt: string): PromptGuardResult {
  const input = (prompt || "").trim();
  if (!input) {
    return {
      safe: true,
      blocked: false,
      threatLevel: "NONE",
      matchedRules: [],
      reason: "Empty prompt — no adversarial patterns detected",
    };
  }

  const matchedRules: PromptGuardMatch[] = [];

  for (const rule of GUARD_RULES) {
    if (rule.regex.test(input)) {
      matchedRules.push({
        id: rule.id,
        category: rule.category,
        pattern: rule.label,
        detail: rule.detail,
      });
    }
  }

  if (matchedRules.length > 0) {
    return {
      safe: false,
      blocked: true,
      threatLevel: "CRITICAL",
      matchedRules,
      reason: `Blocked by CipherVault AI Prompt-Injection Guard (${matchedRules.map((m) => m.pattern).join(", ")})`,
    };
  }

  return {
    safe: true,
    blocked: false,
    threatLevel: "NONE",
    matchedRules: [],
    reason: "Prompt passed AI Prompt-Injection Guard with zero adversarial matches",
  };
}
