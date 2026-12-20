import { createConfig, fallback, http } from "wagmi";
import { bscTestnet } from "wagmi/chains";
import { injected, walletConnect } from "wagmi/connectors";
import { BSC_TESTNET_RPC_FALLBACK, BSC_TESTNET_RPC_PRIMARY } from "./constants";

const rawWcProjectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID?.trim() ?? "";
export const WALLETCONNECT_ENABLED = /^[a-f0-9]{32}$/i.test(rawWcProjectId);

const baseConnectors = [injected()];

const connectors = WALLETCONNECT_ENABLED
  ? [
      walletConnect({
        projectId: rawWcProjectId,
        showQrModal: true,
        qrModalOptions: {
          themeMode: "dark",
          themeVariables: {
            "--wcm-accent-color": "#DFC496",
            "--wcm-background-color": "#0A0A0C",
            "--wcm-z-index": "9999",
          },
        },
        metadata: {
          name: "CipherVault",
          description:
            "FHE-Encrypted ERC-7984 AI Spend Governor & Pre-Trade Security Firewall on BNB Smart Chain Testnet",
          url: "https://ciphervault-fhe.vercel.app",
          icons: [],
        },
      }),
      ...baseConnectors,
    ]
  : baseConnectors;

export const wagmiConfig = createConfig({
  chains: [bscTestnet],
  multiInjectedProviderDiscovery: true,
  connectors,
  transports: {
    [bscTestnet.id]: fallback([
      http(BSC_TESTNET_RPC_PRIMARY),
      http(BSC_TESTNET_RPC_FALLBACK),
    ]),
  },
});
