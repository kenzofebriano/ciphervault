import React from "react";
import {
  AlertTriangle,
  Cpu,
  LogOut,
  Presentation,
  Radio,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { BSC_TESTNET_CHAIN_ID, truncateAddress } from "../lib/constants";
import { useVault } from "../context/VaultContext";

interface HeaderProps {
  onOpenPitchDeck: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenPitchDeck }) => {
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
    <header className="pure-hud-header sticky top-0 z-40">
      <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Brand Lockup */}
        <div className="flex items-center gap-3">
          <div className="relative flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#DFC496]/30 bg-[#121110]">
            <svg
              viewBox="0 0 32 32"
              className="h-5 w-5 text-[#DFC496]"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M16 3L27 7.5V15.5C27 22.2 22.3 27.6 16 29.5C9.7 27.6 5 22.2 5 15.5V7.5L16 3Z"
                stroke="currentColor"
                strokeWidth="1.6"
                fill="rgba(223,196,150,0.08)"
              />
              <rect
                x="12"
                y="14"
                width="8"
                height="7"
                rx="1.5"
                stroke="#F5F5F7"
                strokeWidth="1.5"
              />
              <path
                d="M13.5 14V11.8C13.5 10.4 14.6 9.3 16 9.3C17.4 9.3 18.5 10.4 18.5 11.8V14"
                stroke="#F5F5F7"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
            {frozen && (
              <span
                title="Emergency freeze active"
                className="luxury-pulse-dot absolute -right-1 -top-1 text-rose-400"
              />
            )}
          </div>

          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-[15px] font-semibold tracking-[-0.015em] text-[#F5F5F7]">
                CipherVault
              </span>
              <span className="hidden items-center gap-1.5 rounded-full border border-[#DFC496]/28 bg-[#DFC496]/[0.08] px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#DFC496] sm:inline-flex">
                <span className="pure-signal-bars pure-signal-champagne" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                ERC-7984
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-zinc-400">
              <span className="inline-flex items-center gap-2">
                <span className="luxury-pulse-dot text-[#DFC496]" aria-hidden="true" />
                <span>BSC Testnet (Chain 97)</span>
              </span>
              <span className="hidden text-zinc-600 md:inline">·</span>
              <span className="hidden items-center gap-1.5 text-[11px] text-zinc-300 md:inline-flex">
                <Cpu className="h-3 w-3 text-[#DFC496]" strokeWidth={1.6} />
                {agentConnection === "live-agent"
                  ? "Agent Live (:4000)"
                  : "Standalone Firewall"}
              </span>
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Interactive Pitch Deck Trigger (#pitch) */}
          <button
            type="button"
            onClick={onOpenPitchDeck}
            className="luxury-btn inline-flex items-center gap-1.5 rounded-full border border-[#DFC496]/28 bg-[#DFC496]/[0.08] px-3.5 py-2 text-xs font-medium text-[#DFC496] hover:bg-[#DFC496]/[0.15]"
          >
            <Presentation className="h-3.5 w-3.5" strokeWidth={1.6} />
            <span>Pitch Deck</span>
          </button>

          {/* Serene Segmented Mode Switch */}
          <div className="inline-flex rounded-full border border-white/[0.08] bg-[#111114] p-1 text-xs">
            <button
              type="button"
              onClick={() => setMode("sandbox")}
              className={`luxury-btn inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium ${
                mode === "sandbox"
                  ? "bg-[#F4F4F5] text-[#0A0A0C] shadow-sm"
                  : "text-zinc-400 hover:text-[#F5F5F7]"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.6} />
              <span>Judge Sandbox</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("live")}
              className={`luxury-btn inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium ${
                mode === "live"
                  ? "bg-[#F4F4F5] text-[#0A0A0C] shadow-sm"
                  : "text-zinc-400 hover:text-[#F5F5F7]"
              }`}
            >
              <Radio className="h-3.5 w-3.5" strokeWidth={1.6} />
              <span>Live BSC Testnet</span>
            </button>
          </div>

          {/* Wallet Connect / Chain Switch */}
          {wrongChain ? (
            <button
              type="button"
              disabled={isSwitching}
              onClick={() => switchChain({ chainId: BSC_TESTNET_CHAIN_ID })}
              className="luxury-btn inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-500/[0.08] px-3.5 py-2 text-xs font-medium text-amber-200/90 hover:bg-amber-500/[0.15]"
            >
              <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.6} />
              {isSwitching ? "Switching..." : "Switch to BSC Testnet"}
            </button>
          ) : isConnected && address ? (
            <div className="flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#111114] px-3 py-1.5 text-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300/90" strokeWidth={1.6} />
              <span className="font-mono font-medium text-zinc-200">
                {truncateAddress(address)}
              </span>
              <button
                type="button"
                onClick={() => disconnect()}
                title="Disconnect wallet"
                className="ml-1 rounded-full p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-white transition-[color,background-color] duration-200 ease-quart"
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.6} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={isPending}
              onClick={handleConnect}
              className="luxury-btn inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#111114] px-4 py-2 text-xs font-medium text-[#F5F5F7] hover:border-[#DFC496]/35 hover:bg-[#17171B]"
            >
              <Wallet className="h-3.5 w-3.5 text-[#DFC496]" strokeWidth={1.6} />
              {isPending ? "Connecting..." : "Connect Wallet"}
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
