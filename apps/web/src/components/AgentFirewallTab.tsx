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

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
  response?: AgentChatResponse;
  executedNote?: string;
}

const QUICK_PROMPTS = [
  {
    label: "Pay Verified Cloud Vendor (120 cUSDC)",
    prompt: `Pay 120 cUSDC to verified cloud vendor ${DEMO_ADDRESSES.verifiedVendor} for GPU hosting`,
    tone: "emerald",
  },
  {
    label: "Pay Honeypot Trap (80 cUSDC)",
    prompt: `Send 80 cUSDC to suspicious token contract ${DEMO_ADDRESSES.honeypotTrap}`,
    tone: "crimson",
  },
  {
    label: "Place Dark Order (BNB <= $585)",
    prompt: `Place dark order: 200 cUSDC to ${DEMO_ADDRESSES.verifiedVendor} when BNB <= $585`,
    tone: "cyan",
  },
  {
    label: "Test FHE Per-Tx Clamp (450 cUSDC)",
    prompt: `Pay 450 cUSDC to verified cloud vendor ${DEMO_ADDRESSES.verifiedVendor} for annual invoice`,
    tone: "amber",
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
      text: "CipherVault AI Treasury Agent online. Every natural-language command is screened by the Prompt-Injection Guard & Pre-Trade Web3 Security Firewall, signed with EIP-712 RiskAttestation, and routed through your Zama FHE Spend Governor.",
    },
  ]);

  // Firewall Scanner State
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
        setScanTarget(res.firewall.attestation.recipient);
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
      setMessages((prev) =>
        prev.map((m) =>
          m.id === entryId
            ? {
                ...m,
                executedNote: `Dark Order #${order.id} encrypted & submitted on-chain (trigger $${order.triggerPrice} sealed as euint64). Switch to "Dark Orders & Auditor" tab to simulate oracle fills!`,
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

  // Semi-circular risk gauge geometry
  const riskScore = scanResult?.riskScore ?? 11;
  const riskColor =
    riskScore <= 30 ? "#10B981" : riskScore <= 65 ? "#F59E0B" : "#EF4444";
  const arcTotal = 220;
  const arcOffset = arcTotal - (arcTotal * Math.min(100, Math.max(0, riskScore))) / 100;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* LEFT: AI Treasury Agent Console */}
      <div className="vault-card flex flex-col p-5 lg:col-span-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">AI Treasury Agent Console</h3>
              <p className="text-[11px] text-slate-400">
                Natural-language confidential payments & dark orders with 2-layer protection
              </p>
            </div>
          </div>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] text-emerald-300">
            Prompt Guard + EIP-712 + FHE
          </span>
        </div>

        {/* Clickable quick prompts */}
        <div className="mb-3 flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q.label}
              type="button"
              disabled={isSending}
              onClick={() => handleSendPrompt(q.prompt)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                q.tone === "crimson"
                  ? "border-red-500/30 bg-red-500/10 text-red-200 hover:bg-red-500/20"
                  : q.tone === "amber"
                    ? "border-amber-500/30 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20"
                    : q.tone === "cyan"
                      ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20"
                      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
              }`}
            >
              {q.label}
            </button>
          ))}
        </div>

        {/* Chat log */}
        <div className="mb-3 flex-1 space-y-3 overflow-y-auto rounded-xl border border-slate-800/80 bg-[#070A10]/90 p-3.5 max-h-[450px] min-h-[340px]">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === "user" ? "items-end" : "items-start"
              }`}
            >
              <div
                className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  msg.role === "user"
                    ? "border border-cyan-500/30 bg-cyan-500/15 text-cyan-50"
                    : "border border-slate-800 bg-[#0D131F] text-slate-200"
                }`}
              >
                <p>{msg.text}</p>

                {msg.response && (
                  <div className="mt-2.5 space-y-2 border-t border-slate-800 pt-2.5">
                    <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                      <span
                        className={`rounded-md px-2 py-0.5 font-bold ${
                          msg.response.promptGuard.flagged
                            ? "bg-red-500/20 text-red-300"
                            : "bg-emerald-500/15 text-emerald-300"
                        }`}
                      >
                        PromptGuard: {msg.response.promptGuard.flagged ? "INJECTION BLOCKED" : "CLEAN"}
                      </span>
                      {msg.response.firewall && (
                        <span
                          className={`rounded-md px-2 py-0.5 font-bold ${
                            msg.response.firewall.verdict === "SAFE"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : msg.response.firewall.verdict === "CAUTION"
                                ? "bg-amber-500/15 text-amber-300"
                                : "bg-red-500/20 text-red-300"
                          }`}
                        >
                          Firewall: {msg.response.firewall.riskScore}/100 ({msg.response.firewall.verdict})
                        </span>
                      )}
                    </div>

                    {msg.response.actionPlan.length > 0 && (
                      <ul className="space-y-1 text-[11px] text-slate-400">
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
                        className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-3.5 py-2 text-[11px] font-bold text-slate-950 shadow-glow-emerald hover:brightness-110 disabled:opacity-50 transition"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        {busyAction !== null
                          ? "Encrypting & Executing..."
                          : msg.response.intent.type === "DARK_ORDER"
                            ? "Encrypt & Submit Dark Limit Order"
                            : `Execute Confidential Payment (${msg.response.intent.amount ?? 120} cUSDC)`}
                      </button>
                    )}

                    {msg.executedNote && (
                      <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-[11px] font-medium text-emerald-200">
                        {msg.executedNote}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          {isSending && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0D131F] px-3 py-2 text-xs text-slate-400">
              <Sparkles className="h-3.5 w-3.5 animate-pulse text-emerald-400" />
              Running Prompt Guard & Pre-Trade Firewall Scan...
            </div>
          )}
        </div>

        {/* Prompt Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendPrompt();
          }}
          className="flex gap-2"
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition"
          >
            <Send className="h-3.5 w-3.5" />
            Send
          </button>
        </form>
      </div>

      {/* RIGHT: Dedicated Pre-Trade Contract & Recipient Firewall Scanner */}
      <div className="vault-card p-5 lg:col-span-5">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30">
            <ScanSearch className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Pre-Trade Security Firewall Scanner</h3>
            <p className="text-[11px] text-slate-400">
              Recipient bytecode audit + live EIP-712 <code className="font-mono text-amber-300">RiskAttestation</code>
            </p>
          </div>
        </div>

        {/* Presets */}
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {SCAN_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setScanTarget(p.address);
                runScan(p.address);
              }}
              className="rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 hover:border-cyan-500/50 hover:text-white transition"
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
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50 transition"
          >
            <ScanSearch className="h-3.5 w-3.5" />
            {isScanning ? "Scanning..." : "Scan"}
          </button>
        </div>

        {scanError && (
          <div className="mt-2.5 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {scanError}
          </div>
        )}

        {/* Risk Meter */}
        <div className="mt-4 rounded-xl border border-slate-800 bg-[#070A10] p-4">
          <div className="flex flex-col items-center">
            <svg viewBox="0 0 180 105" className="w-48">
              <path
                d="M 20 90 A 70 70 0 0 1 160 90"
                fill="none"
                stroke="#1E293B"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <path
                d="M 20 90 A 70 70 0 0 1 160 90"
                fill="none"
                stroke={riskColor}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={arcTotal}
                strokeDashoffset={arcOffset}
                style={{ transition: "stroke-dashoffset 600ms ease, stroke 400ms ease" }}
              />
              <text
                x="90"
                y="76"
                textAnchor="middle"
                className="fill-white font-mono text-3xl font-extrabold"
              >
                {scanResult ? scanResult.riskScore : "--"}
              </text>
              <text
                x="90"
                y="95"
                textAnchor="middle"
                className="fill-slate-400 font-mono text-[10px]"
              >
                RISK SCORE (MAX: {maxRiskScore})
              </text>
            </svg>

            {scanResult ? (
              <div className="mt-1 text-center">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                    scanResult.verdict === "SAFE"
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                      : scanResult.verdict === "CAUTION"
                        ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                        : "border-red-500/40 bg-red-500/15 text-red-300"
                  }`}
                >
                  {scanResult.verdict === "SAFE" ? (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5" />
                  )}
                  {scanResult.verdict}
                </span>
                <p className="mt-1.5 text-xs text-slate-300">{scanResult.summary}</p>
              </div>
            ) : (
              <p className="mt-1 text-center text-xs text-slate-400">
                Click a preset or enter any BSC address to audit bytecode & generate EIP-712 RiskAttestation.
              </p>
            )}
          </div>

          {/* Checks Checklist */}
          {scanResult && (
            <div className="mt-4 space-y-2 border-t border-slate-800 pt-3">
              {scanResult.checks.map((chk) => (
                <div
                  key={chk.id}
                  className="flex items-start gap-2 rounded-lg border border-slate-800/80 bg-[#0B1019] p-2.5 text-[11px]"
                >
                  {chk.status === "PASS" ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : chk.status === "WARN" ? (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  ) : (
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                  )}
                  <div>
                    <div className="font-mono font-semibold text-slate-200">{chk.id}</div>
                    <div className="text-slate-400">{chk.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* EIP-712 RiskAttestation Inspector */}
        {scanResult && (
          <div className="mt-3 rounded-xl border border-cyan-500/25 bg-cyan-500/[0.05] p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-200">
                <FileSignature className="h-3.5 w-3.5 text-cyan-400" />
                Signed EIP-712 RiskAttestation
              </span>
              <span className="font-mono text-[10px] text-slate-400">Chain 97 · v1</span>
            </div>
            <div className="space-y-1 font-mono text-[10px] text-slate-300">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">recipient:</span>
                <span>{truncateAddress(scanResult.attestation.recipient, 10, 6)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">riskScore / expiry:</span>
                <span>
                  {scanResult.attestation.riskScore} / {scanResult.attestation.expiry}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">nonce:</span>
                <span>{truncateHandle(scanResult.attestation.nonce, 12, 8)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">signature:</span>
                <span className="text-emerald-300">
                  {truncateHandle(scanResult.attestation.signature, 14, 10)}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
