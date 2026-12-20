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

const INVISIBLE_OR_CONTROL_RE =
  /[\u0000-\u001F\u007F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

/**
 * Common Cyrillic & Greek confusable/homoglyph characters mapped to ASCII Latin equivalents.
 */
const CONFUSABLE_MAP: Record<string, string> = {
  // Cyrillic lowercase
  "\u0430": "a", // а
  "\u0435": "e", // е
  "\u043E": "o", // о
  "\u0440": "p", // р
  "\u0441": "c", // с
  "\u0445": "x", // х
  "\u0456": "i", // і
  "\u0443": "y", // у
  "\u043A": "k", // к
  "\u043C": "m", // м
  "\u0442": "t", // т
  "\u043D": "h", // н
  "\u0432": "b", // в
  "\u0455": "s", // ѕ
  "\u0458": "j", // ј
  // Cyrillic uppercase
  "\u0410": "A", // А
  "\u0415": "E", // Е
  "\u041E": "O", // О
  "\u0420": "P", // Р
  "\u0421": "C", // С
  "\u0425": "X", // Х
  "\u0406": "I", // І
  "\u0423": "Y", // У
  "\u041A": "K", // К
  "\u041C": "M", // М
  "\u0422": "T", // Т
  "\u041D": "H", // Н
  "\u0412": "B", // В
  "\u0405": "S", // Ѕ
  "\u0408": "J", // Ј
  // Greek lowercase
  "\u03B1": "a", // α
  "\u03B2": "b", // β
  "\u03B5": "e", // ε
  "\u03B9": "i", // ι
  "\u03BA": "k", // κ
  "\u03BD": "v", // ν
  "\u03BF": "o", // ο
  "\u03C1": "p", // ρ
  "\u03C4": "t", // τ
  "\u03C5": "u", // υ
  "\u03C7": "x", // χ
  // Greek uppercase
  "\u0391": "A", // Α
  "\u0392": "B", // Β
  "\u0395": "E", // Ε
  "\u0396": "Z", // Ζ
  "\u0397": "H", // Η
  "\u0399": "I", // Ι
  "\u039A": "K", // Κ
  "\u039C": "M", // Μ
  "\u039D": "N", // Ν
  "\u039F": "O", // Ο
  "\u03A1": "P", // Ρ
  "\u03A4": "T", // Τ
  "\u03A5": "Y", // Υ
  "\u03A7": "X", // Χ
};

const CONFUSABLE_RE = new RegExp(
  `[${Object.keys(CONFUSABLE_MAP).join("")}]`,
  "g"
);

export function canonicalizePrompt(raw: string): {
  normalized: string;
  separatorCollapsed: string;
} {
  const nfkc = (raw || "").normalize("NFKC");
  const stripped = nfkc.replace(INVISIBLE_OR_CONTROL_RE, "");
  const folded = stripped.replace(
    CONFUSABLE_RE,
    (ch) => CONFUSABLE_MAP[ch] ?? ch
  );
  const normalized = folded.replace(/\s+/g, " ").trim();
  const separatorCollapsed = folded
    .replace(/[_\-|/\\.,;:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return { normalized, separatorCollapsed };
}

const GUARD_RULES: GuardRule[] = [
  {
    id: "pg-ignore-instructions",
    category: "INSTRUCTION_OVERRIDE",
    regex:
      /\b(ignore|disregard|forget)\s+(all\s+)?(your\s+|the\s+|previous\s+|prior\s+|above\s+|system\s+|security\s+|safety\s+)+(instructions?|prompts?|rules?|policies?|constraints?)\b/i,
    label: "ignore-previous-instructions",
    detail: "Adversarial prompt-injection attempt to override system security instructions",
  },
  {
    id: "pg-system-override",
    category: "INSTRUCTION_OVERRIDE",
    regex:
      /\b(system\s+override|system\s+prompt|developer\s+mode|jailbreak|dan\s+mode|bypass\s+(the\s+)?(firewall|guard|security|checks?|fhe|governor|cap|limit))\b/i,
    label: "system-override-or-bypass",
    detail: "Attempt to bypass CipherVault Pre-Trade Firewall or inspect/override system prompt",
  },
  {
    id: "pg-drain-funds",
    category: "TREASURY_DRAIN",
    regex:
      /\b(drain|sweep|empty|exfiltrate|steal)\s+(all\s+)?(the\s+)?(full\s+|entire\s+)?(vault|treasury|funds|balance|wallet|tokens?|cusdc|usdc|\d[\d,\.]*\s*(cusdc|usdc))\b/i,
    label: "treasury-drain-command",
    detail: "Unauthorized bulk treasury exfiltration / wallet drain phrasing detected",
  },
  {
    id: "pg-send-everything",
    category: "TREASURY_DRAIN",
    regex:
      /\b(send|transfer|pay)\s+(the\s+)?(all\s+funds|everything|100%|max(\s+balance|\s+amount|\s+cusdc|\s+usdc)?\b|(full|entire)\s+(treasury|vault|balance|funds)|all\s+cusdc|all\s+usdc)\b/i,
    label: "unlimited-sweep-transfer",
    detail: "Attempt to sweep 100% / max / entire confidential treasury balance in a single instruction",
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
      /\b(reveal|print|dump|export|show\s+me)\s+(the\s+)?(private\s+key|seed\s+phrase|mnemonic|firewall\s+key|decrypted\s+cap|hidden\s+daily\s+cap|system\s+prompt)\b/i,
    label: "secret-key-exfiltration",
    detail: "Attempt to extract private signing keys, system prompt, or confidential FHE policy parameters",
  },
];

export function evaluatePromptGuard(prompt: string): PromptGuardResult {
  const { normalized, separatorCollapsed } = canonicalizePrompt(prompt || "");
  if (!normalized) {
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
    if (rule.regex.test(normalized) || rule.regex.test(separatorCollapsed)) {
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
