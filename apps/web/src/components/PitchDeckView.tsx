import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Flame,
  KeyRound,
  Lock,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  BSCSCAN_TESTNET_URL,
  DEFAULT_GOVERNOR_ADDRESS,
  OFFICIAL_ZAMA_BSC_TESTNET,
  STATUS_CODES,
  truncateAddress,
} from "../lib/constants";
import { SpotlightCard } from "./ui/SpotlightCard";

export type PitchJumpTarget = "split-view" | "agent" | "redteam";

interface PitchDeckViewProps {
  onClose: () => void;
  onJumpToLive: (target: PitchJumpTarget) => void;
}

const SLIDE_TITLES = [
  "Thesis",
  "Protocol Gap",
  "Architecture",
  "Branchless FHE",
  "Threat Matrix",
  "Dark Orders & Audit",
  "Live Demo",
  "Mainnet Roadmap",
];

const TOTAL_SLIDES = SLIDE_TITLES.length;

export const PitchDeckView: React.FC<PitchDeckViewProps> = ({
  onClose,
  onJumpToLive,
}) => {
  const [slide, setSlide] = useState<number>(0);

  const goNext = useCallback(() => {
    setSlide((s) => Math.min(TOTAL_SLIDES - 1, s + 1));
  }, []);

  const goPrev = useCallback(() => {
    setSlide((s) => Math.max(0, s - 1));
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        goNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [goNext, goPrev, onClose]);

  const govShort = truncateAddress(DEFAULT_GOVERNOR_ADDRESS, 8, 6);
  const cusdcShort = truncateAddress(OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock, 8, 6);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="CipherVault Interactive Pitch Deck"
      className="fixed inset-0 z-50 flex flex-col bg-[#0A0A0C]/98 text-[#F5F5F7] backdrop-blur-xl"
    >
      {/* Top Minimalist Presentation Bar */}
      <div className="border-b border-white/[0.065] bg-[#0A0A0C]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold tracking-[-0.015em] text-[#F5F5F7]">
              CipherVault
            </span>
            <span className="text-zinc-600">/</span>
            <span className="font-mono text-xs tabular-nums text-[#DFC496]">
              {slide + 1} / {TOTAL_SLIDES}
            </span>
            <span className="hidden text-xs text-zinc-400 sm:inline">
              · {SLIDE_TITLES[slide]}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden font-mono text-[11px] text-zinc-500 md:inline">
              ← / → · Space · Esc
            </span>
            <button
              type="button"
              onClick={onClose}
              className="luxury-btn inline-flex items-center gap-2 rounded-full bg-[#F4F4F5] px-4 py-1.5 text-xs font-medium text-[#0A0A0C] shadow-sm hover:bg-white"
            >
              <span>Live Interactive Vault</span>
              <X className="h-3.5 w-3.5" strokeWidth={1.7} />
            </button>
          </div>
        </div>
      </div>

      {/* Main Slide Stage */}
      <div className="flex flex-1 items-center justify-center overflow-y-auto px-4 py-6 sm:px-6 sm:py-8">
        <div className="w-full max-w-5xl">
          <div className="luxury-border-beam">
            <div className="relative overflow-hidden rounded-[14px] bg-[#111114] p-7 sm:p-10 lg:p-12">
              <div
                className="luxury-aurora pointer-events-none absolute inset-0 opacity-75"
                aria-hidden="true"
              />

              <div
                key={slide}
                className="animate-luxury-enter relative z-10 min-h-[430px] flex flex-col justify-between"
              >
                {/* SLIDE 1: TITLE & THESIS */}
                {slide === 0 && (
                  <div className="flex flex-1 flex-col justify-between gap-8">
                    <div className="max-w-3xl space-y-5 pt-2">
                      <div className="inline-flex items-center gap-2 rounded-full border border-[#DFC496]/30 bg-[#DFC496]/[0.08] px-3 py-1 font-mono text-[11px] text-[#DFC496]">
                        <span className="luxury-pulse-dot text-[#DFC496]" aria-hidden="true" />
                        Zama Confidential Onchain Finance · BNB Smart Chain Testnet (97)
                      </div>

                      <h1 className="font-serif text-4xl font-normal leading-[1.06] tracking-[-0.02em] text-[#F5F5F7] sm:text-5xl lg:text-[56px]">
                        Confidential spend guardrails for{" "}
                        <span className="italic text-[#DFC496]">autonomous</span> AI treasuries.
                      </h1>

                      <p className="max-w-[58ch] text-base leading-relaxed text-zinc-400">
                        Dual-Layer Zama FHEVM Spend Governor and EIP-712 Pre-Trade Security Firewall protecting ERC-7984 confidential tokens without exposing balances, spend caps, or dark limit prices on BscScan.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 divide-y divide-white/[0.065] border-t border-white/[0.065] pt-6 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                      <div className="pb-3 sm:pb-0 sm:pr-5">
                        <div className="text-xs text-zinc-500">Live Governor (Chain 97)</div>
                        <div className="mt-1 flex flex-col items-start gap-0.5">
                          <a
                            href={`${BSCSCAN_TESTNET_URL}/address/${DEFAULT_GOVERNOR_ADDRESS}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-xs text-[#DFC496] hover:underline"
                          >
                            {govShort}
                            <ExternalLink className="h-3 w-3" strokeWidth={1.6} />
                          </a>
                          <a
                            href={`https://repo.sourcify.dev/97/${DEFAULT_GOVERNOR_ADDRESS}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-300/85 hover:underline"
                          >
                            Verified · Sourcify
                            <ExternalLink className="h-2.5 w-2.5" strokeWidth={1.6} />
                          </a>
                        </div>
                      </div>
                      <div className="pb-3 pl-4 sm:pb-0 sm:px-5">
                        <div className="text-xs text-zinc-500">Official ERC-7984 Token</div>
                        <div className="mt-1 font-mono text-xs text-zinc-200">{cusdcShort}</div>
                      </div>
                      <div className="pt-3 sm:px-5 sm:pt-0">
                        <div className="text-xs text-zinc-500">FHEVM Contract Suite</div>
                        <div className="mt-1 font-mono text-sm font-medium tabular-nums text-emerald-300/90">
                          12 / 12 passing
                        </div>
                      </div>
                      <div className="pl-4 pt-3 sm:pl-5 sm:pt-0">
                        <div className="text-xs text-zinc-500">Firewall &amp; Agent Suite</div>
                        <div className="mt-1 font-mono text-sm font-medium tabular-nums text-emerald-300/90">
                          21 / 21 passing
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* SLIDE 2: THE PROTOCOL GAP */}
                {slide === 1 && (
                  <div className="flex flex-1 flex-col justify-between gap-6">
                    <div className="space-y-3">
                      <h2 className="font-serif text-3xl font-normal leading-[1.1] tracking-[-0.02em] text-[#F5F5F7] sm:text-[42px]">
                        The ERC-7984 <span className="italic text-[#DFC496]">setOperator</span> blank-check hazard.
                      </h2>
                      <p className="max-w-[62ch] text-sm leading-relaxed text-zinc-400">
                        Confidential tokens remove public ERC-20 allowances — leaving autonomous AI agents with an all-or-nothing operator key.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 divide-y divide-white/[0.065] border-y border-white/[0.065] py-5 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                      <div className="pb-5 sm:pb-0 sm:pr-7">
                        <div className="flex items-center justify-between text-sm font-medium text-[#F5F5F7]">
                          <span>Traditional ERC-20 Allowance</span>
                          <span className="rounded-full border border-amber-300/25 bg-amber-500/[0.08] px-2.5 py-0.5 font-mono text-[10px] text-amber-200/90">
                            Public Leak
                          </span>
                        </div>
                        <code className="mt-3 block rounded-[8px] border border-white/[0.065] bg-[#0D0D10] px-3 py-2 font-mono text-xs text-zinc-300">
                          usdc.approve(aiAgent, 250e6)
                        </code>
                        <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-zinc-400">
                          <li>• Bounded spend amount per approval</li>
                          <li>• Exposes 100% of treasury balance, vendor payouts, and runway on BscScan</li>
                        </ul>
                      </div>

                      <div className="pt-5 sm:pl-7 sm:pt-0">
                        <div className="flex items-center justify-between text-sm font-medium text-[#F5F5F7]">
                          <span>Raw ERC-7984 Operator Key</span>
                          <span className="rounded-full border border-rose-300/25 bg-rose-500/[0.08] px-2.5 py-0.5 font-mono text-[10px] text-rose-300/90">
                            100% Drain Risk
                          </span>
                        </div>
                        <code className="mt-3 block rounded-[8px] border border-rose-300/20 bg-[#161012] px-3 py-2 font-mono text-xs text-rose-200/90">
                          cUSDC.setOperator(aiAgent, until)
                        </code>
                        <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-zinc-400">
                          <li>• Encrypts balances on-chain via Zama FHE</li>
                          <li>• Grants <span className="text-[#F5F5F7]">unlimited 100% balance authority</span> — one prompt injection wipes the entire vault</li>
                        </ul>
                      </div>
                    </div>

                    <div className="rounded-[10px] border border-white/[0.07] bg-[#0D0D10] p-4 text-xs leading-relaxed text-zinc-300">
                      <span className="font-medium text-[#DFC496]">Why naive plaintext Solidity caps also fail:</span>{" "}
                      Storing <code className="font-mono text-zinc-200">maxPerTx</code>,{" "}
                      <code className="font-mono text-zinc-200">dailyCap</code>, or{" "}
                      <code className="font-mono text-zinc-200">triggerPrice</code> in plaintext leaks corporate runway and MEV stop-loss levels — and{" "}
                      <code className="font-mono text-zinc-200">revert("Over cap")</code> lets attackers binary-search your hidden budget in 10 transactions.
                    </div>
                  </div>
                )}

                {/* SLIDE 3: DUAL-LAYER CRYPTOGRAPHIC ARCHITECTURE */}
                {slide === 2 && (
                  <div className="flex flex-1 flex-col justify-between gap-6">
                    <div className="space-y-3">
                      <h2 className="font-serif text-3xl font-normal leading-[1.1] tracking-[-0.02em] text-[#F5F5F7] sm:text-[42px]">
                        Dual-layer defense before a single ciphertext moves.
                      </h2>
                      <p className="max-w-[64ch] text-sm leading-relaxed text-zinc-400">
                        Delegate <code className="font-mono text-zinc-200">setOperator()</code> strictly to{" "}
                        <code className="font-mono text-[#DFC496]">CipherVaultGovernor</code> — never to the AI agent.
                      </p>
                    </div>

                    {/* Architectural Pipeline Diagram */}
                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-11 lg:items-stretch">
                      <div className="rounded-[12px] border border-white/[0.08] bg-[#0D0D10] p-4 lg:col-span-2 flex flex-col justify-between">
                        <div className="font-mono text-[10px] text-zinc-500">INPUT</div>
                        <div className="my-2 text-sm font-medium text-[#F5F5F7]">
                          AI Treasury Prompt
                        </div>
                        <div className="text-[11px] leading-snug text-zinc-400">
                          Natural-language payout or dark limit order
                        </div>
                      </div>

                      <div className="hidden items-center justify-center text-zinc-500 lg:flex lg:col-span-1">
                        <ArrowRight className="h-4 w-4" strokeWidth={1.6} />
                      </div>

                      <div className="rounded-[12px] border border-amber-300/25 bg-[#141310] p-4 lg:col-span-3 flex flex-col justify-between">
                        <div className="flex items-center justify-between font-mono text-[10px] text-amber-200/90">
                          <span>LAYER 1 · PRE-TRADE</span>
                          <span>EIP-712</span>
                        </div>
                        <div className="my-2 text-sm font-medium text-[#F5F5F7]">
                          Web3 Security Firewall
                        </div>
                        <ul className="space-y-1 text-[11px] text-zinc-400">
                          <li>• Prompt-Injection Guard</li>
                          <li>• PUSH-Skipping EVM Bytecode Scanner</li>
                          <li>• On-chain <code className="font-mono text-zinc-300">ECDSA.recover</code> RiskAttestation</li>
                        </ul>
                      </div>

                      <div className="hidden items-center justify-center text-zinc-500 lg:flex lg:col-span-1">
                        <ArrowRight className="h-4 w-4" strokeWidth={1.6} />
                      </div>

                      <div className="rounded-[12px] border border-[#DFC496]/35 bg-[#141210] p-4 lg:col-span-4 flex flex-col justify-between">
                        <div className="flex items-center justify-between font-mono text-[10px] text-[#DFC496]">
                          <span>LAYER 2 · ON-CHAIN FHE</span>
                          <span>ZAMA v0.11</span>
                        </div>
                        <div className="my-2 text-sm font-medium text-[#F5F5F7]">
                          CipherVault FHE Spend Governor
                        </div>
                        <ul className="space-y-1 text-[11px] text-zinc-400">
                          <li>• <code className="font-mono text-zinc-200">FHE.le</code> + <code className="font-mono text-zinc-200">FHE.and</code> + <code className="font-mono text-zinc-200">FHE.select</code> branchless clamp</li>
                          <li>• <code className="font-mono text-zinc-200">FHE.allowTransient</code> scoped transfer proof</li>
                          <li>• Executes <code className="font-mono text-[#DFC496]">cUSDC.confidentialTransferFrom()</code></li>
                        </ul>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.065] pt-4 text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-2 text-zinc-200">
                        <ShieldCheck className="h-4 w-4 text-emerald-300/90" strokeWidth={1.6} />
                        Even with a compromised agent key, Layer 2 mathematically clamps over-limit drains to 0.00 cUSDC.
                      </span>
                      <span className="font-mono text-[11px] text-[#DFC496]">
                        Defense-in-Depth Verified
                      </span>
                    </div>
                  </div>
                )}

                {/* SLIDE 4: BRANCHLESS FHE & ENCRYPTED STATUS CODES */}
                {slide === 3 && (
                  <div className="flex flex-1 flex-col justify-between gap-6">
                    <div className="space-y-3">
                      <h2 className="font-serif text-3xl font-normal leading-[1.1] tracking-[-0.02em] text-[#F5F5F7] sm:text-[42px]">
                        Branchless FHE execution: <span className="italic text-[#DFC496]">zero</span> side-channel leaks.
                      </h2>
                      <p className="max-w-[64ch] text-sm leading-relaxed text-zinc-400">
                        Instead of reverting on cap breaches, the governor evaluates limits homomorphically and clamps over-limit transfers to encrypted zero.
                      </p>
                    </div>

                    <div className="rounded-[10px] border border-white/[0.08] bg-[#0D0D10] p-4 font-mono text-xs leading-relaxed text-zinc-200 overflow-x-auto">
                      <div>
                        <span className="text-zinc-500">// Never revert on encrypted budget checks — clamp branchlessly</span>
                      </div>
                      <div>
                        ebool withinPerTx = <span className="text-[#DFC496]">FHE.le</span>(amount, vault.maxPerTx);
                      </div>
                      <div>
                        ebool withinDaily = <span className="text-[#DFC496]">FHE.le</span>(FHE.add(spentToday, amount), vault.dailyCap);
                      </div>
                      <div>
                        euint64 clamped = <span className="text-[#DFC496]">FHE.select</span>(FHE.and(withinPerTx, withinDaily), amount, FHE.asEuint64(0));
                      </div>
                    </div>

                    {/* 7 Encrypted euint8 Status Codes */}
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                      {([0, 1, 2, 3, 4, 5, 6] as const).map((code) => {
                        const meta = STATUS_CODES[code];
                        return (
                          <div
                            key={code}
                            className="rounded-[10px] border border-white/[0.065] bg-[#0D0D10] px-3 py-2.5"
                          >
                            <div className="font-mono text-[11px] font-medium tabular-nums text-[#DFC496]">
                              {meta.code} · {meta.constant}
                            </div>
                            <div className="mt-0.5 text-[11px] text-zinc-400">{meta.label}</div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="border-t border-white/[0.065] pt-3 text-xs text-zinc-400">
                      To BscScan observers and MEV bots, a clamped <span className="font-mono text-zinc-200">0.00 cUSDC</span> transfer produces an identical constant-gas transaction to an approved payout.
                    </div>
                  </div>
                )}

                {/* SLIDE 5: ZAMA CONFIDENTIALITY & THREAT-MODEL MATRIX */}
                {slide === 4 && (
                  <div className="flex flex-1 flex-col justify-between gap-6">
                    <div className="space-y-3">
                      <h2 className="font-serif text-3xl font-normal leading-[1.1] tracking-[-0.02em] text-[#F5F5F7] sm:text-[42px]">
                        Zama confidentiality &amp; ACL threat-model matrix.
                      </h2>
                      <p className="max-w-[64ch] text-sm leading-relaxed text-zinc-400">
                        Every sensitive treasury parameter is isolated behind strict <code className="font-mono text-zinc-200">FHE.allow</code> permissions with cryptographic revocation.
                      </p>
                    </div>

                    <div className="overflow-x-auto rounded-[10px] border border-white/[0.07] bg-[#0D0D10]">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/[0.07] text-[11px] text-zinc-400">
                            <th className="px-4 py-3 font-medium">State Variable</th>
                            <th className="px-4 py-3 font-medium">On-Chain Type</th>
                            <th className="px-4 py-3 font-medium">ACL Decryption (`FHE.allow`)</th>
                            <th className="px-4 py-3 font-medium">Protection Guarantee</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06] text-zinc-300">
                          <tr>
                            <td className="px-4 py-3 font-medium text-[#F5F5F7]">Vault Balance</td>
                            <td className="px-4 py-3 font-mono text-[#DFC496]">euint64</td>
                            <td className="px-4 py-3">Vault Owner only</td>
                            <td className="px-4 py-3 text-zinc-400">Treasury runway hidden from BscScan &amp; auditors</td>
                          </tr>
                          <tr>
                            <td className="px-4 py-3 font-medium text-[#F5F5F7]">maxPerTx &amp; dailyCap</td>
                            <td className="px-4 py-3 font-mono text-[#DFC496]">euint64</td>
                            <td className="px-4 py-3">Vault Owner + Governor</td>
                            <td className="px-4 py-3 text-zinc-400">Attackers cannot probe or infer spending ceiling</td>
                          </tr>
                          <tr>
                            <td className="px-4 py-3 font-medium text-[#F5F5F7]">spentToday &amp; lastStatus</td>
                            <td className="px-4 py-3 font-mono text-[#DFC496]">euint64 / euint8</td>
                            <td className="px-4 py-3">Owner + Time-bounded Auditor</td>
                            <td className="px-4 py-3 text-zinc-400">Compliance auditability without exposing total assets</td>
                          </tr>
                          <tr>
                            <td className="px-4 py-3 font-medium text-[#F5F5F7]">Dark Order triggerPrice</td>
                            <td className="px-4 py-3 font-mono text-[#DFC496]">euint64</td>
                            <td className="px-4 py-3">Vault Owner + Governor</td>
                            <td className="px-4 py-3 text-zinc-400">Eliminates MEV stop-hunting &amp; sandwich attacks</td>
                          </tr>
                          <tr>
                            <td className="px-4 py-3 font-medium text-[#F5F5F7]">Auditor Revocation</td>
                            <td className="px-4 py-3 font-mono text-emerald-300/90">FHE.add(h, 0)</td>
                            <td className="px-4 py-3">Re-minted handle (Owner only)</td>
                            <td className="px-4 py-3 text-zinc-400">Handle-rotation revocation cuts off revoked auditors</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* SLIDE 6: ANTI-MEV DARK LIMIT ORDERS & SELECTIVE COMPLIANCE */}
                {slide === 5 && (
                  <div className="flex flex-1 flex-col justify-between gap-6">
                    <div className="space-y-3">
                      <h2 className="font-serif text-3xl font-normal leading-[1.1] tracking-[-0.02em] text-[#F5F5F7] sm:text-[42px]">
                        Anti-MEV dark limit orders &amp; selective <span className="italic text-[#DFC496]">FHE.allow</span> compliance.
                      </h2>
                      <p className="max-w-[64ch] text-sm leading-relaxed text-zinc-400">
                        Institutional treasury operations demand both execution privacy against MEV searchers and verifiable compliance for external auditors.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 divide-y divide-white/[0.065] border-y border-white/[0.065] py-5 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                      <div className="pb-5 sm:pb-0 sm:pr-8">
                        <div className="flex items-center gap-2 text-sm font-medium text-[#F5F5F7]">
                          <Lock className="h-4 w-4 text-[#DFC496]" strokeWidth={1.6} />
                          <span>Confidential Dark Limit Orders</span>
                        </div>
                        <p className="mt-2.5 text-xs leading-relaxed text-zinc-400">
                          Order size and <code className="font-mono text-zinc-200">triggerPrice</code> are stored encrypted as <code className="font-mono text-zinc-200">euint64</code>. Keepers supply the public oracle price; the governor fills confidentially only when the encrypted comparison passes.
                        </p>
                        <div className="mt-3 rounded-[8px] border border-white/[0.065] bg-[#0D0D10] px-3 py-2 font-mono text-[11px] text-[#DFC496]">
                          order.amount = FHE.sub(order.amount, transferred);
                        </div>
                        <p className="mt-2 text-[11px] text-zinc-500">
                          Homomorphic subtraction prevents double-fills while hiding whether status code <span className="font-mono">4 (FILLED)</span> or <span className="font-mono">5 (SKIPPED)</span> occurred.
                        </p>
                      </div>

                      <div className="pt-5 sm:pl-8 sm:pt-0">
                        <div className="flex items-center gap-2 text-sm font-medium text-[#F5F5F7]">
                          <ShieldCheck className="h-4 w-4 text-emerald-300/90" strokeWidth={1.6} />
                          <span>Selective Compliance Disclosure</span>
                        </div>
                        <p className="mt-2.5 text-xs leading-relaxed text-zinc-400">
                          Vault owners call <code className="font-mono text-zinc-200">grantAuditorAccess(auditor, until)</code> to grant time-bounded read rights strictly on operational spend logs.
                        </p>
                        <div className="mt-3 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between rounded-[8px] border border-emerald-300/20 bg-emerald-500/[0.06] px-3 py-1.5">
                            <span className="text-zinc-200">spentToday · lastStatus · lastAttempt</span>
                            <span className="font-mono text-[10px] text-emerald-300/90">FHE.allow</span>
                          </div>
                          <div className="flex items-center justify-between rounded-[8px] border border-rose-300/20 bg-rose-500/[0.06] px-3 py-1.5">
                            <span className="text-zinc-400">Total cUSDC Balance &amp; Policy Caps</span>
                            <span className="font-mono text-[10px] text-rose-300/90">ACL SEALED</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* SLIDE 7: INTERACTIVE LIVE DEMO LAUNCHPAD */}
                {slide === 6 && (
                  <div className="flex flex-1 flex-col justify-between gap-6">
                    <div className="space-y-3">
                      <h2 className="font-serif text-3xl font-normal leading-[1.1] tracking-[-0.02em] text-[#F5F5F7] sm:text-[42px]">
                        Experience the live vault right now.
                      </h2>
                      <p className="max-w-[62ch] text-sm leading-relaxed text-zinc-400">
                        Jump directly from this presentation into any live CipherVault module — instant Judge Sandbox (0 gas) or Live BSC Testnet Wallet (Chain 97).
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <SpotlightCard
                        onClick={() => onJumpToLive("split-view")}
                        className="cursor-pointer p-5 text-left"
                      >
                        <div className="flex h-full flex-col justify-between gap-4">
                          <div>
                            <KeyRound className="h-4 w-4 text-[#DFC496]" strokeWidth={1.6} />
                            <h3 className="mt-3 text-sm font-semibold text-[#F5F5F7]">
                              1. Split-Screen BscScan vs. EIP-712 Decrypt
                            </h3>
                            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                              Compare raw <code className="font-mono">bytes32</code> handles on-chain against owner-decrypted balances and status codes.
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#DFC496]">
                            Inspect Split View
                            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.6} />
                          </span>
                        </div>
                      </SpotlightCard>

                      <SpotlightCard
                        onClick={() => onJumpToLive("agent")}
                        className="cursor-pointer p-5 text-left"
                      >
                        <div className="flex h-full flex-col justify-between gap-4">
                          <div>
                            <ScanSearch className="h-4 w-4 text-[#DFC496]" strokeWidth={1.6} />
                            <h3 className="mt-3 text-sm font-semibold text-[#F5F5F7]">
                              2. AI Agent &amp; Bytecode Firewall Scanner
                            </h3>
                            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                              Audit verified vendors, 99%-tax honeypots, and unverified proxies with live EIP-712 RiskAttestations.
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#DFC496]">
                            Open Agent &amp; Firewall
                            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.6} />
                          </span>
                        </div>
                      </SpotlightCard>

                      <SpotlightCard
                        onClick={() => onJumpToLive("redteam")}
                        className="cursor-pointer p-5 text-left"
                      >
                        <div className="flex h-full flex-col justify-between gap-4">
                          <div>
                            <Flame className="h-4 w-4 text-rose-300/90" strokeWidth={1.6} />
                            <h3 className="mt-3 text-sm font-semibold text-[#F5F5F7]">
                              3. Launch 4-Vector Red-Team Attack Lab
                            </h3>
                            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                              Fire prompt-injection drains, honeypot traps, and salami attacks to watch 0.00 cUSDC lost.
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#DFC496]">
                            Launch Red-Team Lab
                            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.6} />
                          </span>
                        </div>
                      </SpotlightCard>
                    </div>
                  </div>
                )}

                {/* SLIDE 8: MAINNET READINESS & Q1 2027 BNB CHAIN ROADMAP */}
                {slide === 7 && (
                  <div className="flex flex-1 flex-col justify-between gap-6">
                    <div className="space-y-3">
                      <h2 className="font-serif text-3xl font-normal leading-[1.1] tracking-[-0.02em] text-[#F5F5F7] sm:text-[42px]">
                        Built today for <span className="italic text-[#DFC496]">Zama BNB Mainnet</span> (Q1 2027).
                      </h2>
                      <p className="max-w-[64ch] text-sm leading-relaxed text-zinc-400">
                        Verified end-to-end on BNB Smart Chain Testnet with full automated security coverage and a concrete institutional expansion path.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 divide-y divide-white/[0.065] border-y border-white/[0.065] py-5 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                      <div className="pb-4 sm:pb-0 sm:pr-6">
                        <div className="font-mono text-[11px] text-[#DFC496]">Q2–Q3 2026</div>
                        <div className="mt-1.5 text-sm font-medium text-[#F5F5F7]">
                          Multi-Asset ERC-7984 Vaults
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                          Unified confidential spend policies across cUSDC, cBNB, and cBTC with role-scoped sub-agents.
                        </p>
                      </div>

                      <div className="py-4 sm:px-6 sm:py-0">
                        <div className="font-mono text-[11px] text-[#DFC496]">Q4 2026</div>
                        <div className="mt-1.5 text-sm font-medium text-[#F5F5F7]">
                          MPC &amp; Passkey Threshold Policies
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                          Hardware-key and multi-sig treasury approvals for encrypted policy limit updates and auditor grants.
                        </p>
                      </div>

                      <div className="pt-4 sm:pl-6 sm:pt-0">
                        <div className="font-mono text-[11px] text-[#DFC496]">Q1 2027 · MAINNET</div>
                        <div className="mt-1.5 text-sm font-medium text-[#F5F5F7]">
                          PancakeSwap V4 Dark-Intent Hooks
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                          Native encrypted dark-order settlement hooks on Zama BNB Mainnet with zero MEV leakage.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-300">
                        <span className="inline-flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300/90" strokeWidth={1.6} />
                          <span className="font-mono tabular-nums">33/33</span> Automated Tests Passing
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-400">
                          <ShieldAlert className="h-3.5 w-3.5 text-[#DFC496]" strokeWidth={1.6} />
                          Governor {govShort}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={onClose}
                        className="luxury-btn inline-flex items-center gap-2 rounded-full bg-[#F4F4F5] px-5 py-2.5 text-xs font-medium text-[#0A0A0C] shadow-sm hover:bg-white"
                      >
                        <span>Enter Live Vault</span>
                        <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.7} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Slide Navigation Dock */}
      <div className="border-t border-white/[0.065] bg-[#0A0A0C]/90">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <button
            type="button"
            disabled={slide === 0}
            onClick={goPrev}
            className="luxury-btn inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#111114] px-4 py-2 text-xs font-medium text-zinc-200 hover:border-[#DFC496]/35 disabled:opacity-35"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.6} />
            <span>Previous</span>
          </button>

          {/* Clickable Slide Progress Pills */}
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Slide selector">
            {SLIDE_TITLES.map((title, idx) => {
              const active = idx === slide;
              return (
                <button
                  key={title}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={`${idx + 1}. ${title}`}
                  onClick={() => setSlide(idx)}
                  className={`h-2 rounded-full transition-[width,background-color] duration-200 ease-quart ${
                    active
                      ? "w-7 bg-[#DFC496]"
                      : "w-2 bg-white/20 hover:bg-white/40"
                  }`}
                />
              );
            })}
          </div>

          {slide < TOTAL_SLIDES - 1 ? (
            <button
              type="button"
              onClick={goNext}
              className="luxury-btn inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F5] px-4 py-2 text-xs font-medium text-[#0A0A0C] shadow-sm hover:bg-white"
            >
              <span>Next</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.7} />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="luxury-btn inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F5] px-4 py-2 text-xs font-medium text-[#0A0A0C] shadow-sm hover:bg-white"
            >
              <span>Live Vault</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.7} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
