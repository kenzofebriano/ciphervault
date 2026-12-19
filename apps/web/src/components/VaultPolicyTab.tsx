import React, { useState } from "react";
import {
  Activity,
  AlertOctagon,
  ArrowRightLeft,
  CheckCircle2,
  Coins,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
} from "lucide-react";
import { isAddress } from "viem";
import {
  BSCSCAN_TESTNET_URL,
  formatUsd6,
  OFFICIAL_ZAMA_BSC_TESTNET,
  truncateAddress,
  truncateHandle,
} from "../lib/constants";
import { useVault } from "../context/VaultContext";

export const VaultPolicyTab: React.FC = () => {
  const {
    usdcBalance,
    cUsdcBalance,
    operatorGranted,
    operatorUntil,
    governorAddress,
    setGovernorAddress,
    agentAddress,
    firewallSignerAddress,
    maxPerTx,
    dailyCap,
    maxRiskScore,
    frozen,
    busyAction,
    activities,
    mintUsdcFaucet,
    wrapUsdcToCusdc,
    grantGovernorOperator,
    configureVaultPolicy,
    toggleEmergencyFreeze,
  } = useVault();

  const [wrapAmount, setWrapAmount] = useState<string>("500");
  const [governorInput, setGovernorInput] = useState<string>(governorAddress);
  const [maxPerTxInput, setMaxPerTxInput] = useState<string>(String(maxPerTx));
  const [dailyCapInput, setDailyCapInput] = useState<string>(String(dailyCap));
  const [maxRiskInput, setMaxRiskInput] = useState<string>(String(maxRiskScore));
  const [agentInput, setAgentInput] = useState<string>(agentAddress);
  const [signerInput, setSignerInput] = useState<string>(firewallSignerAddress);
  const [lastPolicyProof, setLastPolicyProof] = useState<{
    maxPerTxHandle: `0x${string}`;
    dailyCapHandle: `0x${string}`;
    inputProof: `0x${string}`;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSaveGovernor = () => {
    if (isAddress(governorInput)) {
      setGovernorAddress(governorInput as `0x${string}`);
      setFormError(null);
    } else {
      setFormError("Invalid CipherVaultGovernor contract address.");
    }
  };

  const handleConfigurePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsedMax = Number(maxPerTxInput);
    const parsedDaily = Number(dailyCapInput);
    const parsedRisk = Number(maxRiskInput);

    if (!Number.isFinite(parsedMax) || parsedMax <= 0) {
      setFormError("maxPerTx must be greater than 0.");
      return;
    }
    if (!Number.isFinite(parsedDaily) || parsedDaily < parsedMax) {
      setFormError("dailyCap must be greater than or equal to maxPerTx.");
      return;
    }
    if (!Number.isFinite(parsedRisk) || parsedRisk < 1 || parsedRisk > 100) {
      setFormError("maxRiskScore must be between 1 and 100.");
      return;
    }
    if (!isAddress(agentInput) || !isAddress(signerInput)) {
      setFormError("Agent and Firewall Signer must be valid EVM addresses.");
      return;
    }

    const res = await configureVaultPolicy({
      maxPerTx: parsedMax,
      dailyCap: parsedDaily,
      maxRiskScore: parsedRisk,
      agentAddress: agentInput as `0x${string}`,
      firewallSignerAddress: signerInput as `0x${string}`,
    });
    setLastPolicyProof(res);
  };

  const operatorExpiryDate = new Date(operatorUntil * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const activityToneDot: Record<string, string> = {
    emerald: "bg-emerald-400",
    cyan: "bg-cyan-400",
    amber: "bg-amber-400",
    crimson: "bg-red-500",
    slate: "bg-slate-400",
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left 7 cols: Step 1 Wrap + Step 2 Operator + Step 3 FHE Policy */}
      <div className="space-y-5 lg:col-span-7">
        {/* Step 1: 1-Click Wrap USDCMock -> cUSDCMock */}
        <div className="vault-card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/30">
                <ArrowRightLeft className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">
                  1. Wrap Plaintext USDC → Confidential cUSDC (ERC-7984)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Official Zama BSC Testnet <code className="font-mono text-cyan-300">USDCMock</code> →{" "}
                  <code className="font-mono text-emerald-300">cUSDCMock</code>
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => mintUsdcFaucet(1000)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50 transition"
            >
              <Coins className="h-3.5 w-3.5" />
              {busyAction === "faucet" ? "Minting..." : "+1,000 Testnet USDC"}
            </button>
          </div>

          <div className="mb-3 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-800 bg-[#070A10] p-3">
              <div className="text-[11px] text-slate-400">Public ERC-20 Balance</div>
              <div className="mt-1 font-mono text-lg font-bold text-slate-100">
                {formatUsd6(usdcBalance)} <span className="text-xs text-slate-400">USDC</span>
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                {truncateAddress(OFFICIAL_ZAMA_BSC_TESTNET.usdcMock)}
              </div>
            </div>

            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3">
              <div className="text-[11px] text-emerald-200/80">Confidential Vault Balance</div>
              <div className="mt-1 font-mono text-lg font-bold text-emerald-300">
                {formatUsd6(cUsdcBalance)} <span className="text-xs text-emerald-400/80">cUSDC</span>
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-emerald-400/60">
                {truncateAddress(OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock)}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              type="number"
              min="1"
              step="10"
              value={wrapAmount}
              onChange={(e) => setWrapAmount(e.target.value)}
              placeholder="Amount to wrap"
              className="vault-input font-mono sm:flex-1"
            />
            <button
              type="button"
              disabled={busyAction !== null || Number(wrapAmount) <= 0}
              onClick={() => wrapUsdcToCusdc(Number(wrapAmount))}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-5 py-2.5 text-xs font-bold text-slate-950 shadow-glow-emerald hover:brightness-110 disabled:opacity-50 transition"
            >
              <Sparkles className="h-4 w-4" />
              {busyAction === "wrap" ? "Wrapping..." : "1-Click Wrap to cUSDC"}
            </button>
          </div>
        </div>

        {/* Step 2: Scoped setOperator to CipherVaultGovernor */}
        <div className="vault-card p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">
                  2. Delegate ERC-7984 <code className="font-mono text-emerald-300">setOperator()</code> to Governor
                </h3>
                <p className="text-[11px] text-slate-400">
                  Never grant raw <code className="font-mono text-amber-300">setOperator</code> directly to an AI Agent wallet
                </p>
              </div>
            </div>

            {operatorGranted ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Active until {operatorExpiryDate}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                Not Delegated
              </span>
            )}
          </div>

          <div className="mb-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-3 text-xs leading-relaxed text-amber-100/90">
            <strong>Why this matters:</strong> In ERC-7984 confidential tokens,{" "}
            <code className="font-mono text-amber-300">setOperator(addr, until)</code> is binary — it gives{" "}
            <code className="font-mono">addr</code> permission to spend 100% of your encrypted balance. By delegating exclusively to{" "}
            <code className="font-mono text-emerald-300">CipherVaultGovernor</code>, your AI Agent can ONLY move funds that pass both the EIP-712 Security Firewall AND encrypted FHE spend limits.
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={governorInput}
              onChange={(e) => setGovernorInput(e.target.value)}
              placeholder="CipherVaultGovernor address (0x...)"
              className="vault-input font-mono text-xs sm:flex-1"
            />
            <button
              type="button"
              onClick={handleSaveGovernor}
              className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-500/50 transition"
            >
              Set Governor
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={grantGovernorOperator}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50 transition"
            >
              <Lock className="h-3.5 w-3.5" />
              {busyAction === "operator" ? "Authorizing..." : "Grant setOperator (30d)"}
            </button>
          </div>
        </div>

        {/* Step 3: Encrypted FHE Spend Policy */}
        <form onSubmit={handleConfigurePolicy} className="vault-card p-5">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
              <Sliders className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                3. Encrypt & Commit FHE Spend Policy (<code className="font-mono text-cyan-300">configureVault</code>)
              </h3>
              <p className="text-[11px] text-slate-400">
                Both <code className="font-mono">maxPerTx</code> & <code className="font-mono">dailyCap</code> are encrypted client-side into <code className="font-mono text-emerald-300">externalEuint64</code> ciphertexts
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                Max Per Tx (cUSDC · euint64)
              </label>
              <input
                type="number"
                min="1"
                value={maxPerTxInput}
                onChange={(e) => setMaxPerTxInput(e.target.value)}
                className="vault-input font-mono"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                Daily Cap (cUSDC · euint64)
              </label>
              <input
                type="number"
                min="1"
                value={dailyCapInput}
                onChange={(e) => setDailyCapInput(e.target.value)}
                className="vault-input font-mono"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                Max Firewall Risk (0–100)
              </label>
              <input
                type="number"
                min="1"
                max="100"
                value={maxRiskInput}
                onChange={(e) => setMaxRiskInput(e.target.value)}
                className="vault-input font-mono"
              />
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Authorized AI Agent Address
              </label>
              <input
                type="text"
                value={agentInput}
                onChange={(e) => setAgentInput(e.target.value)}
                className="vault-input font-mono text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                EIP-712 Firewall Signer Address
              </label>
              <input
                type="text"
                value={signerInput}
                onChange={(e) => setSignerInput(e.target.value)}
                className="vault-input font-mono text-xs"
              />
            </div>
          </div>

          {formError && (
            <div className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {formError}
            </div>
          )}

          {lastPolicyProof && (
            <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] p-3 font-mono text-[11px] text-emerald-200 space-y-1">
              <div className="font-sans text-xs font-bold text-emerald-300">
                ZKPoK Input Proof & Encrypted Policy Handles Committed:
              </div>
              <div>encMaxPerTx: {truncateHandle(lastPolicyProof.maxPerTxHandle, 20, 14)}</div>
              <div>encDailyCap: {truncateHandle(lastPolicyProof.dailyCapHandle, 20, 14)}</div>
              <div>inputProof: {truncateHandle(lastPolicyProof.inputProof, 22, 14)}</div>
            </div>
          )}

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 shadow-glow-emerald hover:bg-emerald-400 disabled:opacity-50 transition"
            >
              <Lock className="h-4 w-4" />
              {busyAction === "policy"
                ? "Encrypting euint64 Policy..."
                : "Encrypt & Update FHE Vault Policy"}
            </button>
          </div>
        </form>
      </div>

      {/* Right 5 cols: Emergency Kill-Switch + Activity Ledger */}
      <div className="space-y-5 lg:col-span-5">
        {/* Emergency Kill-Switch */}
        <div
          className={`rounded-2xl border p-5 transition ${
            frozen
              ? "border-red-500/60 bg-gradient-to-br from-red-950/60 via-[#120A0E] to-[#0B0D14] shadow-glow-crimson"
              : "border-slate-800/80 bg-[#0C1018]/90"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                  frozen
                    ? "bg-red-500/20 text-red-400 ring-1 ring-red-500/50"
                    : "bg-red-500/10 text-red-300 ring-1 ring-red-500/25"
                }`}
              >
                <AlertOctagon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Emergency Freeze Kill-Switch</h3>
                <p className="font-mono text-[11px] text-slate-400">
                  setEmergencyFreeze({frozen ? "false" : "true"})
                </p>
              </div>
            </div>

            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                frozen
                  ? "border border-red-500/50 bg-red-500/20 text-red-300"
                  : "border border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
              }`}
            >
              {frozen ? "FROZEN" : "ARMED"}
            </span>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-slate-300">
            Suspect your AI agent API key or host machine was compromised? Flip the on-chain kill-switch to instantly block all agent spends and dark-order executions while retaining 100% owner custody.
          </p>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={toggleEmergencyFreeze}
            className={`mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-extrabold uppercase tracking-wider transition ${
              frozen
                ? "border border-emerald-500/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                : "border border-red-500/50 bg-red-500/20 text-red-200 hover:bg-red-500/30 shadow-glow-crimson"
            }`}
          >
            <ShieldAlert className="h-4 w-4" />
            {busyAction === "freeze"
              ? "Updating On-Chain State..."
              : frozen
                ? "Unfreeze Vault & Resume Operations"
                : "ACTIVATE 1-CLICK EMERGENCY FREEZE"}
          </button>
        </div>

        {/* Live Vault Audit Log */}
        <div className="vault-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-cyan-400" />
              <h3 className="text-sm font-bold text-white">Encrypted Treasury Activity Feed</h3>
            </div>
            <span className="font-mono text-[10px] text-slate-400">
              {activities.length} events
            </span>
          </div>

          <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
            {activities.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-800/80 bg-[#070A10]/90 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${activityToneDot[item.tone]}`}
                    />
                    <span className="text-xs font-semibold text-slate-100">{item.title}</span>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-slate-500">
                    {item.timestamp}
                  </span>
                </div>
                <p className="mt-1 pl-4 text-[11px] leading-relaxed text-slate-400">
                  {item.detail}
                </p>
                {item.txHash && (
                  <a
                    href={`${BSCSCAN_TESTNET_URL}/tx/${item.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1.5 inline-block pl-4 font-mono text-[10px] text-cyan-400 hover:underline"
                  >
                    View on BscScan: {truncateHandle(item.txHash, 12, 8)}
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
