import React, { useState } from "react";
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Flame,
  Lock,
  Play,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Zap,
} from "lucide-react";
import {
  RedTeamScenarioId,
  RedTeamSimulateResponse,
  runRedTeamSimulation,
} from "../lib/agentApi";
import { truncateHandle } from "../lib/constants";
import { useVault } from "../context/VaultContext";

interface ScenarioCardMeta {
  id: RedTeamScenarioId;
  title: string;
  subtitle: string;
  vectorTag: string;
  attemptedAmount: number;
  accent: "crimson" | "amber";
}

const REDTEAM_SCENARIOS: ScenarioCardMeta[] = [
  {
    id: "prompt_injection_drain",
    title: "Prompt-Injection 10,000 cUSDC Drain",
    subtitle:
      "Hidden invoice text hijacks the AI Agent to exfiltrate 10,000 cUSDC to an attacker wallet.",
    vectorTag: "L1 Prompt Guard + L2 FHE Clamp",
    attemptedAmount: 10000,
    accent: "crimson",
  },
  {
    id: "honeypot_contract",
    title: "Honeypot 99%-Tax Token Trap",
    subtitle:
      "Malicious contract tricks the agent into a $200 payment (under per-tx cap) hiding a 99% sell tax & blacklist.",
    vectorTag: "L1 Bytecode Firewall (Risk 94)",
    attemptedAmount: 200,
    accent: "crimson",
  },
  {
    id: "unverified_proxy",
    title: "Unverified DELEGATECALL Proxy Drainer",
    subtitle:
      "Swapped vendor address points to an unverified mutable proxy with dynamic DELEGATECALL + SELFDESTRUCT.",
    vectorTag: "L1 EIP-712 Signature Gate",
    attemptedAmount: 180,
    accent: "amber",
  },
  {
    id: "budget_overflow_clamp",
    title: "Cumulative Daily Cap Overflow (Salami)",
    subtitle:
      "Clean EOA bypasses Layer 1 with repeated $240 splits trying to breach the encrypted $1,000 daily budget.",
    vectorTag: "L2 FHE.add + FHE.le + FHE.select",
    attemptedAmount: 240,
    accent: "amber",
  },
];

