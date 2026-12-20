import React, { useCallback, useEffect, useRef, useState } from "react";
import { Bot, ExternalLink, Flame, Lock, Shield, type LucideIcon } from "lucide-react";
import { Header } from "./components/Header";
import { HeroBanner } from "./components/HeroBanner";
import { SplitScreenCipherView } from "./components/SplitScreenCipherView";
import { VaultPolicyTab } from "./components/VaultPolicyTab";
import { AgentFirewallTab } from "./components/AgentFirewallTab";
import { DarkOrdersAuditorTab } from "./components/DarkOrdersAuditorTab";
import { RedTeamLabTab } from "./components/RedTeamLabTab";
import { PitchDeckView, type PitchJumpTarget } from "./components/PitchDeckView";
import {
  BSCSCAN_TESTNET_URL,
  DEFAULT_GOVERNOR_ADDRESS,
  OFFICIAL_ZAMA_BSC_TESTNET,
  truncateAddress,
} from "./lib/constants";

type WorkspaceTab = "vault" | "agent" | "dark-auditor" | "redteam";

const TABS: Array<{
  id: WorkspaceTab;
  label: string;
  badge?: string;
  icon: LucideIcon;
}> = [
  { id: "vault", label: "Vault & FHE Policy", icon: Shield },
  { id: "agent", label: "AI Agent & Firewall", icon: Bot },
  { id: "dark-auditor", label: "Dark Orders & Auditor", icon: Lock },
  { id: "redteam", label: "Red-Team Audit Lab", badge: "4", icon: Flame },
];

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("vault");
  const [showPitchDeck, setShowPitchDeck] = useState<boolean>(
    () => typeof window !== "undefined" && window.location.hash === "#pitch"
  );
  const splitViewRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLElement>(null);

  const openPitchDeck = useCallback(() => {
    setShowPitchDeck(true);
    if (typeof window !== "undefined" && window.location.hash !== "#pitch") {
      window.history.replaceState(null, "", "#pitch");
    }
  }, []);

  const closePitchDeck = useCallback(() => {
    setShowPitchDeck(false);
    if (typeof window !== "undefined" && window.location.hash === "#pitch") {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  useEffect(() => {
    const syncHash = () => {
      setShowPitchDeck(window.location.hash === "#pitch");
    };
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const handleJumpFromPitch = useCallback(
    (target: PitchJumpTarget) => {
      closePitchDeck();
      if (target === "split-view") {
        setActiveTab("vault");
        setTimeout(() => {
          splitViewRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 60);
        return;
      }
      setActiveTab(target);
      setTimeout(() => {
        workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    },
    [closePitchDeck]
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#0A0A0C] text-[#F5F5F7]">
      <Header onOpenPitchDeck={openPitchDeck} />

      {showPitchDeck && (
        <PitchDeckView onClose={closePitchDeck} onJumpToLive={handleJumpFromPitch} />
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-8 sm:px-6 sm:py-10">
        <div className="animate-luxury-enter">
          <HeroBanner onOpenRedTeam={() => setActiveTab("redteam")} />
        </div>

        {/* Signature Experience Moment: Public BscScan Handles vs Owner EIP-712 Decrypted State */}
        <div
          ref={splitViewRef}
          className="animate-luxury-enter"
          style={{ animationDelay: "75ms" }}
        >
          <SplitScreenCipherView />
        </div>

        {/* 4 Interactive Workspace Tabs — Serene Pearl-White Segmented Pill Navigation */}
        <section
          ref={workspaceRef}
          className="animate-luxury-enter space-y-6"
          style={{ animationDelay: "150ms" }}
        >
          <nav
            aria-label="Vault workspaces"
            className="inline-flex w-full flex-wrap items-center gap-1 rounded-full border border-white/[0.08] bg-[#111114] p-1 sm:w-auto"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`luxury-btn inline-flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-medium sm:flex-none ${
                    isActive
                      ? "bg-[#F4F4F5] text-[#0A0A0C] shadow-sm"
                      : "text-zinc-400 hover:bg-[#17171B] hover:text-[#F5F5F7]"
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${
                      isActive ? "text-[#0A0A0C]" : "text-zinc-400"
                    }`}
                    strokeWidth={1.6}
                  />
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums ${
                        isActive
                          ? "bg-[#0A0A0C]/10 text-[#0A0A0C]"
                          : "bg-white/[0.06] text-zinc-400"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Silk blur-to-crisp tab panel transition */}
          <div key={activeTab} className="animate-luxury-enter">
            {activeTab === "vault" && <VaultPolicyTab />}
            {activeTab === "agent" && <AgentFirewallTab />}
            {activeTab === "dark-auditor" && <DarkOrdersAuditorTab />}
            {activeTab === "redteam" && <RedTeamLabTab />}
          </div>
        </section>
      </main>

      {/* Quiet Institutional Footer */}
      <footer className="mt-12 border-t border-white/[0.065] bg-[#0A0A0C]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-4 py-5 text-xs text-zinc-400 sm:flex-row sm:items-center sm:px-6">
          <div>
            <span className="font-medium text-[#F5F5F7]">CipherVault</span> — Zama Confidential Onchain Finance · BNB Smart Chain Testnet (Chain 97)
          </div>
          <div className="flex flex-wrap items-center gap-5 font-mono text-[11px]">
            <a
              href={`${BSCSCAN_TESTNET_URL}/address/${DEFAULT_GOVERNOR_ADDRESS}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#DFC496] hover:underline"
            >
              Governor {truncateAddress(DEFAULT_GOVERNOR_ADDRESS)}
              <ExternalLink className="h-3 w-3" strokeWidth={1.6} />
            </a>
            <a
              href={`${BSCSCAN_TESTNET_URL}/address/${OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-zinc-200 transition-colors duration-200 ease-quart"
            >
              cUSDCMock {truncateAddress(OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock)}
              <ExternalLink className="h-3 w-3" strokeWidth={1.6} />
            </a>
            <a
              href={`${BSCSCAN_TESTNET_URL}/address/${OFFICIAL_ZAMA_BSC_TESTNET.acl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-zinc-200 transition-colors duration-200 ease-quart"
            >
              ACL {truncateAddress(OFFICIAL_ZAMA_BSC_TESTNET.acl)}
              <ExternalLink className="h-3 w-3" strokeWidth={1.6} />
            </a>
            <a
              href={`${BSCSCAN_TESTNET_URL}/address/${OFFICIAL_ZAMA_BSC_TESTNET.kmsVerifier}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-zinc-200 transition-colors duration-200 ease-quart"
            >
              KMSVerifier {truncateAddress(OFFICIAL_ZAMA_BSC_TESTNET.kmsVerifier)}
              <ExternalLink className="h-3 w-3" strokeWidth={1.6} />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
