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

  // Dark Order Form
  const [recipient, setRecipient] = useState<string>(DEMO_ADDRESSES.verifiedVendor);
  const [orderAmount, setOrderAmount] = useState<string>("200");
  const [triggerPrice, setTriggerPrice] = useState<string>("585");
  const [buyBelow, setBuyBelow] = useState<boolean>(true);
  const [durationHours, setDurationHours] = useState<number>(48);
  const [oraclePrice, setOraclePrice] = useState<number>(580);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [lastExecMsg, setLastExecMsg] = useState<string | null>(null);

  // Auditor Form
  const [auditorAddr, setAuditorAddr] = useState<string>(DEMO_ADDRESSES.complianceAuditor);
  const [auditorLabel, setAuditorLabel] = useState<string>("Deloitte / Institutional Auditor");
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
        ? `Order #${orderId} FILLED at BNB $${oraclePrice} (${meta.code} · ${meta.constant}) — confidential cUSDC transferred!`
        : `Order #${orderId} SKIPPED at BNB $${oraclePrice} (${meta.code} · ${meta.constant}) — FHE.select() clamped to 0 without revealing your trigger price!`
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
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* LEFT 7 COLS: MEV-PROOF DARK LIMIT ORDERS */}
      <div className="space-y-5 lg:col-span-7">
        <form onSubmit={handleCreateOrder} className="vault-card p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/30">
                <Lock className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">
                  Create MEV-Proof Dark Limit Order (<code className="font-mono text-cyan-300">createDarkOrder</code>)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Both order size & trigger price are encrypted as <code className="font-mono text-emerald-300">euint64</code> — invisible to front-runners
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                Execution Recipient / DEX Settlement Address
              </label>
              <input
                type="text"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                className="vault-input font-mono text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                Encrypted Size (cUSDC · euint64)
              </label>
              <input
                type="number"
                min="1"
                value={orderAmount}
                onChange={(e) => setOrderAmount(e.target.value)}
                className="vault-input font-mono"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                Encrypted BNB Trigger Price (USD · euint64)
              </label>
              <input
                type="number"
                min="1"
                value={triggerPrice}
                onChange={(e) => setTriggerPrice(e.target.value)}
                className="vault-input font-mono"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                Trigger Condition
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setBuyBelow(true)}
                  className={`inline-flex items-center justify-center gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition ${
                    buyBelow
                      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                      : "border-slate-700 bg-slate-900 text-slate-400"
                  }`}
                >
                  <TrendingDown className="h-3.5 w-3.5" />
                  Price &lt;= Trigger
                </button>
                <button
                  type="button"
                  onClick={() => setBuyBelow(false)}
                  className={`inline-flex items-center justify-center gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition ${
                    !buyBelow
                      ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-200"
                      : "border-slate-700 bg-slate-900 text-slate-400"
                  }`}
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                  Price &gt;= Trigger
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                Order Expiry Window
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
            <div className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {orderError}
            </div>
          )}

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 shadow-glow-cyan hover:brightness-110 disabled:opacity-50 transition"
            >
              <Lock className="h-3.5 w-3.5" />
              {busyAction === "dark-create"
                ? "Encrypting Trigger Price..."
                : "Seal & Create Dark Order"}
            </button>
          </div>
        </form>

        {/* Active Dark Orders + Live Oracle Execution Simulator */}
        <div className="vault-card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white">
                Encrypted Dark Order Book ({darkOrders.length})
              </h3>
              <p className="text-[11px] text-slate-400">
                Simulate a public BNB oracle price tick to watch FHE fill (`4`) vs branchless skip (`5`)
              </p>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-slate-700/80 bg-[#070A10] px-3 py-1.5">
              <span className="text-[11px] text-slate-400">Oracle BNB Price:</span>
              <span className="font-mono text-xs font-bold text-cyan-300">${oraclePrice}</span>
              <input
                type="range"
                min={540}
                max={640}
                step={5}
                value={oraclePrice}
                onChange={(e) => setOraclePrice(Number(e.target.value))}
                className="w-24 accent-cyan-400"
              />
            </div>
          </div>

          {lastExecMsg && (
            <div className="mb-3 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-100">
              {lastExecMsg}
            </div>
          )}

          <div className="space-y-2.5">
            {darkOrders.map((order) => (
              <div
                key={order.id}
                className="rounded-xl border border-slate-800 bg-[#070A10]/90 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-white">
                      Order #{order.id}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                        order.status === "ACTIVE"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : order.status === "FILLED"
                            ? "bg-cyan-500/15 text-cyan-300"
                            : "bg-slate-800 text-slate-400"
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
                        className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50 transition"
                      >
                        <Play className="h-3 w-3" />
                        Execute @ ${oraclePrice}
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => cancelDarkOrder(order.id)}
                        className="rounded-lg border border-slate-700 bg-slate-900 p-1 text-slate-400 hover:border-red-500/40 hover:text-red-300 transition"
                        title="Cancel Dark Order"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-800/80 bg-[#0B1019] p-2.5">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500">
                      BscScan Public View (Sealed)
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-slate-400">
                      triggerHandle: {truncateHandle(order.triggerPriceHandle, 12, 8)}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400">
                      amountHandle: {truncateHandle(order.amountHandle, 12, 8)}
                    </div>
                  </div>

                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.04] p-2.5">
                    <div className="text-[10px] uppercase tracking-wider text-emerald-400/80">
                      Owner Private Terms
                    </div>
                    <div className="mt-1 font-mono text-xs font-bold text-white">
                      {formatUsd6(order.amount)} cUSDC{" "}
                      <span className="text-cyan-300">
                        {order.buyWhenPriceAtOrBelow ? "when BNB <=" : "when BNB >="} $
                        {order.triggerPrice}
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-slate-400">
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
      <div className="space-y-5 lg:col-span-5">
        <form onSubmit={handleGrantAuditor} className="vault-card p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                <UserCheck className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">
                  Selective Auditor Disclosure (<code className="font-mono text-emerald-300">FHE.allow</code>)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Grant time-bounded compliance decryption without exposing vault balance
                </p>
              </div>
            </div>
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
              {activeAuditorCount} Active
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                Compliance Auditor EVM Address
              </label>
              <input
                type="text"
                value={auditorAddr}
                onChange={(e) => setAuditorAddr(e.target.value)}
                className="vault-input font-mono text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-300">
                  Auditor Label
                </label>
                <input
                  type="text"
                  value={auditorLabel}
                  onChange={(e) => setAuditorLabel(e.target.value)}
                  className="vault-input text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-300">
                  TTL Window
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
            <div className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {auditorError}
            </div>
          )}

          <button
            type="submit"
            disabled={busyAction !== null}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50 transition"
          >
            <ShieldCheck className="h-4 w-4" />
            {busyAction === "auditor-grant"
              ? "Granting FHE.allow ACL..."
              : "Grant Scoped Auditor Access"}
          </button>
        </form>

        {/* Active Auditors & "Inspect as Auditor" Live View */}
        <div className="vault-card p-5">
          <h3 className="mb-3 text-sm font-bold text-white">Authorized Compliance Auditors</h3>

          <div className="space-y-2.5">
            {auditors.map((aud) => (
              <div
                key={aud.address}
                className="rounded-xl border border-slate-800 bg-[#070A10] p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-white">{aud.label}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[9px] font-bold ${
                          aud.active
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-red-500/15 text-red-300"
                        }`}
                      >
                        {aud.active ? "ACL ACTIVE" : "REVOKED"}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                      {truncateAddress(aud.address, 10, 6)}
                    </div>
                    <div className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-slate-500">
                      <Clock className="h-3 w-3" />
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
                        className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/25 transition"
                      >
                        <Eye className="h-3 w-3" />
                        {inspectingAuditor === aud.address ? "Hide View" : "Inspect as Auditor"}
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => revokeAuditor(aud.address)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-500/35 bg-red-500/10 px-2.5 py-1 text-[10px] font-semibold text-red-300 hover:bg-red-500/20 transition"
                      >
                        <UserX className="h-3 w-3" />
                        Revoke
                      </button>
                    </div>
                  )}
                </div>

                {/* Inspect as Auditor Scope Proof */}
                {inspectingAuditor === aud.address && aud.active && (
                  <div className="mt-3 rounded-xl border border-cyan-500/30 bg-[#0A111A] p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold text-cyan-200">
                      <span className="inline-flex items-center gap-1.5">
                        <Shield className="h-3.5 w-3.5 text-cyan-400" />
                        Auditor Scoped Decryption Preview
                      </span>
                      <span className="font-mono text-[9px] text-emerald-300">
                        Zero-Leak Compliance
                      </span>
                    </div>

                    <div className="space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between rounded-lg bg-emerald-500/10 px-2.5 py-1.5">
                        <span className="inline-flex items-center gap-1 text-emerald-200">
                          <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                          spentToday
                        </span>
                        <span className="font-mono font-bold text-white">
                          ${formatUsd6(spentToday)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between rounded-lg bg-emerald-500/10 px-2.5 py-1.5">
                        <span className="inline-flex items-center gap-1 text-emerald-200">
                          <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                          lastStatus
                        </span>
                        <span className="font-mono font-bold text-emerald-300">
                          {statusMeta.code} · {statusMeta.constant}
                        </span>
                      </div>

                      <div className="flex items-center justify-between rounded-lg bg-emerald-500/10 px-2.5 py-1.5">
                        <span className="inline-flex items-center gap-1 text-emerald-200">
                          <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                          lastAttemptedAmount
                        </span>
                        <span className="font-mono font-bold text-white">
                          {formatUsd6(lastAttemptedAmount)} cUSDC
                        </span>
                      </div>

                      <div className="flex items-center justify-between rounded-lg border border-red-500/20 bg-red-500/[0.06] px-2.5 py-1.5">
                        <span className="inline-flex items-center gap-1 text-slate-400">
                          <EyeOff className="h-3 w-3 text-red-400" />
                          Total cUSDC Balance &amp; Policy Caps
                        </span>
                        <span className="font-mono text-[10px] font-bold text-red-300">
                          ACL DENIED (SEALED)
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
