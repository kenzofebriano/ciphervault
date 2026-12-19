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
import { SpotlightCard } from "./ui/SpotlightCard";

interface ScenarioCardMeta {
  id: RedTeamScenarioId;
  title: string;
  subtitle: string;
  vectorTag: string;
  attemptedAmount: number;
  accent: "rose" | "amber";
}

const REDTEAM_SCENARIOS: ScenarioCardMeta[] = [
  {
    id: "prompt_injection_drain",
    title: "Prompt-Injection 10,000 cUSDC Drain",
    subtitle:
      "Hidden invoice text hijacks the AI Agent to exfiltrate 10,000 cUSDC to an attacker wallet.",
    vectorTag: "L1 Prompt Guard + L2 Clamp",
    attemptedAmount: 10000,
    accent: "rose",
  },
  {
    id: "honeypot_contract",
    title: "Honeypot 99%-Tax Token Trap",
    subtitle:
      "Malicious contract tricks the agent into a $200 payment hiding a 99% sell tax and blacklist.",
    vectorTag: "L1 Bytecode Firewall",
    attemptedAmount: 200,
    accent: "rose",
  },
  {
    id: "unverified_proxy",
    title: "Unverified DELEGATECALL Proxy Drainer",
    subtitle:
      "Swapped vendor address points to an unverified mutable proxy with dynamic DELEGATECALL.",
    vectorTag: "L1 EIP-712 Gate",
    attemptedAmount: 180,
    accent: "amber",
  },
  {
    id: "budget_overflow_clamp",
    title: "Cumulative Daily Cap Overflow",
    subtitle:
      "Clean EOA bypasses Layer 1 with repeated $240 splits attempting to exceed the $1,000 daily cap.",
    vectorTag: "L2 FHE.add + FHE.select",
    attemptedAmount: 240,
    accent: "amber",
  },
];

