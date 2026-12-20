import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Cpu,
  ExternalLink,
  LogOut,
  Presentation,
  QrCode,
  Radio,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from "lucide-react";
import { Connector, useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { BSC_TESTNET_CHAIN_ID, truncateAddress } from "../lib/constants";
import { WALLETCONNECT_ENABLED } from "../lib/wagmiConfig";
import { useVault } from "../context/VaultContext";

interface WalletNotice {
  kind: "no-wallet" | "error";
  title: string;
  detail: string;
}

function isSafeIconSrc(icon?: string): boolean {
  if (!icon) return false;
  return icon.startsWith("data:image/") || icon.startsWith("https://");
}

function mapConnectError(err: Error): WalletNotice {
  const raw = `${err.name} ${err.message}`.toLowerCase();
  const code = (err as Error & { code?: number }).code;

  if (code === 4001 || raw.includes("user rejected") || raw.includes("userrejected")) {
    return {
      kind: "error",
      title: "Connection cancelled",
      detail: "You dismissed the wallet prompt. Click Connect Wallet whenever you're ready.",
    };
  }
  if (code === -32002 || raw.includes("already pending")) {
    return {
      kind: "error",
      title: "Wallet prompt already open",
      detail: "Open your wallet extension icon in the browser toolbar to approve the pending request.",
    };
  }
  if (raw.includes("providernotfound") || raw.includes("provider not found")) {
    return {
      kind: "no-wallet",
      title: "No browser wallet detected",
      detail:
        "Open CipherVault in Chrome, Brave, or Edge with MetaMask, Rabby, or Trust Wallet — or continue exploring in Judge Sandbox mode.",
    };
  }
  return {
    kind: "error",
    title: "Wallet connection failed",
    detail: err.message.slice(0, 140) || "Please unlock your wallet extension and try again.",
  };
}

interface HeaderProps {
  onOpenPitchDeck: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenPitchDeck }) => {
  const { mode, setMode, agentConnection, frozen } = useVault();
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending } = useConnect({
    mutation: {
      onSuccess: () => {
        setShowWalletPicker(false);
        setWalletNotice(null);
      },
      onError: (err) => {
        setShowWalletPicker(false);
        setWalletNotice(mapConnectError(err));
      },
    },
  });
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: isSwitching } = useSwitchChain();

  const [showWalletPicker, setShowWalletPicker] = useState(false);
  const [walletNotice, setWalletNotice] = useState<WalletNotice | null>(null);
  const walletMenuRef = useRef<HTMLDivElement>(null);

  const wrongChain = isConnected && chainId !== BSC_TESTNET_CHAIN_ID;

  const walletConnectConnector = useMemo(
    () => connectors.find((c) => c.id === "walletConnect"),
    [connectors]
  );

  const discoveredWallets = useMemo(() => {
    const eip6963 = connectors.filter(
      (c) => c.type === "injected" && c.id !== "injected"
    );
    return eip6963;
  }, [connectors]);

  const fallbackInjectedConnector = useMemo(
    () => connectors.find((c) => c.id === "injected"),
    [connectors]
  );

  const hasWindowEthereum =
    typeof window !== "undefined" &&
    Boolean((window as { ethereum?: unknown }).ethereum);

  useEffect(() => {
    if (isConnected) {
      setShowWalletPicker(false);
      setWalletNotice(null);
    }
  }, [isConnected]);

  useEffect(() => {
    if (!showWalletPicker && !walletNotice) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (walletMenuRef.current && !walletMenuRef.current.contains(event.target as Node)) {
        setShowWalletPicker(false);
        setWalletNotice(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowWalletPicker(false);
        setWalletNotice(null);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showWalletPicker, walletNotice]);

  const connectWith = (connector: Connector) => {
    setShowWalletPicker(false);
    setWalletNotice(null);
    connect({ connector });
  };

  const handleConnect = () => {
    setWalletNotice(null);

    if (WALLETCONNECT_ENABLED && walletConnectConnector) {
      setShowWalletPicker((prev) => !prev);
      return;
    }

    if (discoveredWallets.length > 1) {
      setShowWalletPicker((prev) => !prev);
      return;
    }

    if (discoveredWallets.length === 1) {
      connectWith(discoveredWallets[0]);
      return;
    }

    if (!hasWindowEthereum) {
      setShowWalletPicker(false);
      setWalletNotice({
        kind: "no-wallet",
        title: "No browser wallet detected",
        detail:
          "Open CipherVault in Chrome, Brave, or Edge with MetaMask, Rabby, or Trust Wallet — or continue exploring in Judge Sandbox mode.",
      });
      return;
    }

    if (fallbackInjectedConnector) {
      connectWith(fallbackInjectedConnector);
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
            <div ref={walletMenuRef} className="relative">
              <button
                type="button"
                disabled={isPending}
                aria-expanded={showWalletPicker || Boolean(walletNotice)}
                onClick={handleConnect}
                className="luxury-btn inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#111114] px-4 py-2 text-xs font-medium text-[#F5F5F7] hover:border-[#DFC496]/35 hover:bg-[#17171B] disabled:opacity-60"
              >
                <Wallet className="h-3.5 w-3.5 text-[#DFC496]" strokeWidth={1.6} />
                {isPending ? "Connecting..." : "Connect Wallet"}
              </button>

              {showWalletPicker && (
                <div
                  role="menu"
                  aria-label="Connect wallet options"
                  className="absolute right-0 top-[calc(100%+10px)] z-50 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-white/[0.1] bg-[#111114]/95 p-2 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] backdrop-blur-xl"
                >
                  <div className="flex items-center justify-between px-2.5 py-1.5">
                    <span className="text-[11px] font-medium text-zinc-400">
                      Connect wallet
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowWalletPicker(false)}
                      aria-label="Close wallet selector"
                      className="rounded-md p-0.5 text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {WALLETCONNECT_ENABLED && walletConnectConnector && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => connectWith(walletConnectConnector)}
                      className="mt-1 flex w-full items-center gap-3 rounded-xl border border-[#DFC496]/25 bg-[#DFC496]/[0.07] px-3 py-2.5 text-left transition-colors hover:border-[#DFC496]/45 hover:bg-[#DFC496]/[0.13]"
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#DFC496]/15 text-[#DFC496]">
                        <QrCode className="h-4 w-4" strokeWidth={1.7} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#F5F5F7]">
                          Scan QR (Mobile Wallet)
                        </div>
                        <div className="truncate text-[10px] text-zinc-400">
                          MetaMask, Trust, Binance, Rabby, OKX
                        </div>
                      </div>
                    </button>
                  )}

                  {(discoveredWallets.length > 0 || (hasWindowEthereum && fallbackInjectedConnector)) && (
                    <div className="mt-2 border-t border-white/[0.07] pt-2">
                      <div className="px-2.5 pb-1 text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-500">
                        Browser extension
                      </div>
                      <div className="space-y-1">
                        {discoveredWallets.map((wallet) => (
                          <button
                            key={wallet.uid}
                            type="button"
                            role="menuitem"
                            onClick={() => connectWith(wallet)}
                            className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[#F5F5F7] transition-colors hover:bg-white/[0.06]"
                          >
                            {isSafeIconSrc(wallet.icon) ? (
                              <img
                                src={wallet.icon}
                                alt=""
                                className="h-5 w-5 rounded-md object-contain"
                              />
                            ) : (
                              <Wallet className="h-4 w-4 text-[#DFC496]" strokeWidth={1.6} />
                            )}
                            <span className="truncate">{wallet.name}</span>
                          </button>
                        ))}

                        {discoveredWallets.length === 0 &&
                          hasWindowEthereum &&
                          fallbackInjectedConnector && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => connectWith(fallbackInjectedConnector)}
                              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[#F5F5F7] transition-colors hover:bg-white/[0.06]"
                            >
                              <Wallet className="h-4 w-4 text-[#DFC496]" strokeWidth={1.6} />
                              <span>Browser Wallet</span>
                            </button>
                          )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {walletNotice && (
                <div
                  role="alert"
                  className="absolute right-0 top-[calc(100%+10px)] z-50 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#DFC496]/28 bg-[#111114]/95 p-3.5 text-left shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] backdrop-blur-xl"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F5F7]">
                      <AlertTriangle
                        className={`h-3.5 w-3.5 shrink-0 ${
                          walletNotice.kind === "no-wallet"
                            ? "text-[#DFC496]"
                            : "text-amber-300"
                        }`}
                        strokeWidth={1.7}
                      />
                      <span>{walletNotice.title}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWalletNotice(null)}
                      aria-label="Dismiss wallet notice"
                      className="rounded-md p-0.5 text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
                    {walletNotice.detail}
                  </p>
                  {walletNotice.kind === "no-wallet" && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setMode("sandbox");
                          setWalletNotice(null);
                        }}
                        className="luxury-btn rounded-full bg-[#F4F4F5] px-3 py-1 text-[11px] font-medium text-[#0A0A0C] hover:bg-white"
                      >
                        Use Judge Sandbox
                      </button>
                      <a
                        href="https://metamask.io/download/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-white/[0.12] px-2.5 py-1 text-[11px] text-zinc-300 transition-colors hover:border-[#DFC496]/35 hover:text-[#DFC496]"
                      >
                        Get MetaMask
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
