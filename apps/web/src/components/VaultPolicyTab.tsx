import React, { useEffect, useState } from "react";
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
import { SpotlightCard } from "./ui/SpotlightCard";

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
  const [agentDirty, setAgentDirty] = useState<boolean>(false);
  const [signerDirty, setSignerDirty] = useState<boolean>(false);

  // Sync defaults from /api/health or on-chain vault meta if user hasn't edited fields
  useEffect(() => {
    if (!agentDirty) setAgentInput(agentAddress);
  }, [agentAddress, agentDirty]);

  useEffect(() => {
    if (!signerDirty) setSignerInput(firewallSignerAddress);
  }, [firewallSignerAddress, signerDirty]);
  const [lastPolicyProof, setLastPolicyProof] = useState<{
    maxPerTxHandle: `0x${string}`;
    dailyCapHandle: `0x${string}`;
    inputProof: `0x${string}`;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSaveGovernor = () => {
    if (isAddress(governorInput, { strict: false })) {
      setGovernorAddress(governorInput as `0x${string}`);
      setFormError(null);
    } else {
      setFormError("Invalid CipherVaultGovernor contract address.");
    }
  };

  const MAX_UINT64_USDC = 1_000_000_000_000;
  const DECIMAL_6_REGEX = /^\d+(\.\d{1,6})?$/;

  const handleConfigurePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const maxTrim = maxPerTxInput.trim();
    const dailyTrim = dailyCapInput.trim();
    const parsedMax = Number(maxTrim);
    const parsedDaily = Number(dailyTrim);
    const parsedRisk = Number(maxRiskInput);

    if (
      !DECIMAL_6_REGEX.test(maxTrim) ||
      !Number.isFinite(parsedMax) ||
      parsedMax <= 0 ||
      parsedMax > MAX_UINT64_USDC
    ) {
      setFormError("maxPerTx must be a positive number (up to 6 decimals, uint64-safe).");
      return;
    }
    if (
      !DECIMAL_6_REGEX.test(dailyTrim) ||
      !Number.isFinite(parsedDaily) ||
      parsedDaily < parsedMax ||
      parsedDaily > MAX_UINT64_USDC
    ) {
      setFormError("dailyCap must be >= maxPerTx (up to 6 decimals, uint64-safe).");
      return;
    }
    if (!Number.isInteger(parsedRisk) || parsedRisk < 1 || parsedRisk > 100) {
      setFormError("maxRiskScore must be an integer between 1 and 100.");
      return;
    }
    if (
      !isAddress(agentInput, { strict: false }) ||
      !isAddress(signerInput, { strict: false })
    ) {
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
    if (res) {
      setLastPolicyProof(res);
    }
  };

  const operatorExpiryDate = new Date(operatorUntil * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const activityToneDot: Record<string, string> = {
    emerald: "bg-emerald-300/90",
    cyan: "bg-[#DFC496]",
    amber: "bg-amber-300/90",
    crimson: "bg-rose-300/90",
    slate: "bg-zinc-500",
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left 7 cols: Wrap + Scoped Operator + FHE Spend Policy */}
      <div className="space-y-6 lg:col-span-7">
        {/* Step 1: Wrap USDCMock -> cUSDCMock */}
        <SpotlightCard className="p-6 sm:p-7">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.015em] text-[#F5F5F7]">
                <ArrowRightLeft className="h-4 w-4 text-zinc-400" strokeWidth={1.6} />
                <span>Wrap USDCMock to Confidential cUSDC (ERC-7984)</span>
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Convert public ERC-20 <code className="font-mono text-zinc-300">USDCMock</code> into encrypted{" "}
                <code className="font-mono text-zinc-300">cUSDCMock</code>
              </p>
            </div>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => mintUsdcFaucet(1000)}
              className="pure-tactile-btn inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#0D0D10] px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-[#DFC496]/35 hover:text-[#DFC496] disabled:opacity-50"
            >
              <Coins className="h-3.5 w-3.5 text-[#DFC496]" strokeWidth={1.6} />
              {busyAction === "faucet" ? "Minting..." : "+1,000 Testnet USDC"}
            </button>
          </div>

          <div className="mb-5 grid grid-cols-2 divide-x divide-white/[0.065] border-y border-white/[0.065] py-4">
            <div className="pr-5">
              <div className="text-xs text-zinc-400">Public ERC-20 balance</div>
              <div className="mt-1.5 font-mono text-xl font-medium tabular-nums text-[#F5F5F7]">
                {formatUsd6(usdcBalance)}{" "}
                <span className="text-xs font-normal text-zinc-400">USDC</span>
              </div>
              <div className="mt-1 font-mono text-[11px] text-zinc-500">
                {truncateAddress(OFFICIAL_ZAMA_BSC_TESTNET.usdcMock)}
              </div>
            </div>

            <div className="pl-5">
              <div className="text-xs text-zinc-400">Confidential vault balance</div>
              <div className="mt-1.5 font-mono text-xl font-medium tabular-nums text-[#DFC496]">
                {formatUsd6(cUsdcBalance)}{" "}
                <span className="text-xs font-normal text-zinc-300">cUSDC</span>
              </div>
              <div className="mt-1 font-mono text-[11px] text-zinc-500">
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
              className="vault-input font-mono tabular-nums sm:flex-1"
            />
            <button
              type="button"
              disabled={
                busyAction !== null ||
                !Number.isFinite(Number(wrapAmount)) ||
                Number(wrapAmount) <= 0
              }
              onClick={() => wrapUsdcToCusdc(Number(wrapAmount))}
              className="pure-tactile-btn inline-flex items-center justify-center gap-2 rounded-full bg-[#F4F4F5] px-5 py-2.5 text-xs font-medium text-[#0A0A0C] shadow-sm hover:bg-white disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.7} />
              {busyAction === "wrap" ? "Wrapping..." : "Wrap to cUSDC"}
            </button>
          </div>
        </SpotlightCard>

        {/* Step 2: Scoped setOperator to CipherVaultGovernor */}
        <SpotlightCard className="p-6 sm:p-7">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.015em] text-[#F5F5F7]">
                <ShieldCheck className="h-4 w-4 text-[#DFC496]" strokeWidth={1.6} />
                <span>
                  Delegate ERC-7984 <code className="font-mono text-zinc-200">setOperator()</code> to Governor
                </span>
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Scope confidential token transfer authority exclusively to the FHE Governor
              </p>
            </div>

            {operatorGranted ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/25 bg-emerald-500/[0.08] px-3 py-1 text-[11px] font-medium text-emerald-300/90">
                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                Active until {operatorExpiryDate}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full border border-amber-300/25 bg-amber-500/[0.08] px-3 py-1 text-[11px] font-medium text-amber-200/90">
                Not delegated
              </span>
            )}
          </div>

          <p className="mb-5 rounded-[10px] border border-white/[0.065] bg-[#0D0D10] px-4 py-3 text-xs leading-relaxed text-zinc-400">
            <span className="font-medium text-zinc-200">Why not delegate directly to the agent?</span>{" "}
            ERC-7984 <code className="font-mono text-zinc-300">setOperator(addr, until)</code> is binary and exposes 100% of your encrypted balance. Delegating solely to{" "}
            <code className="font-mono text-zinc-300">CipherVaultGovernor</code> enforces both the EIP-712 security firewall and encrypted FHE caps on every spend.
          </p>

          <div className="flex flex-col gap-2.5 sm:flex-row">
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
              className="pure-tactile-btn rounded-full border border-white/[0.1] bg-[#0D0D10] px-4 py-2 text-xs font-medium text-zinc-200 hover:border-white/[0.22]"
            >
              Set Governor
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={grantGovernorOperator}
              className="pure-tactile-btn inline-flex items-center justify-center gap-1.5 rounded-full border border-[#DFC496]/30 bg-[#DFC496]/[0.08] px-4 py-2 text-xs font-medium text-[#DFC496] hover:bg-[#DFC496]/[0.14] disabled:opacity-50"
            >
              <Lock className="h-3.5 w-3.5" strokeWidth={1.6} />
              {busyAction === "operator" ? "Authorizing..." : "Grant setOperator (30d)"}
            </button>
          </div>
        </SpotlightCard>

        {/* Step 3: Encrypted FHE Spend Policy */}
        <SpotlightCard className="p-6 sm:p-7">
          <form onSubmit={handleConfigurePolicy}>
            <div className="mb-5">
              <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.015em] text-[#F5F5F7]">
                <Sliders className="h-4 w-4 text-zinc-400" strokeWidth={1.6} />
                <span>
                  Encrypt &amp; Commit FHE Spend Policy (<code className="font-mono text-zinc-200">configureVault</code>)
                </span>
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Both <code className="font-mono text-zinc-300">maxPerTx</code> and{" "}
                <code className="font-mono text-zinc-300">dailyCap</code> are encrypted client-side as{" "}
                <code className="font-mono text-zinc-300">externalEuint64</code> ciphertexts
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Max per tx (cUSDC)
                </label>
                <input
                  type="number"
                  min="1"
                  value={maxPerTxInput}
                  onChange={(e) => setMaxPerTxInput(e.target.value)}
                  className="vault-input font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Daily cap (cUSDC)
                </label>
                <input
                  type="number"
                  min="1"
                  value={dailyCapInput}
                  onChange={(e) => setDailyCapInput(e.target.value)}
                  className="vault-input font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Max firewall risk (0–100)
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={maxRiskInput}
                  onChange={(e) => setMaxRiskInput(e.target.value)}
                  className="vault-input font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                  Authorized AI agent address
                </label>
                <input
                  type="text"
                  value={agentInput}
                  onChange={(e) => {
                    setAgentDirty(true);
                    setAgentInput(e.target.value);
                  }}
                  className="vault-input font-mono text-xs"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                  EIP-712 firewall signer address
                </label>
                <input
                  type="text"
                  value={signerInput}
                  onChange={(e) => {
                    setSignerDirty(true);
                    setSignerInput(e.target.value);
                  }}
                  className="vault-input font-mono text-xs"
                />
              </div>
            </div>

            {formError && (
              <div className="mt-3.5 rounded-[10px] border border-rose-300/25 bg-rose-500/[0.08] px-3.5 py-2.5 text-xs text-rose-300/90">
                {formError}
              </div>
            )}

            {lastPolicyProof && (
              <div className="mt-4 space-y-1 rounded-[10px] border border-[#DFC496]/25 bg-[#121110] p-3.5 font-mono text-[11px] text-zinc-300">
                <div className="font-sans text-xs font-medium text-[#DFC496]">
                  ZKPoK input proof &amp; encrypted handles committed
                </div>
                <div>encMaxPerTx: {truncateHandle(lastPolicyProof.maxPerTxHandle, 20, 14)}</div>
                <div>encDailyCap: {truncateHandle(lastPolicyProof.dailyCapHandle, 20, 14)}</div>
                <div>inputProof: {truncateHandle(lastPolicyProof.inputProof, 22, 14)}</div>
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="submit"
                disabled={busyAction !== null}
                className="pure-tactile-btn inline-flex items-center gap-2 rounded-full bg-[#F4F4F5] px-5 py-2.5 text-xs font-medium text-[#0A0A0C] shadow-sm hover:bg-white disabled:opacity-50"
              >
                <Lock className="h-3.5 w-3.5" strokeWidth={1.7} />
                {busyAction === "policy"
                  ? "Encrypting euint64 Policy..."
                  : "Encrypt & Update Policy"}
              </button>
            </div>
          </form>
        </SpotlightCard>
      </div>

      {/* Right 5 cols: Emergency Kill-Switch + Activity Ledger */}
      <div className="space-y-6 lg:col-span-5">
        {/* Emergency Kill-Switch */}
        <div
          className={`rounded-[14px] border p-6 sm:p-7 transition-[border-color,background-color] duration-200 ease-quart ${
            frozen
              ? "border-rose-300/35 bg-[#161012]"
              : "vault-card"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.015em] text-[#F5F5F7]">
                <AlertOctagon className="h-4 w-4 text-rose-300/90" strokeWidth={1.6} />
                <span>Emergency Freeze Kill-Switch</span>
              </h3>
              <p className="mt-1 font-mono text-xs text-zinc-400">
                setEmergencyFreeze({frozen ? "false" : "true"})
              </p>
            </div>

            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium ${
                frozen
                  ? "border-rose-300/30 bg-rose-500/[0.08] text-rose-300/90"
                  : "border-emerald-300/25 bg-emerald-500/[0.08] text-emerald-300/90"
              }`}
            >
              {frozen ? "FROZEN" : "ARMED"}
            </span>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-zinc-400">
            Suspect an agent API key or host machine was compromised? Flip the on-chain kill-switch to halt all agent spends and dark orders immediately while keeping 100% owner custody.
          </p>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={toggleEmergencyFreeze}
            className={`pure-tactile-btn mt-5 flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-medium ${
              frozen
                ? "bg-[#F4F4F5] text-[#0A0A0C] shadow-sm hover:bg-white"
                : "border border-rose-300/30 bg-rose-500/[0.08] text-rose-300/90 hover:bg-rose-500/[0.15]"
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.6} />
            {busyAction === "freeze"
              ? "Updating On-Chain State..."
              : frozen
                ? "Unfreeze Vault & Resume"
                : "Activate Emergency Freeze"}
          </button>
        </div>

        {/* Live Vault Audit Ledger */}
        <div className="vault-card p-6 sm:p-7">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.015em] text-[#F5F5F7]">
              <Activity className="h-4 w-4 text-zinc-400" strokeWidth={1.6} />
              <span>Encrypted Treasury Activity</span>
            </h3>
            <span className="font-mono text-[11px] tabular-nums text-zinc-400">
              {activities.length} events
            </span>
          </div>

          <div className="max-h-[440px] divide-y divide-white/[0.06] overflow-y-auto border-t border-white/[0.065] pr-1">
            {activities.map((item) => (
              <div key={item.id} className="py-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${activityToneDot[item.tone]}`}
                    />
                    <span className="text-xs font-medium text-[#F5F5F7]">{item.title}</span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500">
                    {item.timestamp}
                  </span>
                </div>
                <p className="mt-1.5 pl-3.5 text-xs leading-relaxed text-zinc-400">
                  {item.detail}
                </p>
                {item.txHash && (
                  <a
                    href={`${BSCSCAN_TESTNET_URL}/tx/${item.txHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-block pl-3.5 font-mono text-[11px] text-[#DFC496] hover:underline"
                  >
                    BscScan tx: {truncateHandle(item.txHash, 12, 8)}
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