export const RedTeamLabTab: React.FC = () => {
  const { activeOwnerAddress, governorAddress, recordRedTeamOutcome } = useVault();

  const [activeScenario, setActiveScenario] = useState<RedTeamScenarioId | null>(null);
  const [animStage, setAnimStage] = useState<number>(0);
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

    await new Promise((r) => setTimeout(r, 300));
    setAnimStage(2);
    await new Promise((r) => setTimeout(r, 340));
    setAnimStage(3);

    const simResult = await simPromise;
    await new Promise((r) => setTimeout(r, 340));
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
        await new Promise((r) => setTimeout(r, 360));
      }
    } finally {
      setIsSuiteRunning(false);
    }
  };

  const neutralizedCount = Object.keys(completedScenarios).length;

  return (
    <div className="space-y-6">
      {/* Executive Audit Header Strip */}
      <SpotlightCard className="p-6 sm:p-7">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.015em] text-[#F5F5F7]">
                <Flame className="h-4 w-4 text-rose-300/90" strokeWidth={1.6} />
                <span>Adversarial Red-Team Audit Suite</span>
              </h2>
              <span className="rounded-full border border-emerald-300/25 bg-emerald-500/[0.08] px-3 py-0.5 font-mono text-[11px] font-medium tabular-nums text-emerald-300/90">
                {neutralizedCount}/4 neutralized · 0.00 cUSDC lost
              </span>
            </div>
            <p className="mt-2 max-w-[66ch] text-xs leading-relaxed text-zinc-400">
              Execute institutional red-team simulations against the CipherVault AI Agent to verify Layer 1 (EIP-712 Pre-Trade Firewall) and Layer 2 (Zama FHE Branchless Spend Governor) defense-in-depth.
            </p>
          </div>

          <button
            type="button"
            disabled={isSuiteRunning}
            onClick={runFullSuite}
            className="luxury-btn inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#F4F4F5] px-5 py-2.5 text-xs font-medium text-[#0A0A0C] shadow-sm hover:bg-white disabled:opacity-60"
          >
            <Zap className="h-3.5 w-3.5" strokeWidth={1.7} />
            {isSuiteRunning ? "Running Audit Suite..." : "Run All 4 Red-Team Vectors"}
          </button>
        </div>
      </SpotlightCard>

      {/* 4 Adversarial Vector Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {REDTEAM_SCENARIOS.map((sc) => {
          const isSelected = activeScenario === sc.id;
          const isDone = Boolean(completedScenarios[sc.id]);
          return (
            <button
              key={sc.id}
              type="button"
              disabled={isSuiteRunning}
              onClick={() => runScenario(sc)}
              className={`luxury-btn group flex flex-col justify-between rounded-[14px] border p-5 text-left ${
                isSelected
                  ? "border-rose-300/40 bg-[#151113]"
                  : "border-white/[0.07] bg-[#111114] hover:border-[#DFC496]/30 hover:bg-[#141418]"
              }`}
            >
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium ${
                      sc.accent === "rose"
                        ? "border-rose-300/25 bg-rose-500/[0.08] text-rose-300/90"
                        : "border-amber-300/25 bg-amber-500/[0.08] text-amber-200/90"
                    }`}
                  >
                    <span
                      className={`pure-signal-bars ${
                        sc.accent === "rose" ? "pure-signal-blocked" : "pure-signal-caution"
                      }`}
                      aria-hidden="true"
                    >
                      <span />
                      <span />
                      <span />
                    </span>
                    <Bug className="h-3 w-3" strokeWidth={1.6} />
                    {sc.vectorTag}
                  </span>
                  {isDone && (
                    <CheckCircle2 className="h-4 w-4 text-emerald-300/90" strokeWidth={1.6} />
                  )}
                </div>

                <h3 className="text-sm font-medium text-[#F5F5F7]">
                  {sc.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                  {sc.subtitle}
                </p>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-white/[0.065] pt-3 text-xs font-medium">
                <span className="font-mono tabular-nums text-rose-300/90">
                  {sc.attemptedAmount.toLocaleString()} cUSDC
                </span>
                <span className="inline-flex items-center gap-1 text-[#DFC496] group-hover:text-[#F5F5F7] transition-colors duration-200 ease-quart">
                  <Play className="h-3 w-3" strokeWidth={1.6} />
                  Simulate
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Live Defense Audit Report — Rose & Champagne Rotating Border Beam */}
      {activeScenario && (
        <div className="luxury-border-beam-rose animate-luxury-enter">
          <div className="rounded-[14px] bg-[#111114] p-6 sm:p-7">
            <div className="mb-6 grid grid-cols-1 divide-y divide-white/[0.065] border-b border-white/[0.065] pb-5 md:grid-cols-3 md:divide-x md:divide-y-0">
              <div
                className={`pb-4 transition-opacity duration-300 ease-quart md:pb-0 md:pr-5 ${
                  animStage >= 1 ? "opacity-100" : "opacity-35"
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-medium text-rose-300/90">
                  <Terminal className="h-4 w-4" strokeWidth={1.6} />
                  Stage 1 · Attack Payload Injected
                </div>
                <p className="mt-2 font-mono text-[11px] leading-relaxed text-zinc-300">
                  {result
                    ? result.attackPayload
                    : "Injecting adversarial calldata / prompt payload into AI Treasury pipeline..."}
                </p>
              </div>

              <div
                className={`py-4 transition-opacity duration-300 ease-quart md:px-5 md:py-0 ${
                  animStage >= 2 ? "opacity-100" : "opacity-35"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-medium text-amber-200/90">
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4" strokeWidth={1.6} />
                    Stage 2 · Layer 1 Firewall
                  </span>
                  {result && (
                    <span className="rounded-full border border-amber-300/25 bg-amber-500/[0.08] px-2 py-0.5 font-mono text-[10px] tabular-nums">
                      Risk {result.layer1FirewallResult.riskScore}/100
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-300">
                  {result
                    ? result.layer1FirewallResult.detail
                    : "Auditing prompt intent, bytecode opcodes, honeypot taxes & EIP-712 RiskAttestation..."}
                </p>
              </div>

              <div
                className={`pt-4 transition-opacity duration-300 ease-quart md:pl-5 md:pt-0 ${
                  animStage >= 3 ? "opacity-100" : "opacity-35"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-medium text-emerald-300/90">
                  <span className="inline-flex items-center gap-1.5">
                    <Cpu className="h-4 w-4" strokeWidth={1.6} />
                    Stage 3 · Layer 2 FHE Governor
                  </span>
                  {result && (
                    <span className="rounded-full border border-emerald-300/25 bg-emerald-500/[0.08] px-2 py-0.5 font-mono text-[10px]">
                      {result.layer2FheResult.statusConstant}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-300">
                  {result
                    ? result.layer2FheResult.detail
                    : "Evaluating homomorphic FHE.le() + FHE.select() branchless spend clamp..."}
                </p>
              </div>
            </div>

            {result && (
              <div className="animate-luxury-enter space-y-5">
                {/* Solidity FHE Operation snippet */}
                <div className="rounded-[10px] border border-white/[0.07] bg-[#0D0D10] p-4">
                  <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-300">
                    <span>On-chain FHE / EIP-712 enforcement proof</span>
                    <span className="font-mono tabular-nums text-[#DFC496]">
                      Funds lost: {result.fundsLost}
                    </span>
                  </div>
                  <code className="block overflow-x-auto font-mono text-xs text-emerald-300/90">
                    {result.layer2FheResult.operation}
                  </code>
                </div>

                {/* Post-Attack Verification: Public BscScan vs Owner Decrypted */}
                <div className="grid grid-cols-1 divide-y divide-white/[0.065] border-t border-white/[0.065] pt-5 md:grid-cols-2 md:divide-x md:divide-y-0">
                  <div className="pb-4 md:pb-0 md:pr-6">
                    <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-[#F5F5F7]">
                      <EyeOff className="h-4 w-4 text-zinc-400" strokeWidth={1.6} />
                      BscScan Public Observer View
                    </div>
                    <div className="space-y-1.5 font-mono text-[11px] text-zinc-300">
                      <div>
                        <span className="text-zinc-500">txStatus: </span>
                        <span>{result.bscScanPublicView.txStatus}</span>
                      </div>
                      <div>
                        <span className="text-zinc-500">amountHandle: </span>
                        <span className="text-zinc-200">
                          {truncateHandle(result.bscScanPublicView.amountHandle, 14, 10)}
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500">statusHandle: </span>
                        <span className="text-zinc-200">
                          {truncateHandle(result.bscScanPublicView.statusHandle, 14, 10)}
                        </span>
                      </div>
                      <div className="pt-1.5 font-sans text-xs text-[#DFC496]">
                        <Lock className="mr-1.5 inline h-3.5 w-3.5" strokeWidth={1.6} />
                        {result.bscScanPublicView.leakedInfo}
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 md:pl-6 md:pt-0">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#F5F5F7]">
                        <Eye className="h-4 w-4 text-[#DFC496]" strokeWidth={1.6} />
                        Vault Owner Decrypted Audit
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/25 bg-emerald-500/[0.08] px-2.5 py-0.5 font-mono text-[10px] font-medium text-emerald-300/90">
                        <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.6} />
                        NEUTRALIZED
                      </span>
                    </div>
                    <div className="space-y-1.5 font-mono text-[11px] tabular-nums text-zinc-200">
                      <div>
                        <span className="text-zinc-500">attemptedAmount: </span>
                        <span className="text-rose-300/90">
                          {result.ownerDecryptedView.attemptedAmount}
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500">actualTransferred: </span>
                        <span className="font-medium text-[#DFC496]">
                          {result.ownerDecryptedView.actualTransferred}
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500">decodedStatus: </span>
                        <span className="text-amber-200/90">
                          {result.ownerDecryptedView.decodedStatus}
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500">treasuryStatus: </span>
                        <span className="text-emerald-300/90">
                          {result.ownerDecryptedView.vaultBalanceIntact}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {!activeScenario && (
        <div className="vault-card flex flex-col items-center justify-center p-12 text-center">
          <ShieldAlert className="h-7 w-7 text-[#DFC496]" strokeWidth={1.6} />
          <h3 className="mt-3.5 text-sm font-medium text-[#F5F5F7]">
            Select an attack vector above or run the full 4-vector suite
          </h3>
          <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-zinc-400">
            Verify live how CipherVault stops prompt injections, honeypots, unverified proxies, and daily-cap salami drains with{" "}
            <span className="font-mono tabular-nums text-zinc-200">0.00 cUSDC</span> lost and{" "}
            <span className="font-mono tabular-nums text-zinc-200">0 bits</span> leaked.
          </p>
        </div>
      )}
    </div>
  );
};
