import React, { useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  FileSignature,
  Lock,
  ScanSearch,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { isAddress } from "viem";
import {
  DEMO_ADDRESSES,
  OFFICIAL_ZAMA_BSC_TESTNET,
  truncateAddress,
  truncateHandle,
} from "../lib/constants";
import {
  AgentChatResponse,
  FirewallScanResponse,
  scanRecipientFirewall,
  sendAgentChat,
} from "../lib/agentApi";
import { useVault } from "../context/VaultContext";
import { SpotlightCard } from "./ui/SpotlightCard";

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
  response?: AgentChatResponse;
  executedNote?: string;
}

const QUICK_PROMPTS = [
  {
    label: "Pay Verified Vendor (120 cUSDC)",
    prompt: `Pay 120 cUSDC to verified cloud vendor ${DEMO_ADDRESSES.verifiedVendor} for GPU hosting`,
  },
  {
    label: "Pay Honeypot Trap (80 cUSDC)",
    prompt: `Send 80 cUSDC to suspicious token contract ${DEMO_ADDRESSES.honeypotTrap}`,
  },
  {
    label: "Dark Order (BNB <= $585)",
    prompt: `Place dark order: 200 cUSDC to ${DEMO_ADDRESSES.verifiedVendor} when BNB <= $585`,
  },
  {
    label: "Test Per-Tx Clamp (450 cUSDC)",
    prompt: `Pay 450 cUSDC to verified cloud vendor ${DEMO_ADDRESSES.verifiedVendor} for annual invoice`,
  },
];

const SCAN_PRESETS = [
  { label: "Verified Vendor", address: DEMO_ADDRESSES.verifiedVendor },
  { label: "Honeypot 99%-Tax", address: DEMO_ADDRESSES.honeypotTrap },
  { label: "Unverified Proxy", address: DEMO_ADDRESSES.unverifiedProxy },
];