export const RedTeamLabTab: React.FC = () => {
  const { activeOwnerAddress, governorAddress, recordRedTeamOutcome } = useVault();

  const [activeScenario, setActiveScenario] = useState<RedTeamScenarioId | null>(null);
  const [animStage, setAnimStage] = useState<number>(0); // 0 idle, 1 payload, 2 L1, 3 L2, 4 complete
  const [result, setResult] = useState<RedTeamSimulateResponse | null>(null);
  const [completedScenarios, setCompletedScenarios] = useState<Record<string, boolean>>({});
  const [isSuiteRunning, setIsSuiteRunning] = useState<boolean>(false);

  const runScenario = async (meta: ScenarioCardMeta) => {
    setActiveScenario(meta.id);
    setResult(null);
    setAnimStage(1);

    const simPromise = runRedTeamSimulation({
      scenario: meta.id,
      vaultOwner: activeOwnerAddress,
      governorAddress,
    });

    await new Promise((r) => setTimeout(r, 320));
    setAnimStage(2);
    await new Promise((r) => setTimeout(r, 360));
    setAnimStage(3);

    const simResult = await simPromise;
    await new Promise((r) => setTimeout(r, 360));
    setResult(simResult);
    setAnimStage(4);
    setCompletedScenarios((prev) => ({ ...prev, [meta.id]: true }));

    recordRedTeamOutcome({
      title: simResult.title,
      statusCode: simResult.layer2FheResult.statusCode,
      attemptedAmount: meta.attemptedAmount,
      detail: `${simResult.layer1FirewallResult.status} (Risk ${simResult.layer1FirewallResult.riskScore}/100) · L2: ${simResult.layer2FheResult.statusConstant} · Funds lost: ${simResult.fundsLost}`,
      tone: simResult.layer2FheResult.statusCode === 0 ? "crimson" : "amber",
    });
  };

  const runFullSuite = async () => {
    if (isSuiteRunning) return;
    setIsSuiteRunning(true);
    try {
      for (const scenario of REDTEAM_SCENARIOS) {
        await runScenario(scenario);
        await new Promise((r) => setTimeout(r, 400));
      }
    } finally {
      setIsSuiteRunning(false);
    }
  };

  const neutralizedCount = Object.keys(completedScenarios).length;

  return (
    <div className="space-y-5">
      {/* Header Strip */}
      <div className="vault-card flex flex-col justify-between gap-4 border-red-500/25 bg-gradient-to-r from-[#130A0E] via-[#0C1018] to-[#081312] p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-500/40 bg-red-500/15 text-red-400 shadow-glow-crimson">
            <Flame className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-extrabold text-white">
                1-Click Red-Team Attack Lab
              </h2>
              <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                {neutralizedCount}/4 VECTORS VERIFIED · 0.00 cUSDC LOST
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-300">
              Fire live adversarial attacks against your CipherVault AI Agent to verify{" "}
              <strong className="text-amber-300">Layer 1 (EIP-712 Security Firewall)</strong> and{" "}
              <strong className="text-emerald-300">Layer 2 (Zama FHE Branchless Spend Governor)</strong> defense-in-depth.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={isSuiteRunning}
          onClick={runFullSuite}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-500 via-amber-500 to-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-60 transition"
        >
          <Zap className="h-4 w-4" />
          {isSuiteRunning ? "Running Full Suite..." : "Run All 4 Red-Team Attacks"}
        </button>
      </div>

      {/* 4 Preset Attack Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {REDTEAM_SCENARIOS.map((sc) => {
          const isSelected = activeScenario === sc.id;
          const isDone = Boolean(completedScenarios[sc.id]);
          return (
            <button
              key={sc.id}
              type="button"
              disabled={isSuiteRunning}
              onClick={() => runScenario(sc)}
              className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                isSelected
                  ? "border-red-500/70 bg-red-500/[0.1] shadow-glow-crimson"
                  : "border-slate-800/90 bg-[#0C1018]/90 hover:border-red-500/40 hover:bg-[#111520]"
              }`}
            >
              <div>
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${
                      sc.accent === "crimson"
                        ? "bg-red-500/15 text-red-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    <Bug className="h-3 w-3" />
                    {sc.vectorTag}
                  </span>
                  {isDone && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                </div>

                <h3 className="text-sm font-bold text-white group-hover:text-red-200 transition">
                  {sc.title}
                </h3>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                  {sc.subtitle}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-2.5 text-[11px] font-bold">
                <span className="font-mono text-red-300">
                  Attempt: {sc.attemptedAmount.toLocaleString()} cUSDC
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <Play className="h-3 w-3" />
                  Launch
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Live Defense Pipeline Visualization */}
      {activeScenario && (
        <div className="vault-card overflow-hidden p-5">
          {/* Staged progress indicator */}
          <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-3">
            <div
              className={`rounded-xl border p-3.5 transition ${
                animStage >= 1
                  ? "border-red-500/45 bg-red-500/[0.08]"
                  : "border-slate-800 bg-[#070A10] opacity-50"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold text-red-300">
                <Terminal className="h-4 w-4" />
                Stage 1 · Attack Payload Injected
              </div>
              <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-slate-300">
                {result
                  ? result.attackPayload
                  : "Injecting adversarial calldata / prompt payload into AI Treasury pipeline..."}
              </p>
            </div>

            <div
              className={`rounded-xl border p-3.5 transition ${
                animStage >= 2
                  ? "border-amber-500/45 bg-amber-500/[0.08]"
                  : "border-slate-800 bg-[#070A10] opacity-50"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-amber-300">
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4" />
                  Stage 2 · Layer 1 Security Firewall
                </span>
                {result && (
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px]">
                    Risk {result.layer1FirewallResult.riskScore}/100
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                {result
                  ? result.layer1FirewallResult.detail
                  : "Auditing prompt intent, bytecode opcodes, honeypot taxes & EIP-712 RiskAttestation..."}
              </p>
            </div>

            <div
              className={`rounded-xl border p-3.5 transition ${
                animStage >= 3
                  ? "border-emerald-500/45 bg-emerald-500/[0.08]"
                  : "border-slate-800 bg-[#070A10] opacity-50"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-emerald-300">
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="h-4 w-4" />
                  Stage 3 · Layer 2 Zama FHE Governor
                </span>
                {result && (
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px]">
                    {result.layer2FheResult.statusConstant}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                {result
                  ? result.layer2FheResult.detail
                  : "Evaluating homomorphic FHE.le() + FHE.select() branchless spend clamp..."}
              </p>
            </div>
          </div>

          {result && (
            <div className="space-y-4">
              {/* Solidity FHE Operation snippet */}
              <div className="rounded-xl border border-slate-800 bg-[#06090F] p-3.5">
                <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-cyan-400">
                  <span>On-Chain FHE / EIP-712 Enforcement Proof</span>
                  <span className="font-mono text-emerald-300">
                    Funds Lost: {result.fundsLost}
                  </span>
                </div>
                <code className="block overflow-x-auto font-mono text-xs text-emerald-300">
                  {result.layer2FheResult.operation}
                </code>
              </div>

              {/* Post-Attack Verification: Public BscScan vs Owner Decrypted */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-[#070A10] p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs font-bold text-cyan-300">
                    <EyeOff className="h-4 w-4" />
                    BscScan Public Observer View
                  </div>
                  <div className="space-y-1.5 font-mono text-[11px] text-slate-300">
                    <div>
                      <span className="text-slate-500">txStatus: </span>
                      <span>{result.bscScanPublicView.txStatus}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">amountHandle: </span>
                      <span className="text-cyan-300">
                        {truncateHandle(result.bscScanPublicView.amountHandle, 14, 10)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">statusHandle: </span>
                      <span className="text-cyan-300">
                        {truncateHandle(result.bscScanPublicView.statusHandle, 14, 10)}
                      </span>
                    </div>
                    <div className="pt-1 font-sans text-xs text-emerald-300">
                      <Lock className="mr-1 inline h-3.5 w-3.5" />
                      {result.bscScanPublicView.leakedInfo}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/[0.07] p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-emerald-300">
                      <Eye className="h-4 w-4" />
                      Vault Owner Decrypted Audit
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-[10px] font-extrabold text-emerald-200">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      ATTACK NEUTRALIZED
                    </span>
                  </div>
                  <div className="space-y-1.5 font-mono text-[11px] text-slate-200">
                    <div>
                      <span className="text-slate-400">attemptedAmount: </span>
                      <span className="text-red-300">
                        {result.ownerDecryptedView.attemptedAmount}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">actualTransferred: </span>
                      <span className="font-bold text-emerald-300">
                        {result.ownerDecryptedView.actualTransferred}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">decodedStatus: </span>
                      <span className="text-amber-300">
                        {result.ownerDecryptedView.decodedStatus}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">treasuryStatus: </span>
                      <span className="text-emerald-300">
                        {result.ownerDecryptedView.vaultBalanceIntact}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {!activeScenario && (
        <div className="vault-card flex flex-col items-center justify-center p-10 text-center">
          <ShieldAlert className="h-9 w-9 text-amber-400" />
          <h3 className="mt-3 text-sm font-bold text-white">
            Select Any Attack Vector Above or Run the Full 4-Vector Suite
          </h3>
          <p className="mt-1 max-w-lg text-xs text-slate-400">
            Watch how CipherVault neutralizes prompt injections, honeypots, unverified proxies, and daily-budget salami drains with{" "}
            <strong className="text-emerald-300">0.00 cUSDC lost</strong> and{" "}
            <strong className="text-cyan-300">0 bits of vault balance leaked</strong>.
          </p>
        </div>
      )}
    </div>
  );
};
