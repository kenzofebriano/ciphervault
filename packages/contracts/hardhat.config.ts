import * as dotenv from "dotenv";
dotenv.config();

const isBscTestnetRun =
  process.env.HARDHAT_NETWORK === "bscTestnet" ||
  process.argv.includes("bscTestnet");

if (!isBscTestnetRun) {
  require("@fhevm/hardhat-plugin");
}
import "@nomicfoundation/hardhat-ethers";
import "@nomicfoundation/hardhat-chai-matchers";
import "@nomicfoundation/hardhat-network-helpers";
import { HardhatUserConfig } from "hardhat/config";

const ZERO_PK =
  "0x0000000000000000000000000000000000000000000000000000000000000000";

const deployerPk = process.env.DEPLOYER_PRIVATE_KEY;
const bscAccounts =
  deployerPk && deployerPk !== ZERO_PK && deployerPk.length >= 64
    ? [deployerPk]
    : [];

const config: HardhatUserConfig = {
  defaultNetwork: "hardhat",
  solidity: {
    version: "0.8.27",
    settings: {
      metadata: {
        bytecodeHash: "none",
      },
      optimizer: {
        enabled: true,
        runs: 800,
      },
      viaIR: true,
      evmVersion: "cancun",
    },
  },
  networks: {
    hardhat: {
      chainId: 31337,
    },
    localhost: {
      chainId: 31337,
      url: "http://127.0.0.1:8545",
    },
    bscTestnet: {
      chainId: 97,
      url:
        process.env.BSC_TESTNET_RPC_URL ||
        "https://bsc-testnet-rpc.publicnode.com",
      accounts: bscAccounts,
    },
  },
  paths: {
    sources: "./contracts",
    tests: "./test",
    cache: "./cache",
    artifacts: "./artifacts",
  },
  mocha: {
    timeout: 120000,
  },
};

export default config;
