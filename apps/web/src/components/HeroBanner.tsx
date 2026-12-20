import React from "react";
import { AlertTriangle, ExternalLink, ShieldAlert, ShieldCheck } from "lucide-react";
import { BSCSCAN_TESTNET_URL, truncateAddress } from "../lib/constants";
import { useVault } from "../context/VaultContext";

interface HeroBannerProps {
  onOpenRedTeam: () => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({ onOpenRedTeam }) => {
  const { mode, frozen, governorAddress } = useVault();
  const govShort = truncateAddress(governorAddress, 6, 4);

  const marqueeTop = [
    "ZAMA FHEVM v0.11",
    "ERC-7984 CONFIDENTIAL",
    "BSC TESTNET CHAIN 97",
    `LIVE GOVERNOR ${govShort}`,
    "BRANCHLESS FHE.SELECT",
    "EIP-712 FIREWALL",
    "0 BITS PLAINTEXT LEAKED",
  ];

  const marqueeBottom = [
    "ZERO-REVERT SPEND CLAMP",
    "MEV-PROOF DARK LIMIT ORDERS",
    "SELECTIVE FHE.ALLOW AUDIT",
    "PROMPT-INJECTION GUARD",
    "99%-TAX HONEYPOT SCANNER",
    "1-CLICK EMERGENCY FREEZE",
    "0.00 cUSDC LOST IN RED-TEAM",
  ];

  return (
    <div className="space-y-3.5">
      {/* Hero wrapped in Liquid Champagne & Pearl Rotating Border Beam */}
      <div className="luxury-border-beam">
        <section className="relative overflow-hidden rounded-[14px] bg-[#111114] p-7 sm:p-10">
          {/* Ambient Drifting Champagne & Pearl Aurora */}
          <div className="luxury-aurora pointer-events-none absolute inset-0" aria-hidden="true" />

          <div className="relative z-10 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-[60ch] space-y-4">
              <h1 className="font-serif text-3xl font-normal leading-[1.08] tracking-[-0.02em] text-[#F5F5F7] sm:text-[42px]">
                Confidential spend guardrails for{" "}
                <span className="italic text-[#DFC496]">autonomous</span> AI treasuries.
              </h1>

              <p className="text-[15px] leading-relaxed text-zinc-400">
                Standard{" "}
                <code className="rounded-[6px] border border-white/[0.08] bg-[#0D0D10] px-1.5 py-0.5 font-mono text-[13px] text-zinc-200">
                  cUSDC.setOperator(agent)
                </code>{" "}
                grants unlimited balance authority over an ERC-7984 vault. CipherVault routes every AI agent transfer through an on-chain FHE Spend Governor and pre-trade security firewall so limits stay private and drains clamp to zero.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-3 lg:flex-col lg:items-end">
              <button
                type="button"
                onClick={onOpenRedTeam}
                className="luxury-btn inline-flex items-center justify-center gap-2 rounded-full bg-[#F4F4F5] px-5 py-2.5 text-xs font-medium text-[#0A0A0C] shadow-sm hover:bg-white hover:shadow-[0_6px_22px_rgba(245,245,247,0.16)]"
              >
                <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>Open Red-Team Audit</span>
              </button>

              <div className="flex items-center gap-2">
                <a
                  href={`${BSCSCAN_TESTNET_URL}/address/${governorAddress}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-[#0D0D10]/90 px-3.5 py-1.5 font-mono text-[11px] text-zinc-300 hover:border-[#DFC496]/40 hover:text-[#DFC496] transition-[color,border-color] duration-200 ease-quart"
                >
                  <span>Governor {govShort}</span>
                  <ExternalLink className="h-3 w-3" strokeWidth={1.6} />
                </a>
                {frozen && (
                  <span className="rounded-full border border-rose-300/30 bg-rose-500/[0.08] px-2.5 py-1 text-[11px] font-medium text-rose-300/90">
                    Frozen
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Flattened 2-layer architecture ledger */}
          <div className="relative z-10 mt-8 grid grid-cols-1 divide-y divide-white/[0.065] border-t border-white/[0.065] pt-6 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="pb-4 sm:pb-0 sm:pr-8">
              <div className="flex items-center gap-2 text-sm font-medium text-[#F5F5F7]">
                <AlertTriangle className="h-4 w-4 text-amber-200/90" strokeWidth={1.6} />
                <span>Layer 1 · EIP-712 Pre-Trade Firewall</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                Audits prompt intent, 99%-tax honeypots, and unverified{" "}
                <code className="font-mono text-zinc-300">DELEGATECALL</code> proxies prior to execution, issuing a short-lived signed{" "}
                <code className="font-mono text-zinc-300">RiskAttestation</code> verified on-chain.
              </p>
            </div>

            <div className="pt-4 sm:pl-8 sm:pt-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-medium text-[#F5F5F7]">
                  <ShieldCheck className="h-4 w-4 text-[#DFC496]" strokeWidth={1.6} />
                  <span>Layer 2 · Zama FHE Branchless Governor</span>
                </div>
                <span className="hidden font-mono text-[10px] text-zinc-500 sm:inline">
                  {mode === "sandbox" ? "Sandbox · 0 gas" : "BSC Testnet 97"}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                Evaluates encrypted <code className="font-mono text-zinc-300">maxPerTx</code> and{" "}
                <code className="font-mono text-zinc-300">dailyCap</code> via{" "}
                <code className="font-mono text-zinc-300">FHE.le</code> and{" "}
                <code className="font-mono text-zinc-300">FHE.select</code>, clamping over-limit spends to{" "}
                <span className="font-mono tabular-nums text-zinc-200">0.00 cUSDC</span> with zero revert or leakage.
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Edge-Faded Silk Champagne Dual-Track Opposite-Direction Telemetry Marquee (pause on hover) */}
      <div
        className="luxury-marquee-wrap rounded-[12px] border border-white/[0.065] bg-[#0D0D10]/90 py-2.5 select-none"
        title="Live Protocol Telemetry — hover to pause"
      >
        <div className="luxury-marquee-track items-center gap-6 font-mono text-[10px] tracking-[0.06em] text-zinc-400">
          {[...marqueeTop, ...marqueeTop].map((item, idx) => (
            <span key={`mt-${idx}`} className="inline-flex items-center gap-6 whitespace-nowrap">
              <span className={idx % 3 === 0 ? "text-[#F5F5F7]" : "text-zinc-400"}>{item}</span>
              <span className="text-[#DFC496]/80" aria-hidden="true">
                ✦
              </span>
            </span>
          ))}
        </div>
        <div className="mt-1.5 border-t border-white/[0.045] pt-1.5">
          <div className="luxury-marquee-track-reverse items-center gap-6 font-mono text-[10px] tracking-[0.06em] text-zinc-500">
            {[...marqueeBottom, ...marqueeBottom].map((item, idx) => (
              <span key={`mb-${idx}`} className="inline-flex items-center gap-6 whitespace-nowrap">
                <span className={idx % 2 === 0 ? "text-[#DFC496]/90" : "text-zinc-400"}>{item}</span>
                <span className="text-white/20" aria-hidden="true">
                  ◆
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
