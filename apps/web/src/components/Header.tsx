import React from "react";
import {
  AlertTriangle,
  Cpu,
  LogOut,
  Radio,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { BSC_TESTNET_CHAIN_ID, truncateAddress } from "../lib/constants";
import { useVault } from "../context/VaultContext";

export const Header: React.FC = () => {
  const { mode, setMode, agentConnection, frozen } = useVault();
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: isSwitching } = useSwitchChain();

  const wrongChain = isConnected && chainId !== BSC_TESTNET_CHAIN_ID;

  const handleConnect = () => {
    const injectedConnector = connectors[0];
    if (injectedConnector) {
      connect({ connector: injectedConnector });
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#07090E]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/40 bg-gradient-to-br from-emerald-500/20 via-cyan-500/10 to-slate-900 shadow-glow-emerald">
            <svg
              viewBox="0 0 32 32"
              className="h-6 w-6 text-emerald-400"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M16 3L27 7.5V15.5C27 22.2 22.3 27.6 16 29.5C9.7 27.6 5 22.2 5 15.5V7.5L16 3Z"
                stroke="currentColor"
                strokeWidth="2"
                fill="rgba(16,185,129,0.12)"
              />
              <rect
                x="12"
                y="14"
                width="8"
                height="7"
                rx="1.5"
                stroke="#06B6D4"
                strokeWidth="1.8"
              />
              <path
                d="M13.5 14V11.8C13.5 10.4 14.6 9.3 16 9.3C17.4 9.3 18.5 10.4 18.5 11.8V14"
                stroke="#06B6D4"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
            {frozen && (
              <span className="absolute -right-1 -top-1 flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-red-500" />
              </span>
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-extrabold tracking-tight text-white">
                CIPHER<span className="text-emerald-400">VAULT</span>
              </span>
              <span className="hidden rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-300 sm:inline-block">
                ERC-7984 FHE
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Zama FHE × BNB Smart Chain Testnet (Chain 97)
              </span>
              <span className="hidden text-slate-600 md:inline">•</span>
              <span className="hidden items-center gap-1 font-mono text-[10px] md:inline-flex">
                <Cpu className="h-3 w-3 text-cyan-400" />
                {agentConnection === "live-agent"
                  ? "Agent API Live (:4000)"
                  : "Standalone Firewall Engine"}
              </span>
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Sandbox vs Live BSC Testnet Switcher */}
          <div className="inline-flex rounded-xl border border-slate-700/80 bg-[#0B1019] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMode("sandbox")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition ${
                mode === "sandbox"
                  ? "bg-emerald-500/20 text-emerald-300 shadow-sm ring-1 ring-emerald-500/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Judge Sandbox</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("live")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition ${
                mode === "live"
                  ? "bg-cyan-500/20 text-cyan-300 shadow-sm ring-1 ring-cyan-500/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              <span>Live BSC Testnet</span>
            </button>
          </div>

          {/* Wallet Connect / Chain Switch */}
          {wrongChain ? (
            <button
              type="button"
              disabled={isSwitching}
              onClick={() => switchChain({ chainId: BSC_TESTNET_CHAIN_ID })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/50 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 transition"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {isSwitching ? "Switching..." : "Switch to BSC Testnet (97)"}
            </button>
          ) : isConnected && address ? (
            <div className="flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span className="font-mono font-medium text-emerald-200">
                {truncateAddress(address)}
              </span>
              <button
                type="button"
                onClick={() => disconnect()}
                title="Disconnect wallet"
                className="ml-1 rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={isPending}
              onClick={handleConnect}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-xs font-semibold text-slate-100 hover:border-emerald-500/50 hover:bg-slate-800 transition"
            >
              <Wallet className="h-3.5 w-3.5 text-emerald-400" />
              {isPending ? "Connecting..." : "Connect Wallet"}
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
