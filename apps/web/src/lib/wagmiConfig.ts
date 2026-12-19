import { createConfig, fallback, http } from "wagmi";
import { bscTestnet } from "wagmi/chains";
import { injected } from "wagmi/connectors";
import { BSC_TESTNET_RPC_FALLBACK, BSC_TESTNET_RPC_PRIMARY } from "./constants";

export const wagmiConfig = createConfig({
  chains: [bscTestnet],
  connectors: [injected()],
  transports: {
    [bscTestnet.id]: fallback([
      http(BSC_TESTNET_RPC_PRIMARY),
      http(BSC_TESTNET_RPC_FALLBACK),
    ]),
  },
});
