import React, { useState } from "react";
import {
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Play,
  Shield,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { isAddress } from "viem";
import {
  DEMO_ADDRESSES,
  formatUsd6,
  STATUS_CODES,
  truncateAddress,
  truncateHandle,
} from "../lib/constants";
import { useVault } from "../context/VaultContext";
import { SpotlightCard } from "./ui/SpotlightCard";

export const DarkOrdersAuditorTab: React.FC = () => {
  const {
    darkOrders,
    auditors,
    spentToday,
    lastStatus,
    lastAttemptedAmount,
    busyAction,
    createDarkOrder,
    executeDarkOrderAtPrice,
    cancelDarkOrder,
    grantAuditor,
    revokeAuditor,
  } = useVault();

  const [recipient, setRecipient] = useState<string>(DEMO_ADDRESSES.verifiedVendor);
  const [orderAmount, setOrderAmount] = useState<string>("200");
  const [triggerPrice, setTriggerPrice] = useState<string>("585");
  const [buyBelow, setBuyBelow] = useState<boolean>(true);
  const [durationHours, setDurationHours] = useState<number>(48);
  const [oraclePrice, setOraclePrice] = useState<number>(580);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [lastExecMsg, setLastExecMsg] = useState<string | null>(null);

  const [auditorAddr, setAuditorAddr] = useState<string>(DEMO_ADDRESSES.complianceAuditor);
  const [auditorLabel, setAuditorLabel] = useState<string>("Institutional SOC2 Auditor");
  const [auditorHours, setAuditorHours] = useState<number>(24);
  const [auditorError, setAuditorError] = useState<string | null>(null);
  const [inspectingAuditor, setInspectingAuditor] = useState<string | null>(null);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderError(null);
    if (!isAddress(recipient, { strict: false })) {
      setOrderError("Recipient must be a valid EVM address.");
      return;
    }
    const amt = Number(orderAmount);
    const px = Number(triggerPrice);
    if (!Number.isFinite(amt) || amt <= 0 || !Number.isFinite(px) || px <= 0) {
      setOrderError("Amount and trigger price must be positive numbers.");
      return;
    }
    await createDarkOrder({
      recipient: recipient as `0x${string}`,
      amount: amt,
      triggerPrice: px,
      buyWhenPriceAtOrBelow: buyBelow,
      durationHours,
    });
  };

  const handleSimulateOrderExec = async (orderId: number) => {
    const res = await executeDarkOrderAtPrice(orderId, oraclePrice);
    const meta = STATUS_CODES[res.statusCode];
    setLastExecMsg(
      res.filled
        ? `Order #${orderId} filled at BNB $${oraclePrice} (${meta.code} · ${meta.constant}) — confidential cUSDC transferred.`
        : `Order #${orderId} skipped at BNB $${oraclePrice} (${meta.code} · ${meta.constant}) — FHE.select() clamped to 0 without revealing your trigger price.`
    );
  };

  const handleGrantAuditor = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuditorError(null);
    if (!isAddress(auditorAddr, { strict: false })) {
      setAuditorError("Auditor must be a valid EVM address.");
      return;
    }
    await grantAuditor(
      auditorAddr as `0x${string}`,
      auditorLabel.trim() || "External Compliance Auditor",
      auditorHours
    );
  };

  const activeAuditorCount = auditors.filter((a) => a.active).length;
  const statusMeta = STATUS_CODES[lastStatus];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* LEFT 7 COLS: MEV-PROOF DARK LIMIT ORDERS */}
      <div className="space-y-6 lg:col-span-7">
        <SpotlightCard className="p-6 sm:p-7">
          <form onSubmit={handleCreateOrder}>
            <div className="mb-5">
              <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.015em] text-[#F5F5F7]">
                <Lock className="h-4 w-4 text-[#DFC496]" strokeWidth={1.6} />
                <span>
                  Create MEV-Proof Dark Limit Order (<code className="font-mono text-zinc-200">createDarkOrder</code>)
                </span>
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Order size and trigger price stay encrypted as <code className="font-mono text-zinc-300">euint64</code> on-chain
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Settlement recipient address
                </label>
                <input
                  type="text"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  className="vault-input font-mono text-xs"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Encrypted size (cUSDC)
                </label>
                <input
                  type="number"
                  min="1"
                  value={orderAmount}
                  onChange={(e) => setOrderAmount(e.target.value)}
                  className="vault-input font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Encrypted BNB trigger price (USD)
                </label>
                <input
                  type="number"
                  min="1"
                  value={triggerPrice}
                  onChange={(e) => setTriggerPrice(e.target.value)}
                  className="vault-input font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Trigger condition
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setBuyBelow(true)}
                    className={`luxury-btn inline-flex items-center justify-center gap-1 rounded-[10px] border px-2.5 py-2 text-xs font-medium ${
                      buyBelow
                        ? "border-[#DFC496]/35 bg-[#DFC496]/[0.1] text-[#DFC496]"
                        : "border-white/[0.08] bg-[#0D0D10] text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    <TrendingDown className="h-3.5 w-3.5" strokeWidth={1.6} />
                    Price &lt;= Trigger
                  </button>
                  <button
                    type="button"
                    onClick={() => setBuyBelow(false)}
                    className={`luxury-btn inline-flex items-center justify-center gap-1 rounded-[10px] border px-2.5 py-2 text-xs font-medium ${
                      !buyBelow
                        ? "border-[#DFC496]/35 bg-[#DFC496]/[0.1] text-[#DFC496]"
                        : "border-white/[0.08] bg-[#0D0D10] text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    <TrendingUp className="h-3.5 w-3.5" strokeWidth={1.6} />
                    Price &gt;= Trigger
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Expiry window
                </label>
                <select
                  value={durationHours}
                  onChange={(e) => setDurationHours(Number(e.target.value))}
                  className="vault-input text-xs"
                >
                  <option value={6}>6 Hours</option>
                  <option value={24}>24 Hours</option>
                  <option value={48}>48 Hours</option>
                  <option value={168}>7 Days</option>
                </select>
              </div>
            </div>

            {orderError && (
              <div className="mt-3.5 rounded-[10px] border border-rose-300/25 bg-rose-500/[0.08] px-3.5 py-2.5 text-xs text-rose-300/90">
                {orderError}
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="submit"
                disabled={busyAction !== null}
                className="luxury-btn inline-flex items-center gap-2 rounded-full bg-[#F4F4F5] px-5 py-2.5 text-xs font-medium text-[#0A0A0C] shadow-sm hover:bg-white disabled:opacity-50"
              >
                <Lock className="h-3.5 w-3.5" strokeWidth={1.7} />
                {busyAction === "dark-create"
                  ? "Encrypting Trigger Price..."
                  : "Seal & Create Dark Order"}
              </button>
            </div>
          </form>
        </SpotlightCard>

        {/* Active Dark Orders + Live Oracle Execution Simulator */}
        <div className="vault-card p-6 sm:p-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-[#F5F5F7]">
                Encrypted Dark Order Book{" "}
                <span className="font-mono text-xs font-normal tabular-nums text-zinc-400">
                  ({darkOrders.length})
                </span>
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Simulate a public BNB oracle price tick to compare FHE fill (<code className="font-mono">4</code>) vs skip (<code className="font-mono">5</code>)
              </p>
            </div>

            <div className="flex items-center gap-2.5 rounded-full border border-white/[0.08] bg-[#0D0D10] px-3.5 py-1.5">
              <span className="text-xs text-zinc-400">Oracle BNB</span>
              <span className="font-mono text-xs font-medium tabular-nums text-[#DFC496]">
                ${oraclePrice}
              </span>
              <input
                type="range"
                min={540}
                max={640}
                step={5}
                value={oraclePrice}
                onChange={(e) => setOraclePrice(Number(e.target.value))}
                className="w-24 accent-[#DFC496]"
              />
            </div>
          </div>

          {lastExecMsg && (
            <div className="animate-luxury-enter mb-4 rounded-[10px] border border-[#DFC496]/25 bg-[#121110] px-4 py-3 text-xs text-zinc-200">
              {lastExecMsg}
            </div>
          )}

          <div className="divide-y divide-white/[0.06] border-t border-white/[0.065]">
            {darkOrders.map((order) => (
              <div key={order.id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-medium tabular-nums text-[#F5F5F7]">
                      Order #{order.id}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium ${
                        order.status === "ACTIVE"
                          ? "border-emerald-300/25 bg-emerald-500/[0.08] text-emerald-300/90"
                          : order.status === "FILLED"
                            ? "border-[#DFC496]/30 bg-[#DFC496]/[0.08] text-[#DFC496]"
                            : "border-white/[0.08] bg-[#0D0D10] text-zinc-400"
                      }`}
                    >
                      {order.status}
                    </span>
                  </div>

                  {order.status === "ACTIVE" && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => handleSimulateOrderExec(order.id)}
                        className="luxury-btn inline-flex items-center gap-1.5 rounded-full border border-[#DFC496]/30 bg-[#DFC496]/[0.08] px-3 py-1 font-mono text-[11px] font-medium tabular-nums text-[#DFC496] hover:bg-[#DFC496]/[0.15] disabled:opacity-50"
                      >
                        <Play className="h-3 w-3" strokeWidth={1.6} />
                        Execute @ ${oraclePrice}
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => cancelDarkOrder(order.id)}
                        className="rounded-full border border-white/[0.08] bg-[#0D0D10] p-1.5 text-zinc-400 hover:border-rose-300/35 hover:text-rose-300 transition-[color,border-color] duration-200 ease-quart"
                        title="Cancel Dark Order"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={1.6} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <div className="text-[11px] font-medium text-zinc-400">
                      BscScan public handles (sealed)
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-zinc-400">
                      trigger: {truncateHandle(order.triggerPriceHandle, 12, 8)}
                    </div>
                    <div className="font-mono text-[11px] text-zinc-400">
                      amount: {truncateHandle(order.amountHandle, 12, 8)}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium text-zinc-400">
                      Owner private terms
                    </div>
                    <div className="mt-1 font-mono text-xs font-medium tabular-nums text-[#F5F5F7]">
                      {formatUsd6(order.amount)} cUSDC{" "}
                      <span className="text-[#DFC496]">
                        {order.buyWhenPriceAtOrBelow ? "when BNB <=" : "when BNB >="} $
                        {order.triggerPrice}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-zinc-400">
                      To: {truncateAddress(order.recipient)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* RIGHT 5 COLS: SELECTIVE AUDITOR COMPLIANCE (FHE.allow) */}
      <div className="space-y-6 lg:col-span-5">
        <SpotlightCard className="p-6 sm:p-7">
          <form onSubmit={handleGrantAuditor}>
            <div className="mb-5 flex items-start justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.015em] text-[#F5F5F7]">
                  <UserCheck className="h-4 w-4 text-zinc-400" strokeWidth={1.6} />
                  <span>
                    Selective Auditor Disclosure (<code className="font-mono text-zinc-200">FHE.allow</code>)
                  </span>
                </h3>
                <p className="mt-1 text-xs text-zinc-400">
                  Grant time-bounded compliance decryption without revealing vault balance
                </p>
              </div>
              <span className="rounded-full border border-emerald-300/25 bg-emerald-500/[0.08] px-2.5 py-0.5 font-mono text-[11px] tabular-nums text-emerald-300/90">
                {activeAuditorCount} active
              </span>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Compliance auditor EVM address
                </label>
                <input
                  type="text"
                  value={auditorAddr}
                  onChange={(e) => setAuditorAddr(e.target.value)}
                  className="vault-input font-mono text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Auditor label
                  </label>
                  <input
                    type="text"
                    value={auditorLabel}
                    onChange={(e) => setAuditorLabel(e.target.value)}
                    className="vault-input text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    TTL window
                  </label>
                  <select
                    value={auditorHours}
                    onChange={(e) => setAuditorHours(Number(e.target.value))}
                    className="vault-input text-xs"
                  >
                    <option value={1}>1 Hour</option>
                    <option value={24}>24 Hours</option>
                    <option value={168}>7 Days</option>
                  </select>
                </div>
              </div>
            </div>

            {auditorError && (
              <div className="mt-3.5 rounded-[10px] border border-rose-300/25 bg-rose-500/[0.08] px-3.5 py-2.5 text-xs text-rose-300/90">
                {auditorError}
              </div>
            )}

            <button
              type="submit"
              disabled={busyAction !== null}
              className="luxury-btn mt-5 flex w-full items-center justify-center gap-2 rounded-full border border-[#DFC496]/30 bg-[#DFC496]/[0.08] px-4 py-2.5 text-xs font-medium text-[#DFC496] hover:bg-[#DFC496]/[0.15] disabled:opacity-50"
            >
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.6} />
              {busyAction === "auditor-grant"
                ? "Granting FHE.allow ACL..."
                : "Grant Scoped Auditor Access"}
            </button>
          </form>
        </SpotlightCard>

        {/* Active Auditors & "Inspect as Auditor" Live View */}
        <div className="vault-card p-6 sm:p-7">
          <h3 className="mb-4 text-[15px] font-semibold tracking-[-0.015em] text-[#F5F5F7]">
            Authorized Compliance Auditors
          </h3>

          <div className="divide-y divide-white/[0.06] border-t border-white/[0.065]">
            {auditors.map((aud) => (
              <div key={aud.address} className="py-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-[#F5F5F7]">{aud.label}</span>
                      <span
                        className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${
                          aud.active
                            ? "border-emerald-300/25 bg-emerald-500/[0.08] text-emerald-300/90"
                            : "border-rose-300/25 bg-rose-500/[0.08] text-rose-300/90"
                        }`}
                      >
                        {aud.active ? "ACTIVE" : "REVOKED"}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-zinc-400">
                      {truncateAddress(aud.address, 10, 6)}
                    </div>
                    <div className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-zinc-500">
                      <Clock className="h-3 w-3" strokeWidth={1.6} />
                      Expires {new Date(aud.until * 1000).toLocaleString()}
                    </div>
                  </div>

                  {aud.active && (
                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setInspectingAuditor(
                            inspectingAuditor === aud.address ? null : aud.address
                          )
                        }
                        className="luxury-btn inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-[#0D0D10] px-3 py-1 text-[11px] font-medium text-zinc-200 hover:border-[#DFC496]/35"
                      >
                        <Eye className="h-3 w-3 text-[#DFC496]" strokeWidth={1.6} />
                        {inspectingAuditor === aud.address ? "Hide View" : "Inspect"}
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => revokeAuditor(aud.address)}
                        className="luxury-btn inline-flex items-center justify-center gap-1 rounded-full border border-rose-300/25 bg-rose-500/[0.08] px-3 py-1 text-[11px] font-medium text-rose-300/90 hover:bg-rose-500/[0.15]"
                      >
                        <UserX className="h-3 w-3" strokeWidth={1.6} />
                        Revoke
                      </button>
                    </div>
                  )}
                </div>

                {/* Inspect as Auditor Scope Proof */}
                {inspectingAuditor === aud.address && aud.active && (
                  <div className="animate-luxury-enter mt-3.5 rounded-[10px] border border-[#DFC496]/25 bg-[#121110] p-3.5">
                    <div className="mb-2.5 flex items-center justify-between text-xs font-medium text-[#F5F5F7]">
                      <span className="inline-flex items-center gap-1.5">
                        <Shield className="h-3.5 w-3.5 text-[#DFC496]" strokeWidth={1.6} />
                        Auditor scoped decryption
                      </span>
                      <span className="font-mono text-[10px] text-[#DFC496]">
                        Zero-leak ACL
                      </span>
                    </div>

                    <div className="divide-y divide-white/[0.06] text-xs">
                      <div className="flex items-center justify-between py-2">
                        <span className="inline-flex items-center gap-1.5 text-zinc-300">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300/90" strokeWidth={1.6} />
                          spentToday
                        </span>
                        <span className="font-mono font-medium tabular-nums text-[#F5F5F7]">
                          ${formatUsd6(spentToday)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-2">
                        <span className="inline-flex items-center gap-1.5 text-zinc-300">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300/90" strokeWidth={1.6} />
                          lastStatus
                        </span>
                        <span className="font-mono font-medium tabular-nums text-emerald-300/90">
                          {statusMeta.code} · {statusMeta.constant}
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-2">
                        <span className="inline-flex items-center gap-1.5 text-zinc-300">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300/90" strokeWidth={1.6} />
                          lastAttemptedAmount
                        </span>
                        <span className="font-mono font-medium tabular-nums text-[#F5F5F7]">
                          {formatUsd6(lastAttemptedAmount)} cUSDC
                        </span>
                      </div>

                      <div className="flex items-center justify-between pt-2.5">
                        <span className="inline-flex items-center gap-1.5 text-zinc-400">
                          <EyeOff className="h-3.5 w-3.5 text-rose-300/90" strokeWidth={1.6} />
                          Vault balance &amp; caps
                        </span>
                        <span className="font-mono text-[11px] font-medium text-rose-300/90">
                          ACL DENIED
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