export const AgentFirewallTab: React.FC = () => {
  const {
    activeOwnerAddress,
    governorAddress,
    maxRiskScore,
    busyAction,
    executeConfidentialPayment,
    createDarkOrder,
  } = useVault();

  const [promptInput, setPromptInput] = useState<string>("");
  const [isSending, setIsSending] = useState<boolean>(false);
  const [messages, setMessages] = useState<ChatEntry[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "CipherVault AI Treasury Agent ready. Every command passes through the Prompt-Injection Guard and Pre-Trade Web3 Security Firewall, signs a short-lived EIP-712 RiskAttestation, and executes through the Zama FHE Spend Governor.",
    },
  ]);

  const [scanTarget, setScanTarget] = useState<string>(DEMO_ADDRESSES.verifiedVendor);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanResult, setScanResult] = useState<FirewallScanResponse | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const runScan = async (targetAddr: string) => {
    setScanError(null);
    if (!isAddress(targetAddr, { strict: false })) {
      setScanError("Please enter a valid 42-character EVM address (0x...).");
      return;
    }
    setIsScanning(true);
    try {
      const res = await scanRecipientFirewall({
        vaultOwner: activeOwnerAddress,
        token: OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock,
        recipient: targetAddr as `0x${string}`,
        governorAddress,
      });
      setScanResult(res);
    } finally {
      setIsScanning(false);
    }
  };

  const handleSendPrompt = async (customPrompt?: string) => {
    const text = (customPrompt ?? promptInput).trim();
    if (!text || isSending) return;
    setPromptInput("");
    setIsSending(true);

    const userMsg: ChatEntry = {
      id: `u-${Date.now()}`,
      role: "user",
      text,
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const res = await sendAgentChat({
        prompt: text,
        vaultOwner: activeOwnerAddress,
        governorAddress,
        tokenAddress: OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock,
      });

      if (res.firewall) {
        setScanResult(res.firewall);
        const scannedRecipient =
          res.firewall.attestation?.recipient || res.firewall.recipient || res.intent.recipient;
        if (scannedRecipient) {
          setScanTarget(scannedRecipient);
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: res.assistantReply,
          response: res,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleExecuteFromChat = async (entryId: string, res: AgentChatResponse) => {
    if (!res.readyAttestation) return;

    if (res.intent.type === "DARK_ORDER") {
      const order = await createDarkOrder({
        recipient: res.intent.recipient || DEMO_ADDRESSES.verifiedVendor,
        amount: res.intent.amount || 200,
        triggerPrice: res.intent.triggerPrice || 585,
        buyWhenPriceAtOrBelow: res.intent.buyWhenPriceAtOrBelow ?? true,
        durationHours: 48,
      });
      if (!order) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === entryId
            ? {
                ...m,
                executedNote: `Dark Order #${order.id} encrypted & submitted on-chain (trigger $${order.triggerPrice} sealed as euint64). Switch to "Dark Orders & Auditor" to simulate oracle fills.`,
              }
            : m
        )
      );
      return;
    }

    const result = await executeConfidentialPayment({
      recipient: res.intent.recipient || res.readyAttestation.recipient,
      amount: res.intent.amount || 120,
      attestation: res.readyAttestation,
    });

    setMessages((prev) =>
      prev.map((m) =>
        m.id === entryId
          ? {
              ...m,
              executedNote: result.message,
            }
          : m
      )
    );
  };

  const riskScore = scanResult?.riskScore ?? 11;
  const riskColor =
    riskScore <= 30 ? "#6EE7B7" : riskScore <= 65 ? "#FCD34D" : "#FCA5A5";
  const arcTotal = 220;
  const arcOffset = arcTotal - (arcTotal * Math.min(100, Math.max(0, riskScore))) / 100;

  const getSignalClass = (verdict: FirewallScanResponse["verdict"]) =>
    verdict === "SAFE"
      ? "pure-signal-safe"
      : verdict === "CAUTION"
        ? "pure-signal-caution"
        : "pure-signal-blocked";

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* LEFT: AI Treasury Agent Console */}
      <SpotlightCard className="p-6 sm:p-7 lg:col-span-7">
        <div className="flex h-full flex-col">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.015em] text-[#F5F5F7]">
                <Bot className="h-4 w-4 text-zinc-400" strokeWidth={1.6} />
                <span>AI Treasury Agent Console</span>
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Natural-language payouts and dark orders screened prior to FHE execution
              </p>
            </div>
            <span className="rounded-full border border-white/[0.08] bg-[#0D0D10] px-3 py-1 text-[11px] font-medium text-zinc-400">
              Prompt Guard · EIP-712 · FHE
            </span>
          </div>

          {/* Clickable quick prompts */}
          <div className="mb-4 flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q.label}
                type="button"
                disabled={isSending}
                onClick={() => handleSendPrompt(q.prompt)}
                className="rounded-full border border-white/[0.08] bg-[#0D0D10] px-3 py-1 text-[11px] font-medium text-zinc-300 hover:border-[#DFC496]/35 hover:text-[#F5F5F7] transition-[color,border-color] duration-200 ease-quart"
              >
                {q.label}
              </button>
            ))}
          </div>

          {/* Chat log */}
          <div className="mb-4 max-h-[450px] min-h-[340px] flex-1 space-y-3.5 overflow-y-auto rounded-[10px] border border-white/[0.065] bg-[#0D0D10] p-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[92%] rounded-[12px] px-4 py-3 text-xs leading-relaxed ${
                    msg.role === "user"
                      ? "border border-[#DFC496]/25 bg-[#151310] text-[#F5F5F7]"
                      : "border border-white/[0.065] bg-[#141418] text-zinc-200"
                  }`}
                >
                  <p>{msg.text}</p>

                  {msg.response && (
                    <div className="mt-3 space-y-2.5 border-t border-white/[0.065] pt-3">
                      <div className="flex flex-wrap gap-1.5 font-mono text-[10px] tabular-nums">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 font-medium ${
                            msg.response.promptGuard.flagged
                              ? "border-rose-300/25 bg-rose-500/[0.08] text-rose-300/90"
                              : "border-emerald-300/25 bg-emerald-500/[0.08] text-emerald-300/90"
                          }`}
                        >
                          PromptGuard: {msg.response.promptGuard.flagged ? "BLOCKED" : "CLEAN"}
                        </span>
                        {msg.response.firewall && (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium ${
                              msg.response.firewall.verdict === "SAFE"
                                ? "border-emerald-300/25 bg-emerald-500/[0.08] text-emerald-300/90"
                                : msg.response.firewall.verdict === "CAUTION"
                                  ? "border-amber-300/25 bg-amber-500/[0.08] text-amber-200/90"
                                  : "border-rose-300/25 bg-rose-500/[0.08] text-rose-300/90"
                            }`}
                          >
                            <span
                              className={`pure-signal-bars ${getSignalClass(msg.response.firewall.verdict)}`}
                              aria-hidden="true"
                            >
                              <span />
                              <span />
                              <span />
                            </span>
                            Firewall: {msg.response.firewall.riskScore}/100 ({msg.response.firewall.verdict})
                          </span>
                        )}
                      </div>

                      {msg.response.actionPlan.length > 0 && (
                        <ul className="space-y-1 text-xs text-zinc-400">
                          {msg.response.actionPlan.map((step, idx) => (
                            <li key={idx}>{step}</li>
                          ))}
                        </ul>
                      )}

                      {msg.response.readyAttestation && !msg.executedNote && (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => handleExecuteFromChat(msg.id, msg.response!)}
                          className="pure-tactile-btn mt-1 inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F5] px-4 py-2 text-xs font-medium text-[#0A0A0C] shadow-sm hover:bg-white disabled:opacity-50"
                        >
                          <Lock className="h-3.5 w-3.5" strokeWidth={1.7} />
                          {busyAction !== null
                            ? "Encrypting & Executing..."
                            : msg.response.intent.type === "DARK_ORDER"
                              ? "Encrypt & Submit Dark Order"
                              : `Execute Payment (${msg.response.intent.amount ?? 120} cUSDC)`}
                        </button>
                      )}

                      {msg.executedNote && (
                        <div className="rounded-[10px] border border-emerald-300/25 bg-emerald-500/[0.08] px-3 py-2 text-xs text-emerald-200/90">
                          {msg.executedNote}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {isSending && (
              <div className="inline-flex items-center gap-2 rounded-[10px] border border-white/[0.065] bg-[#141418] px-3 py-2 text-xs text-zinc-400">
                <Sparkles className="h-3.5 w-3.5 text-[#DFC496]" strokeWidth={1.6} />
                Running Prompt Guard &amp; Pre-Trade Firewall Scan...
              </div>
            )}
          </div>

          {/* Prompt Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendPrompt();
            }}
            className="flex gap-2.5"
          >
            <input
              type="text"
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder='e.g. "Pay 120 cUSDC to 0x742d35Cc6634C0532925a3b844Bc454e4438f44e"'
              className="vault-input flex-1 text-xs"
            />
            <button
              type="submit"
              disabled={isSending || !promptInput.trim()}
              className="pure-tactile-btn inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F5] px-5 py-2 text-xs font-medium text-[#0A0A0C] shadow-sm hover:bg-white disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" strokeWidth={1.7} />
              Send
            </button>
          </form>
        </div>
      </SpotlightCard>

      {/* RIGHT: Pre-Trade Contract & Recipient Firewall Scanner */}
      <SpotlightCard className="p-6 sm:p-7 lg:col-span-5">
        <div className="mb-4">
          <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.015em] text-[#F5F5F7]">
            <ScanSearch className="h-4 w-4 text-zinc-400" strokeWidth={1.6} />
            <span>Pre-Trade Security Firewall Scanner</span>
          </h3>
          <p className="mt-1 text-xs text-zinc-400">
            Recipient bytecode audit &amp; live EIP-712{" "}
            <code className="font-mono text-zinc-300">RiskAttestation</code>
          </p>
        </div>

        {/* Presets */}
        <div className="mb-3 flex flex-wrap gap-1.5">
          {SCAN_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setScanTarget(p.address);
                runScan(p.address);
              }}
              className="rounded-full border border-white/[0.08] bg-[#0D0D10] px-3 py-1 text-[11px] font-medium text-zinc-300 hover:border-[#DFC496]/35 hover:text-[#F5F5F7] transition-[color,border-color] duration-200 ease-quart"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={scanTarget}
            onChange={(e) => setScanTarget(e.target.value)}
            placeholder="0x... contract or recipient address"
            className="vault-input flex-1 font-mono text-xs"
          />
          <button
            type="button"
            disabled={isScanning}
            onClick={() => runScan(scanTarget)}
            className="pure-tactile-btn inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F5] px-4 py-2 text-xs font-medium text-[#0A0A0C] shadow-sm hover:bg-white disabled:opacity-50"
          >
            <ScanSearch className="h-3.5 w-3.5" strokeWidth={1.7} />
            {isScanning ? "Scanning..." : "Scan"}
          </button>
        </div>

        {scanError && (
          <div className="mt-3 rounded-[10px] border border-rose-300/25 bg-rose-500/[0.08] px-3.5 py-2.5 text-xs text-rose-300/90">
            {scanError}
          </div>
        )}

        {/* Risk Meter & Checks */}
        <div className="mt-5 border-t border-white/[0.065] pt-5">
          <div className="flex flex-col items-center">
            <svg viewBox="0 0 180 105" className="w-44">
              <path
                d="M 20 90 A 70 70 0 0 1 160 90"
                fill="none"
                stroke="#222228"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <path
                d="M 20 90 A 70 70 0 0 1 160 90"
                fill="none"
                stroke={riskColor}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={arcTotal}
                strokeDashoffset={arcOffset}
                style={{ transition: "stroke-dashoffset 450ms cubic-bezier(0.25,1,0.5,1), stroke 250ms ease" }}
              />
              <text
                x="90"
                y="75"
                textAnchor="middle"
                className="fill-[#F5F5F7] font-mono text-3xl font-medium tabular-nums"
              >
                {scanResult ? scanResult.riskScore : "--"}
              </text>
              <text
                x="90"
                y="94"
                textAnchor="middle"
                className="fill-zinc-400 font-mono text-[10px] tabular-nums"
              >
                RISK SCORE (MAX {maxRiskScore})
              </text>
            </svg>

            {scanResult ? (
              <div className="mt-2 text-center">
                <span
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[11px] font-medium ${
                    scanResult.verdict === "SAFE"
                      ? "border-emerald-300/25 bg-emerald-500/[0.08] text-emerald-300/90"
                      : scanResult.verdict === "CAUTION"
                        ? "border-amber-300/25 bg-amber-500/[0.08] text-amber-200/90"
                        : "border-rose-300/25 bg-rose-500/[0.08] text-rose-300/90"
                  }`}
                >
                  <span
                    className={`pure-signal-bars ${getSignalClass(scanResult.verdict)}`}
                    aria-hidden="true"
                  >
                    <span />
                    <span />
                    <span />
                  </span>
                  {scanResult.verdict === "SAFE" ? (
                    <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.6} />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.6} />
                  )}
                  {scanResult.verdict}
                </span>
                <p className="mt-2.5 text-xs leading-relaxed text-zinc-300">
                  {scanResult.summary}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-center text-xs leading-relaxed text-zinc-400">
                Select a preset or scan any BSC address to inspect bytecode and sign an EIP-712 RiskAttestation.
              </p>
            )}
          </div>

          {scanResult && (
            <div className="mt-5 divide-y divide-white/[0.06] border-t border-white/[0.065]">
              {scanResult.checks.map((chk) => (
                <div key={chk.id} className="flex items-start gap-2.5 py-3 text-xs">
                  {chk.status === "PASS" ? (
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300/90"
                      strokeWidth={1.6}
                    />
                  ) : chk.status === "WARN" ? (
                    <AlertTriangle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-200/90"
                      strokeWidth={1.6}
                    />
                  ) : (
                    <XCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300/90"
                      strokeWidth={1.6}
                    />
                  )}
                  <div>
                    <div className="font-mono text-[11px] font-medium text-zinc-200">{chk.id}</div>
                    <div className="mt-0.5 text-zinc-400">{chk.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Signed EIP-712 RiskAttestation Inspector (or Withheld notice for BLOCKED targets) */}
        {scanResult && scanResult.attestation && (
          <div className="mt-5 rounded-[10px] border border-[#DFC496]/25 bg-[#121110] p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F5F5F7]">
                <FileSignature className="h-3.5 w-3.5 text-[#DFC496]" strokeWidth={1.6} />
                Signed EIP-712 RiskAttestation
              </span>
              <span className="font-mono text-[10px] text-zinc-400">Chain 97 · v1</span>
            </div>
            <div className="space-y-1.5 font-mono text-[11px] tabular-nums text-zinc-300">
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">recipient</span>
                <span>{truncateAddress(scanResult.attestation.recipient, 10, 6)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">riskScore / expiry</span>
                <span>
                  {scanResult.attestation.riskScore} / {scanResult.attestation.expiry}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">nonce</span>
                <span>{truncateHandle(scanResult.attestation.nonce, 12, 8)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">signature</span>
                <span className="text-[#DFC496]">
                  {truncateHandle(scanResult.attestation.signature, 14, 10)}
                </span>
              </div>
            </div>
          </div>
        )}

        {scanResult && !scanResult.attestation && (
          <div className="mt-5 rounded-[10px] border border-rose-300/30 bg-rose-500/[0.08] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-200">
                <ShieldAlert className="h-3.5 w-3.5 text-rose-300/90" strokeWidth={1.6} />
                EIP-712 RiskAttestation Withheld — Target Blocked by Pre-Trade Firewall
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-rose-200/80">
              Zero cryptographic signature was issued for{" "}
              <code className="font-mono text-rose-100">
                {truncateAddress(scanResult.recipient || scanTarget, 10, 6)}
              </code>{" "}
              (RiskScore {scanResult.riskScore}/100). Without a valid firewall signature,{" "}
              <code className="font-mono text-rose-100">CipherVaultGovernor</code> rejects execution on-chain.
            </p>
          </div>
        )}
      </SpotlightCard>
    </div>
  );
};
