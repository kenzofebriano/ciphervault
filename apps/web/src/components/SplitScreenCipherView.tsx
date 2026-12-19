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

  const statusMeta = STATUS_CODES[lastStatus];
  const dailyPct = dailyCap > 0 ? Math.min(100, Math.round((spentToday / dailyCap) * 100)) : 0;

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => null);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const publicRows = [
    {
      key: "bal",
      label: "cUSDC Vault Balance",
      fheType: "euint64",
      handle: handles.balanceHandle,
    },
    {
      key: "max",
      label: "maxPerTx Policy",
      fheType: "euint64",
      handle: handles.maxPerTxHandle,
    },
    {
      key: "cap",
      label: "dailyCap Policy",
      fheType: "euint64",
      handle: handles.dailyCapHandle,
    },
    {
      key: "spent",
      label: "spentToday Accumulator",
      fheType: "euint64",
      handle: handles.spentTodayHandle,
    },
    {
      key: "status",
      label: "lastStatus Code",
      fheType: "euint8",
      handle: handles.lastStatusHandle,
    },
    {
      key: "attempt",
      label: "lastAttemptedAmount",
      fheType: "euint64",
      handle: handles.lastAttemptedAmountHandle,
    },
  ];

  const statusBadgeTone: Record<typeof statusMeta.tone, string> = {
    slate: "border-slate-600/60 bg-slate-800/80 text-slate-300",
    emerald: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
    amber: "border-amber-500/40 bg-amber-500/15 text-amber-300",
    crimson: "border-red-500/40 bg-red-500/15 text-red-300",
    cyan: "border-cyan-500/40 bg-cyan-500/15 text-cyan-300",
  };

  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* LEFT CARD: PUBLIC BSCSCAN OBSERVER / MEV BOT VIEW */}
      <div className="vault-card relative overflow-hidden p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-300">
              <EyeOff className="h-4 w-4 text-cyan-400" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                What BscScan Public & MEV Bots See
              </h2>
              <p className="text-[11px] text-slate-400">
                Raw on-chain Zama FHEVM <code className="font-mono text-cyan-300">bytes32</code> ciphertext handles
              </p>
            </div>
          </div>

          <a
            href={`${BSCSCAN_TESTNET_URL}/address/${OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 font-mono text-[10px] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300 transition"
          >
            <span>cUSDCMock</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <div className="space-y-2">
          {publicRows.map((row) => (
            <div
              key={row.key}
              className="group flex items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-[#070A10]/90 px-3 py-2 hover:border-slate-700 transition"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-slate-300">{row.label}</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] text-cyan-300">
                    {row.fheType}
                  </span>
                </div>
                <div className="mt-0.5 truncate font-mono text-[11px] text-slate-400 group-hover:text-slate-200 transition">
                  {truncateHandle(row.handle, 18, 12)}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleCopy(row.key, row.handle)}
                title="Copy full bytes32 handle"
                className="shrink-0 rounded-lg border border-slate-800 bg-slate-900/80 p-1.5 text-slate-400 hover:border-slate-600 hover:text-white transition"
              >
                {copiedKey === row.key ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/20 bg-cyan-500/[0.06] px-3 py-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-medium text-cyan-200">
            <Lock className="h-3.5 w-3.5 text-cyan-400" />
            Zero Plaintext Leaked on BscScan
          </span>
          <span className="font-mono text-[10px] text-slate-400">
            txCount: {txCount} · Constant-Gas Branchless FHE
          </span>
        </div>
      </div>

      {/* RIGHT CARD: VAULT OWNER EIP-712 DECRYPTED VIEW */}
      <div className="vault-card-emerald relative overflow-hidden p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
              {isOwnerDecrypted ? <Unlock className="h-4 w-4" /> : <KeyRound className="h-4 w-4" />}
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                Vault Owner EIP-712 Decrypted View
              </h2>
              <p className="font-mono text-[11px] text-slate-400">
                ACL Owner: {activeOwnerAddress.slice(0, 8)}...{activeOwnerAddress.slice(-4)}
              </p>
            </div>
          </div>

          {isOwnerDecrypted ? (
            <button
              type="button"
              onClick={lockOwnerView}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-emerald-500/40 hover:text-white transition"
            >
              <EyeOff className="h-3.5 w-3.5" />
              Re-Lock View
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] text-emerald-300">
              KMS Sealed
            </span>
          )}
        </div>

        {!isOwnerDecrypted ? (
          <div className="relative flex min-h-[296px] flex-col items-center justify-center overflow-hidden rounded-xl border border-emerald-500/20 bg-[#070B11]/95 p-6 text-center">
            {/* Blurred ghost preview behind CTA */}
            <div className="pointer-events-none absolute inset-0 select-none p-5 opacity-25 blur-md">
              <div className="grid grid-cols-2 gap-3">
                <div className="h-20 rounded-xl bg-emerald-500/20" />
                <div className="h-20 rounded-xl bg-cyan-500/20" />
                <div className="h-20 rounded-xl bg-slate-700/40" />
                <div className="h-20 rounded-xl bg-amber-500/20" />
              </div>
            </div>

            <div className="relative z-10 max-w-sm space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-500/15 shadow-glow-emerald">
                {isDecrypting ? (
                  <RefreshCw className="h-5 w-5 animate-spin text-emerald-300" />
                ) : (
                  <Eye className="h-5 w-5 text-emerald-300" />
                )}
              </div>

              <div>
                <h3 className="text-sm font-bold text-white">
                  Private KMS Re-Encryption Required
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Sign an ephemeral EIP-712 Decryption Permit to verify your{" "}
                  <code className="font-mono text-emerald-300">FHE.allow</code> ACL rights and decrypt balances, spend limits, and hidden status codes locally in your browser.
                </p>
              </div>

              {isDecrypting ? (
                <div className="space-y-2">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div className="shimmer-bar h-full w-full" />
                  </div>
                  <p className="font-mono text-[11px] text-emerald-300">{decryptStepLabel}</p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={signAndDecryptOwnerView}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-5 py-2.5 text-xs font-bold text-slate-950 shadow-glow-emerald hover:brightness-110 transition"
                >
                  <KeyRound className="h-4 w-4" />
                  Sign EIP-712 Decryption Permit
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Top metrics */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] p-3.5">
                <div className="flex items-center justify-between text-[11px] text-emerald-200/80">
                  <span>Confidential Vault Balance</span>
                  <span className="font-mono text-[10px] text-emerald-400">ERC-7984</span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="font-mono text-2xl font-extrabold text-white">
                    {formatUsd6(cUsdcBalance)}
                  </span>
                  <span className="font-mono text-xs font-semibold text-emerald-300">cUSDC</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-700/80 bg-[#080C14] p-3.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Encrypted Per-Tx Cap</span>
                  <span className="font-mono text-[10px] text-cyan-400">maxPerTx</span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="font-mono text-2xl font-extrabold text-white">
                    ${formatUsd6(maxPerTx)}
                  </span>
                  <span className="text-xs text-slate-400">/ tx</span>
                </div>
              </div>
            </div>

            {/* Daily Cap Progress */}
            <div className="rounded-xl border border-slate-800 bg-[#080C14] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">
                  Encrypted Daily Spend Accumulator (<code className="font-mono text-cyan-300">spentToday</code>)
                </span>
                <span className="font-mono font-semibold text-white">
                  ${formatUsd6(spentToday)}{" "}
                  <span className="text-slate-400">/ ${formatUsd6(dailyCap)}</span>
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    dailyPct >= 85
                      ? "bg-gradient-to-r from-amber-500 to-red-500"
                      : "bg-gradient-to-r from-emerald-500 to-cyan-400"
                  }`}
                  style={{ width: `${dailyPct}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-slate-400">
                <span>Remaining today: ${formatUsd6(Math.max(0, dailyCap - spentToday))}</span>
                <span>{dailyPct}% utilized</span>
              </div>
            </div>

            {/* Decoded Last Status & Attempt */}
            <div className="rounded-xl border border-slate-800 bg-[#080C14] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300">
                  Decoded <code className="font-mono text-emerald-300">lastStatus (euint8)</code>
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 font-mono text-[11px] font-bold ${statusBadgeTone[statusMeta.tone]}`}
                >
                  {statusMeta.code} · {statusMeta.constant}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400">{statusMeta.description}</p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 font-mono text-[11px]">
                <span className="text-slate-400">
                  Last Attempted:{" "}
                  <strong className="text-slate-200">{formatUsd6(lastAttemptedAmount)} cUSDC</strong>
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {frozen ? "Vault Frozen (Kill-Switch)" : "FHE KMS Decrypted Locally"}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
