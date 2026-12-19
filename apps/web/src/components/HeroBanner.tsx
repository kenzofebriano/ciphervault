import React from "react";
import { AlertTriangle, ArrowRight, Lock, ShieldCheck, ShieldAlert } from "lucide-react";
import { useVault } from "../context/VaultContext";

interface HeroBannerProps {
  onOpenRedTeam: () => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({ onOpenRedTeam }) => {
  const { mode, frozen } = useVault();

  return (
    <section className="relative overflow-hidden rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#0C121D] via-[#090E16] to-[#081312] p-5 sm:p-6">
      <div className="cyber-grid-bg pointer-events-none absolute inset-0 opacity-45" />
      <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-3xl space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              <Lock className="h-3 w-3" />
              Confidential AI Agent Treasury Governor
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 font-mono text-[11px] text-cyan-300">
              {mode === "sandbox"
                ? "Interactive Judge Sandbox Active — 0 Gas Needed"
                : "Live BSC Testnet (Chain 97) Wallet Mode"}
            </span>
            {frozen && (
              <span className="inline-flex items-center gap-1 rounded-full border border-red-500/50 bg-red-500/15 px-2.5 py-0.5 text-[11px] font-bold text-red-300">
                <ShieldAlert className="h-3 w-3" />
                EMERGENCY FREEZE ON
              </span>
            )}
          </div>

          <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl lg:text-[26px]">
            Stop AI Agents from Holding a{" "}
            <span className="bg-gradient-to-r from-red-400 to-amber-300 bg-clip-text text-transparent">
              Blank-Check ERC-7984 Operator Key
            </span>
          </h1>

          <p className="text-sm leading-relaxed text-slate-300">
            Standard <code className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-xs text-amber-300">cUSDC.setOperator(agent)</code> grants{" "}
            <strong className="text-white">unlimited balance authority</strong> — one prompt injection or malicious contract drains 100% of your confidential treasury.{" "}
            <strong className="text-emerald-300">CipherVault</strong> inserts two cryptographic guardrails between your AI agent and your ERC-7984 vault:
          </p>

          <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-amber-200">
                  Layer 1 · EIP-712 Pre-Trade Security Firewall
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                  Blocks prompt injections, 99%-tax honeypots & unverified DELEGATECALL proxies before tx submission with signed{" "}
                  <code className="font-mono text-amber-300/90">RiskAttestation</code>.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-emerald-200">
                  Layer 2 · Zama FHE Branchless Spend Governor
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                  Enforces encrypted <code className="font-mono text-emerald-300/90">maxPerTx</code> &{" "}
                  <code className="font-mono text-emerald-300/90">dailyCap</code> via{" "}
                  <code className="font-mono text-cyan-300">FHE.le + FHE.select</code> — clamping drains to{" "}
                  <strong className="text-emerald-200">0 cUSDC</strong> with zero revert or side-channel leak.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-2 lg:w-56">
          <button
            type="button"
            onClick={onOpenRedTeam}
            className="group inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-gradient-to-r from-red-500/20 via-amber-500/15 to-red-500/20 px-4 py-3 text-xs font-bold text-red-200 shadow-glow-crimson hover:border-red-400/70 hover:from-red-500/30 hover:to-amber-500/25 transition"
          >
            <ShieldAlert className="h-4 w-4 text-red-400" />
            <span>Launch Red-Team Lab</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </button>
          <div className="rounded-xl border border-slate-800 bg-[#070A10]/80 px-3 py-2 text-center font-mono text-[10px] text-slate-400">
            0.00 cUSDC Lost · 0 Bits Leaked
          </div>
        </div>
      </div>
    </section>
  );
};
