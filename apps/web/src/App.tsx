import React, { useState } from "react";
import { Bot, ExternalLink, Flame, Lock, Shield } from "lucide-react";
import { Header } from "./components/Header";
import { HeroBanner } from "./components/HeroBanner";
import { SplitScreenCipherView } from "./components/SplitScreenCipherView";
import { VaultPolicyTab } from "./components/VaultPolicyTab";
import { AgentFirewallTab } from "./components/AgentFirewallTab";
import { DarkOrdersAuditorTab } from "./components/DarkOrdersAuditorTab";
import { RedTeamLabTab } from "./components/RedTeamLabTab";
import { BSCSCAN_TESTNET_URL, OFFICIAL_ZAMA_BSC_TESTNET, truncateAddress } from "./lib/constants";

type WorkspaceTab = "vault" | "agent" | "dark-auditor" | "redteam";

const TABS: Array<{
  id: WorkspaceTab;
  label: string;
  badge?: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: "vault", label: "Vault & FHE Policy", icon: Shield },
  { id: "agent", label: "AI Agent & Security Firewall", icon: Bot },
  { id: "dark-auditor", label: "Dark Orders & Auditor", icon: Lock },
  { id: "redteam", label: "Red-Team Attack Lab", badge: "4 Vectors", icon: Flame },
];

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("vault");

  return (
    <div className="flex min-h-screen flex-col text-slate-100">
      <Header />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        <HeroBanner onOpenRedTeam={() => setActiveTab("redteam")} />

        {/* Always-visible Split-Screen BscScan vs Owner Decrypted View */}
        <SplitScreenCipherView />

        {/* 4 Interactive Workspace Tabs */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800/90 bg-[#0A0E16]/90 p-1.5">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition sm:flex-none ${
                    isActive
                      ? tab.id === "redteam"
                        ? "bg-gradient-to-r from-red-500/25 to-amber-500/20 text-red-200 ring-1 ring-red-500/50 shadow-glow-crimson"
                        : "bg-gradient-to-r from-emerald-500/20 to-cyan-500/15 text-emerald-200 ring-1 ring-emerald-500/40 shadow-glow-emerald"
                      : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${
                      isActive
                        ? tab.id === "redteam"
                          ? "text-red-400"
                          : "text-emerald-400"
                        : "text-slate-500"
                    }`}
                  />
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 font-mono text-[9px] uppercase ${
                        isActive
                          ? "bg-red-500/30 text-red-200"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div>
            {activeTab === "vault" && <VaultPolicyTab />}
            {activeTab === "agent" && <AgentFirewallTab />}
            {activeTab === "dark-auditor" && <DarkOrdersAuditorTab />}
            {activeTab === "redteam" && <RedTeamLabTab />}
          </div>
        </section>
      </main>

      {/* Footer with Official Zama BSC Testnet Contract References */}
      <footer className="mt-8 border-t border-slate-800/80 bg-[#05070B]/90">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-4 py-4 text-[11px] text-slate-400 sm:flex-row sm:items-center sm:px-6">
          <div>
            <strong className="text-slate-200">CipherVault</strong> — Zama Confidential Onchain Finance × BNB Smart Chain Testnet (Chain ID 97)
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[10px]">
            <a
              href={`${BSCSCAN_TESTNET_URL}/address/${OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-emerald-300 transition"
            >
              cUSDCMock: {truncateAddress(OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock)}
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={`${BSCSCAN_TESTNET_URL}/address/${OFFICIAL_ZAMA_BSC_TESTNET.acl}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-cyan-300 transition"
            >
              ACL: {truncateAddress(OFFICIAL_ZAMA_BSC_TESTNET.acl)}
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={`${BSCSCAN_TESTNET_URL}/address/${OFFICIAL_ZAMA_BSC_TESTNET.kmsVerifier}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-cyan-300 transition"
            >
              KMSVerifier: {truncateAddress(OFFICIAL_ZAMA_BSC_TESTNET.kmsVerifier)}
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
