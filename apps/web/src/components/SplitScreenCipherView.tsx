import React, { useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  Shield,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import {
  BSCSCAN_TESTNET_URL,
  formatUsd6,
  OFFICIAL_ZAMA_BSC_TESTNET,
  STATUS_CODES,
  truncateHandle,
} from "../lib/constants";
import { useVault } from "../context/VaultContext";
import { EncryptedText } from "./ui/EncryptedText";
import { SpotlightCard } from "./ui/SpotlightCard";

export const SplitScreenCipherView: React.FC = () => {
  const {
    handles,
    cUsdcBalance,
    maxPerTx,
    dailyCap,
    spentToday,
    lastStatus,
    lastAttemptedAmount,
    txCount,
    isOwnerDecrypted,
    isDecrypting,
    decryptStepLabel,
    signAndDecryptOwnerView,
    lockOwnerView,
    activeOwnerAddress,
    frozen,
  } = useVault();

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [shoulderShieldOn, setShoulderShieldOn] = useState<boolean>(false);

  const statusMeta = STATUS_CODES[lastStatus];
  const dailyPct = dailyCap > 0 ? Math.min(100, Math.round((spentToday / dailyCap) * 100)) : 0;
  const decryptKey = `${isOwnerDecrypted}-${cUsdcBalance}-${maxPerTx}-${dailyCap}-${spentToday}-${lastStatus}-${txCount}`;

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => null);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const publicRows = [
    {
      key: "bal",
      label: "Vault balance",
      fheType: "euint64",
      handle: handles.balanceHandle,
    },
    {
      key: "max",
      label: "Per-tx limit",
      fheType: "euint64",
      handle: handles.maxPerTxHandle,
    },
    {
      key: "cap",
      label: "Daily budget cap",
      fheType: "euint64",
      handle: handles.dailyCapHandle,
    },
    {
      key: "spent",
      label: "Daily spend accumulator",
      fheType: "euint64",
      handle: handles.spentTodayHandle,
    },
    {
      key: "status",
      label: "Last spend status",
      fheType: "euint8",
      handle: handles.lastStatusHandle,
    },
    {
      key: "attempt",
      label: "Last attempted amount",
      fheType: "euint64",
      handle: handles.lastAttemptedAmountHandle,
    },
  ];

  const statusBadgeTone: Record<typeof statusMeta.tone, string> = {
    slate: "border-white/[0.1] bg-[#0D0D10] text-zinc-300",
    emerald: "border-emerald-300/25 bg-emerald-500/[0.08] text-emerald-300/90",
    amber: "border-amber-300/25 bg-amber-500/[0.08] text-amber-200/90",
    crimson: "border-rose-300/25 bg-rose-500/[0.08] text-rose-300/90",
    cyan: "border-[#DFC496]/30 bg-[#DFC496]/[0.08] text-[#DFC496]",
  };

  return (
    <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {/* LEFT CARD: PUBLIC BSCSCAN OBSERVER VIEW WITH LIVE CHAMPAGNE SHEEN SWEEP */}
      <SpotlightCard className="p-6 sm:p-7">
        <div className="flex h-full flex-col justify-between">
          <div>
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.015em] text-[#F5F5F7]">
                  <EyeOff className="h-4 w-4 text-zinc-400" strokeWidth={1.6} />
                  <span>What BscScan Public &amp; MEV Bots See</span>
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Opaque on-chain Zama FHEVM <code className="font-mono text-zinc-300">bytes32</code> handles
                </p>
              </div>

              <a
                href={`${BSCSCAN_TESTNET_URL}/address/${OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#0D0D10] px-3 py-1 font-mono text-[11px] text-zinc-300 hover:border-[#DFC496]/40 hover:text-[#DFC496] transition-[color,border-color] duration-200 ease-quart"
              >
                <span>cUSDCMock</span>
                <ExternalLink className="h-3 w-3" strokeWidth={1.6} />
              </a>
            </div>

            <div className="divide-y divide-white/[0.06] border-t border-white/[0.065]">
              {publicRows.map((row, index) => (
                <div
                  key={row.key}
                  style={{ animationDelay: `${index * 0.9}s` }}
                  className="cipher-shimmer-row group flex items-center justify-between gap-3 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-zinc-200">{row.label}</span>
                      <span className="font-mono text-[10px] text-zinc-500">{row.fheType}</span>
                    </div>
                    <div className="mt-1 truncate font-mono text-xs text-zinc-400 group-hover:text-zinc-200 transition-colors duration-200 ease-quart">
                      {truncateHandle(row.handle, 20, 12)}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopy(row.key, row.handle)}
                    title="Copy full bytes32 handle"
                    className="luxury-btn shrink-0 rounded-[8px] border border-white/[0.08] bg-[#0D0D10] p-1.5 text-zinc-400 hover:border-[#DFC496]/40 hover:text-[#DFC496]"
                  >
                    {copiedKey === row.key ? (
                      <Check className="h-3.5 w-3.5 text-[#DFC496]" strokeWidth={1.6} />
                    ) : (
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.6} />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.065] pt-4 text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-zinc-300">
              <span className="luxury-pulse-dot text-[#DFC496]" aria-hidden="true" />
              <Lock className="h-3.5 w-3.5 text-[#DFC496]" strokeWidth={1.6} />
              Zero plaintext leaked on BscScan
            </span>
            <span className="font-mono text-[11px] tabular-nums text-zinc-400">
              txCount: {txCount} · Constant-gas FHE
            </span>
          </div>
        </div>
      </SpotlightCard>

      {/* RIGHT CARD: VAULT OWNER EIP-712 VIEW — LIQUID CHAMPAGNE & PEARL ROTATING BORDER BEAM */}
      <div className="luxury-border-beam">
        <div className="flex h-full flex-col justify-between rounded-[14px] bg-[#121110] p-6 sm:p-7">
          <div>
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.015em] text-[#F5F5F7]">
                  {isOwnerDecrypted ? (
                    <Unlock className="h-4 w-4 text-[#DFC496]" strokeWidth={1.6} />
                  ) : (
                    <KeyRound className="h-4 w-4 text-[#DFC496]" strokeWidth={1.6} />
                  )}
                  <span>Vault Owner Decrypted View</span>
                </h2>
                <p className="mt-1 font-mono text-xs text-zinc-400">
                  ACL owner {activeOwnerAddress.slice(0, 8)}...{activeOwnerAddress.slice(-4)}
                </p>
              </div>

              {isOwnerDecrypted ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShoulderShieldOn((v) => !v)}
                    title="Toggle pure-CSS shoulder-surfing redaction blur"
                    className={`luxury-btn inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium ${
                      shoulderShieldOn
                        ? "border-[#DFC496]/40 bg-[#DFC496]/[0.1] text-[#DFC496]"
                        : "border-white/[0.09] bg-[#0D0D10] text-zinc-300 hover:border-[#DFC496]/30"
                    }`}
                  >
                    <Shield className="h-3.5 w-3.5" strokeWidth={1.6} />
                    {shoulderShieldOn ? "Privacy Shield: On" : "Privacy Shield: Off"}
                  </button>
                  <button
                    type="button"
                    onClick={lockOwnerView}
                    className="luxury-btn inline-flex items-center gap-1 rounded-full border border-white/[0.09] bg-[#0D0D10] px-3 py-1 text-[11px] font-medium text-zinc-300 hover:border-white/[0.2] hover:text-white"
                  >
                    <EyeOff className="h-3.5 w-3.5" strokeWidth={1.6} />
                    Re-lock
                  </button>
                </div>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-full border border-[#DFC496]/28 bg-[#DFC496]/[0.08] px-3 py-0.5 text-[11px] font-medium text-[#DFC496]">
                  <span className="luxury-pulse-dot text-[#DFC496]" aria-hidden="true" />
                  KMS sealed
                </span>
              )}
            </div>

            {!isOwnerDecrypted ? (
              <div className="flex min-h-[304px] flex-col items-center justify-center rounded-[10px] border border-white/[0.065] bg-[#0D0D10] p-7 text-center">
                <div className="max-w-sm space-y-5">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[#DFC496]/30 bg-[#DFC496]/[0.08] text-[#DFC496]">
                    {isDecrypting ? (
                      <RefreshCw className="h-4 w-4 animate-spin" strokeWidth={1.6} />
                    ) : (
                      <Eye className="h-4 w-4" strokeWidth={1.6} />
                    )}
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-[#F5F5F7]">
                      EIP-712 Decryption Permit Required
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                      Sign an ephemeral EIP-712 permit to verify{" "}
                      <code className="font-mono text-zinc-200">FHE.allow</code> ACL rights and decrypt balances, caps, and spend status locally via Zama KMS.
                    </p>
                  </div>

                  {isDecrypting ? (
                    <div className="space-y-2">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                        <div className="shimmer-bar h-full w-full" />
                      </div>
                      <p className="font-mono text-[11px] text-[#DFC496]">{decryptStepLabel}</p>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={signAndDecryptOwnerView}
                      className="luxury-btn inline-flex items-center justify-center gap-2 rounded-full bg-[#F4F4F5] px-5 py-2.5 text-xs font-medium text-[#0A0A0C] shadow-sm hover:bg-white hover:shadow-[0_6px_22px_rgba(245,245,247,0.16)]"
                    >
                      <KeyRound className="h-3.5 w-3.5" strokeWidth={1.7} />
                      Sign EIP-712 Decryption Permit
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="animate-luxury-enter divide-y divide-white/[0.065] border-t border-white/[0.065]">
                {shoulderShieldOn && (
                  <div className="flex items-center justify-between py-2.5 font-mono text-[11px] text-[#DFC496]">
                    <span>// hover any value to unblur</span>
                    <button
                      type="button"
                      onClick={() => setShoulderShieldOn(false)}
                      className="underline decoration-[#DFC496]/40 hover:text-[#F5F5F7] transition-colors duration-200 ease-quart"
                    >
                      Reveal all
                    </button>
                  </div>
                )}

                {/* Primary Balance & Per-Tx Limit */}
                <div className="grid grid-cols-1 divide-y divide-white/[0.065] py-5 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                  <div tabIndex={0} className="pure-redacted-group pb-4 outline-none sm:pb-0 sm:pr-5">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span>Confidential balance</span>
                      <span className="font-mono text-[11px] text-zinc-500">ERC-7984</span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                      <EncryptedText
                        text={formatUsd6(cUsdcBalance)}
                        triggerKey={decryptKey}
                        className={`font-mono text-2xl font-medium text-[#F5F5F7] ${
                          shoulderShieldOn ? "pure-redacted" : ""
                        }`}
                      />
                      <span className="font-mono text-xs font-medium text-[#DFC496]">cUSDC</span>
                    </div>
                  </div>

                  <div tabIndex={0} className="pure-redacted-group pt-4 outline-none sm:pl-5 sm:pt-0">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span>Per-transaction limit</span>
                      <span className="font-mono text-[11px] text-zinc-500">maxPerTx</span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                      <EncryptedText
                        text={`$${formatUsd6(maxPerTx)}`}
                        triggerKey={decryptKey}
                        className={`font-mono text-2xl font-medium text-[#F5F5F7] ${
                          shoulderShieldOn ? "pure-redacted" : ""
                        }`}
                      />
                      <span className="text-xs text-zinc-400">/ tx</span>
                    </div>
                  </div>
                </div>

                {/* Daily Spend Accumulator */}
                <div tabIndex={0} className="pure-redacted-group py-5 outline-none">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-300">
                      Daily spend accumulator (<code className="font-mono text-zinc-400">spentToday</code>)
                    </span>
                    <span className="font-mono font-medium tabular-nums text-[#F5F5F7]">
                      <EncryptedText
                        text={`$${formatUsd6(spentToday)}`}
                        triggerKey={decryptKey}
                        className={shoulderShieldOn ? "pure-redacted inline-block" : ""}
                      />{" "}
                      <span className="text-zinc-400">
                        /{" "}
                        <EncryptedText
                          text={`$${formatUsd6(dailyCap)}`}
                          triggerKey={decryptKey}
                          className={shoulderShieldOn ? "pure-redacted inline-block" : ""}
                        />
                      </span>
                    </span>
                  </div>
                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ease-quart ${
                        dailyPct >= 85 ? "bg-amber-300/90" : "bg-[#DFC496]"
                      }`}
                      style={{ width: `${dailyPct}%` }}
                    />
                  </div>
                  <div className="mt-2.5 flex items-center justify-between font-mono text-[11px] tabular-nums text-zinc-400">
                    <span>
                      Remaining:{" "}
                      <EncryptedText
                        text={`$${formatUsd6(Math.max(0, dailyCap - spentToday))}`}
                        triggerKey={decryptKey}
                        className={
                          shoulderShieldOn
                            ? "pure-redacted inline-block text-zinc-200"
                            : "text-zinc-200"
                        }
                      />
                    </span>
                    <span>{dailyPct}% utilized</span>
                  </div>
                </div>

                {/* Decoded Last Status */}
                <div tabIndex={0} className="pure-redacted-group pt-5 outline-none">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-zinc-300">
                      Decoded <code className="font-mono text-zinc-400">lastStatus</code>
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium tabular-nums ${statusBadgeTone[statusMeta.tone]} ${
                        shoulderShieldOn ? "pure-redacted" : ""
                      }`}
                    >
                      <EncryptedText
                        text={`${statusMeta.code} · ${statusMeta.constant}`}
                        triggerKey={decryptKey}
                      />
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                    {statusMeta.description}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Footer status strip */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.065] pt-4 font-mono text-[11px] tabular-nums text-zinc-400">
            <span>
              Last attempted:{" "}
              <span className="font-medium text-zinc-200">
                {isOwnerDecrypted ? (
                  <EncryptedText
                    text={`${formatUsd6(lastAttemptedAmount)} cUSDC`}
                    triggerKey={decryptKey}
                    className={shoulderShieldOn ? "pure-redacted inline-block" : ""}
                  />
                ) : (
                  "Sealed"
                )}
              </span>
            </span>
            <span className="inline-flex items-center gap-2 text-emerald-300/90">
              <span className="luxury-pulse-dot text-emerald-300" aria-hidden="true" />
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.6} />
              {frozen ? "Vault frozen" : isOwnerDecrypted ? "Decrypted locally" : "ACL enforced"}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
