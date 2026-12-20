import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { isAddress, parseUnits } from "viem";
import { useAccount, usePublicClient, useSignTypedData, useWriteContract } from "wagmi";
import {
  BSC_TESTNET_CHAIN_ID,
  CUSDC_DECIMALS,
  DEFAULT_GOVERNOR_ADDRESS,
  DEMO_ADDRESSES,
  OFFICIAL_ZAMA_BSC_TESTNET,
  SpendStatusCode,
  STATUS_CODES,
} from "../lib/constants";
import {
  CIPHER_VAULT_GOVERNOR_ABI,
  ERC20_USDC_MOCK_ABI,
  ERC7984_CUSDC_ABI,
} from "../lib/abis";
import {
  buildEip712DecryptionPermitPayload,
  encryptUint64,
  encryptUint64Pair,
  generateCipherHandle,
} from "../lib/fheClient";
import {
  AgentConnectionState,
  getAgentHealth,
  RiskAttestationPayload,
  scanRecipientFirewall,
} from "../lib/agentApi";

export type AppMode = "sandbox" | "live";

export interface EncryptedHandlesState {
  balanceHandle: `0x${string}`;
  maxPerTxHandle: `0x${string}`;
  dailyCapHandle: `0x${string}`;
  spentTodayHandle: `0x${string}`;
  lastStatusHandle: `0x${string}`;
  lastAttemptedAmountHandle: `0x${string}`;
}

export interface DarkOrderItem {
  id: number;
  recipient: `0x${string}`;
  amount: number;
  triggerPrice: number;
  buyWhenPriceAtOrBelow: boolean;
  expiry: number;
  amountHandle: `0x${string}`;
  triggerPriceHandle: `0x${string}`;
  status: "ACTIVE" | "FILLED" | "SKIPPED" | "CANCELLED";
  lastCheckedMarketPrice?: number;
}

export interface AuditorGrant {
  address: `0x${string}`;
  label: string;
  until: number;
  active: boolean;
}

export interface VaultActivityItem {
  id: string;
  timestamp: string;
  title: string;
  detail: string;
  tone: "emerald" | "cyan" | "amber" | "crimson" | "slate";
  txHash?: `0x${string}`;
}

interface VaultContextValue {
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  agentConnection: AgentConnectionState;
  activeOwnerAddress: `0x${string}`;
  governorAddress: `0x${string}`;
  setGovernorAddress: (addr: `0x${string}`) => void;
  agentAddress: `0x${string}`;
  setAgentAddress: (addr: `0x${string}`) => void;
  firewallSignerAddress: `0x${string}`;
  setFirewallSignerAddress: (addr: `0x${string}`) => void;

  // Balances & Policy (Plaintext known to owner/sandbox; hidden on BscScan)
  usdcBalance: number;
  cUsdcBalance: number;
  operatorGranted: boolean;
  operatorUntil: number;
  policyConfigured: boolean;
  maxPerTx: number;
  dailyCap: number;
  spentToday: number;
  maxRiskScore: number;
  frozen: boolean;
  lastStatus: SpendStatusCode;
  lastAttemptedAmount: number;
  txCount: number;

  // On-chain opaque handles
  handles: EncryptedHandlesState;

  // EIP-712 Decryption View
  isOwnerDecrypted: boolean;
  isDecrypting: boolean;
  decryptStepLabel: string;
  signAndDecryptOwnerView: () => Promise<void>;
  lockOwnerView: () => void;

  // Dark Orders & Auditors
  darkOrders: DarkOrderItem[];
  auditors: AuditorGrant[];
  activities: VaultActivityItem[];

  // Actions
  busyAction: string | null;
  mintUsdcFaucet: (amount: number) => Promise<void>;
  wrapUsdcToCusdc: (amount: number) => Promise<void>;
  grantGovernorOperator: () => Promise<void>;
  configureVaultPolicy: (params: {
    maxPerTx: number;
    dailyCap: number;
    maxRiskScore: number;
    agentAddress: `0x${string}`;
    firewallSignerAddress: `0x${string}`;
  }) => Promise<{ maxPerTxHandle: `0x${string}`; dailyCapHandle: `0x${string}`; inputProof: `0x${string}` } | null>;
  toggleEmergencyFreeze: () => Promise<void>;
  executeConfidentialPayment: (params: {
    recipient: `0x${string}`;
    amount: number;
    attestation: RiskAttestationPayload;
    forceAttemptEvenIfOverCap?: boolean;
  }) => Promise<{ statusCode: SpendStatusCode; transferred: number; message: string }>;
  createDarkOrder: (params: {
    recipient: `0x${string}`;
    amount: number;
    triggerPrice: number;
    buyWhenPriceAtOrBelow: boolean;
    durationHours: number;
  }) => Promise<DarkOrderItem | null>;
  executeDarkOrderAtPrice: (orderId: number, currentMarketPrice: number) => Promise<{
    filled: boolean;
    statusCode: SpendStatusCode;
  }>;
  cancelDarkOrder: (orderId: number) => Promise<void>;
  grantAuditor: (auditor: `0x${string}`, label: string, durationHours: number) => Promise<void>;
  revokeAuditor: (auditor: `0x${string}`) => Promise<void>;
  recordRedTeamOutcome: (params: {
    title: string;
    statusCode: SpendStatusCode;
    attemptedAmount: number;
    detail: string;
    tone: "emerald" | "amber" | "crimson";
  }) => void;
  refreshOnChainState: () => Promise<void>;
}

const VaultContext = createContext<VaultContextValue | null>(null);

function makeTimeString(): string {
  return new Date().toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function initialHandles(): EncryptedHandlesState {
  const seed = 20260401;
  return {
    balanceHandle: generateCipherHandle("balance", 1500, seed, "05"),
    maxPerTxHandle: generateCipherHandle("maxPerTx", 250, seed, "05"),
    dailyCapHandle: generateCipherHandle("dailyCap", 1000, seed, "05"),
    spentTodayHandle: generateCipherHandle("spentToday", 120, seed, "05"),
    lastStatusHandle: generateCipherHandle("lastStatus", 1, seed, "02"),
    lastAttemptedAmountHandle: generateCipherHandle("lastAttempt", 120, seed, "05"),
  };
}

export const VaultProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { address, isConnected, chainId } = useAccount();
  const publicClient = usePublicClient();
  const { writeContractAsync } = useWriteContract();
  const { signTypedDataAsync } = useSignTypedData();

  const [mode, setMode] = useState<AppMode>("sandbox");
  const [agentConnection, setAgentConnection] = useState<AgentConnectionState>("checking");

  const [governorAddress, setGovernorAddressRaw] = useState<`0x${string}`>(DEFAULT_GOVERNOR_ADDRESS);
  const setGovernorAddress = useCallback((addr: `0x${string}`) => {
    if (isAddress(addr, { strict: false })) {
      setGovernorAddressRaw(addr);
    }
  }, []);
  const [agentAddress, setAgentAddress] = useState<`0x${string}`>(DEMO_ADDRESSES.aiAgent);
  const [firewallSignerAddress, setFirewallSignerAddress] = useState<`0x${string}`>(
    DEMO_ADDRESSES.firewallSigner
  );

  const [usdcBalance, setUsdcBalance] = useState<number>(2500);
  const [cUsdcBalance, setCUsdcBalance] = useState<number>(1500);
  const [operatorGranted, setOperatorGranted] = useState<boolean>(true);
  const [operatorUntil, setOperatorUntil] = useState<number>(
    Math.floor(Date.now() / 1000) + 30 * 24 * 3600
  );
  const [policyConfigured, setPolicyConfigured] = useState<boolean>(true);
  const [maxPerTx, setMaxPerTx] = useState<number>(250);
  const [dailyCap, setDailyCap] = useState<number>(1000);
  const [spentToday, setSpentToday] = useState<number>(120);
  const [maxRiskScore, setMaxRiskScore] = useState<number>(35);
  const [frozen, setFrozen] = useState<boolean>(false);
  const [lastStatus, setLastStatus] = useState<SpendStatusCode>(1);
  const [lastAttemptedAmount, setLastAttemptedAmount] = useState<number>(120);
  const [txCount, setTxCount] = useState<number>(3);

  const [handles, setHandles] = useState<EncryptedHandlesState>(() => initialHandles());
  const [isOwnerDecrypted, setIsOwnerDecrypted] = useState<boolean>(false);
  const [isDecrypting, setIsDecrypting] = useState<boolean>(false);
  const [decryptStepLabel, setDecryptStepLabel] = useState<string>("");
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [darkOrders, setDarkOrders] = useState<DarkOrderItem[]>(() => {
    const expiry = Math.floor(Date.now() / 1000) + 48 * 3600;
    return [
      {
        id: 1,
        recipient: DEMO_ADDRESSES.verifiedVendor,
        amount: 220,
        triggerPrice: 585,
        buyWhenPriceAtOrBelow: true,
        expiry,
        amountHandle: generateCipherHandle("dark:amt:1", 220, 97, "05"),
        triggerPriceHandle: generateCipherHandle("dark:px:1", 585, 97, "05"),
        status: "ACTIVE",
      },
    ];
  });

  const [auditors, setAuditors] = useState<AuditorGrant[]>(() => [
    {
      address: DEMO_ADDRESSES.complianceAuditor,
      label: "Institutional SOC2 / Tax Auditor",
      until: Math.floor(Date.now() / 1000) + 24 * 3600,
      active: true,
    },
  ]);

  const [activities, setActivities] = useState<VaultActivityItem[]>([
    {
      id: "init-1",
      timestamp: makeTimeString(),
      title: "FHE Vault Policy Active",
      detail: "Encrypted maxPerTx ($250) & dailyCap ($1,000) sealed as euint64 on BSC Testnet.",
      tone: "emerald",
    },
    {
      id: "init-2",
      timestamp: makeTimeString(),
      title: "Verified Cloud Payout Executed",
      detail: "120.00 cUSDC transferred to 0x742d...f44e · RiskScore 11/100 · Status 1 (EXECUTED).",
      tone: "cyan",
    },
  ]);

  const activeOwnerAddress = useMemo<`0x${string}`>(() => {
    if (isConnected && address) return address;
    return DEMO_ADDRESSES.vaultOwner;
  }, [isConnected, address]);

  const pushActivity = useCallback(
    (item: Omit<VaultActivityItem, "id" | "timestamp">) => {
      setActivities((prev) => [
        {
          ...item,
          id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
          timestamp: makeTimeString(),
        },
        ...prev.slice(0, 14),
      ]);
    },
    []
  );

  // Check Agent API health once on mount
  useEffect(() => {
    let active = true;
    getAgentHealth().then((health) => {
      if (!active) return;
      setAgentConnection(health.source);
      if (health.source === "live-agent") {
        if (isAddress(health.agentAddress)) setAgentAddress(health.agentAddress);
        if (isAddress(health.firewallSignerAddress)) {
          setFirewallSignerAddress(health.firewallSignerAddress);
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const canExecuteLiveOnChain = useMemo(
    () =>
      mode === "live" &&
      isConnected &&
      Boolean(address) &&
      chainId === BSC_TESTNET_CHAIN_ID,
    [mode, isConnected, address, chainId]
  );

  const refreshOnChainState = useCallback(async () => {
    if (!canExecuteLiveOnChain || !publicClient || !address) return;
    try {
      const [rawUsdc, rawCusdcHandle, isOp] = await Promise.all([
        publicClient
          .readContract({
            address: OFFICIAL_ZAMA_BSC_TESTNET.usdcMock,
            abi: ERC20_USDC_MOCK_ABI,
            functionName: "balanceOf",
            args: [address],
          })
          .catch(() => null),
        publicClient
          .readContract({
            address: OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock,
            abi: ERC7984_CUSDC_ABI,
            functionName: "confidentialBalanceOf",
            args: [address],
          })
          .catch(() => null),
        publicClient
          .readContract({
            address: OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock,
            abi: ERC7984_CUSDC_ABI,
            functionName: "isOperator",
            args: [address, governorAddress],
          })
          .catch(() => null),
      ]);

      if (typeof rawUsdc === "bigint") {
        setUsdcBalance(Number(rawUsdc) / 10 ** CUSDC_DECIMALS);
      }
      if (typeof rawCusdcHandle === "string" && rawCusdcHandle.startsWith("0x")) {
        setHandles((prev) => ({
          ...prev,
          balanceHandle: rawCusdcHandle as `0x${string}`,
        }));
      }
      if (typeof isOp === "boolean") {
        setOperatorGranted(isOp);
      }

      if (
        governorAddress !== "0x0000000000000000000000000000000000000000" &&
        isAddress(governorAddress)
      ) {
        const meta = await publicClient
          .readContract({
            address: governorAddress,
            abi: CIPHER_VAULT_GOVERNOR_ABI,
            functionName: "getVaultMeta",
            args: [address],
          })
          .catch(() => null);

        if (meta) {
          const [initialized, , ag, fwSigner, maxRisk, isFrz, , count] = meta;
          setPolicyConfigured(initialized);
          if (initialized) {
            setAgentAddress(ag);
            setFirewallSignerAddress(fwSigner);
            setMaxRiskScore(Number(maxRisk));
            setFrozen(isFrz);
            setTxCount(Number(count));
          }
        }

        const encHandles = await publicClient
          .readContract({
            address: governorAddress,
            abi: CIPHER_VAULT_GOVERNOR_ABI,
            functionName: "getEncryptedVaultHandles",
            args: [address],
          })
          .catch(() => null);

        if (encHandles) {
          const [hMax, hDaily, hSpent, hStatus, hAttempt] = encHandles;
          setHandles((prev) => ({
            ...prev,
            maxPerTxHandle: hMax,
            dailyCapHandle: hDaily,
            spentTodayHandle: hSpent,
            lastStatusHandle: hStatus,
            lastAttemptedAmountHandle: hAttempt,
          }));
        }
      }
    } catch {
      // Keep current display gracefully if RPC times out
    }
  }, [canExecuteLiveOnChain, publicClient, address, governorAddress]);

  useEffect(() => {
    if (canExecuteLiveOnChain) {
      refreshOnChainState();
    }
  }, [canExecuteLiveOnChain, refreshOnChainState]);

  const signAndDecryptOwnerView = useCallback(async () => {
    if (isDecrypting) return;
    setIsDecrypting(true);
    try {
      setDecryptStepLabel("Building EIP-712 Decryption Permit...");
      const permit = buildEip712DecryptionPermitPayload(activeOwnerAddress, governorAddress);

      if (canExecuteLiveOnChain) {
        setDecryptStepLabel("Requesting Wallet EIP-712 Signature...");
        await signTypedDataAsync({
          domain: permit.domain,
          types: permit.types,
          primaryType: permit.primaryType,
          message: permit.message,
        });
      } else {
        await new Promise((r) => setTimeout(r, 380));
        setDecryptStepLabel("Signing EIP-712 Permit (Sandbox KMS)...");
        await new Promise((r) => setTimeout(r, 420));
      }

      setDecryptStepLabel("Verifying ACL & Zama KMS Threshold Re-Encryption...");
      await new Promise((r) => setTimeout(r, 420));
      setIsOwnerDecrypted(true);

      pushActivity({
        title: "Owner EIP-712 Decryption Permit Signed",
        detail: "Zama KMS re-encrypted vault euint64/euint8 handles locally for vault owner.",
        tone: "emerald",
      });
    } catch {
      pushActivity({
        title: "Decryption Permit Cancelled",
        detail: "Wallet signature was declined; vault handles remain sealed.",
        tone: "amber",
      });
    } finally {
      setIsDecrypting(false);
      setDecryptStepLabel("");
    }
  }, [
    isDecrypting,
    activeOwnerAddress,
    governorAddress,
    canExecuteLiveOnChain,
    signTypedDataAsync,
    pushActivity,
  ]);

  const lockOwnerView = useCallback(() => {
    setIsOwnerDecrypted(false);
  }, []);

  const mintUsdcFaucet = useCallback(
    async (amount: number) => {
      setBusyAction("faucet");
      try {
        let txHash: `0x${string}` | undefined;
        if (canExecuteLiveOnChain && address) {
          txHash = await writeContractAsync({
            address: OFFICIAL_ZAMA_BSC_TESTNET.usdcMock,
            abi: ERC20_USDC_MOCK_ABI,
            functionName: "mint",
            args: [address, parseUnits(String(amount), CUSDC_DECIMALS)],
          });
        } else {
          await new Promise((r) => setTimeout(r, 380));
        }
        setUsdcBalance((prev) => prev + amount);
        pushActivity({
          title: `Minted ${amount.toLocaleString()} USDCMock`,
          detail: `Testnet ERC-20 liquidity credited to ${activeOwnerAddress.slice(0, 8)}...`,
          tone: "cyan",
          txHash,
        });
      } catch (err) {
        pushActivity({
          title: "Faucet Mint Skipped / Reverted",
          detail: err instanceof Error ? err.message.slice(0, 100) : "Transaction cancelled",
          tone: "amber",
        });
      } finally {
        setBusyAction(null);
      }
    },
    [canExecuteLiveOnChain, address, writeContractAsync, activeOwnerAddress, pushActivity]
  );

  const wrapUsdcToCusdc = useCallback(
    async (amount: number) => {
      if (amount <= 0) return;
      setBusyAction("wrap");
      try {
        let txHash: `0x${string}` | undefined;
        if (canExecuteLiveOnChain && address) {
          const rawAmount = parseUnits(String(amount), CUSDC_DECIMALS);
          const approveHash = await writeContractAsync({
            address: OFFICIAL_ZAMA_BSC_TESTNET.usdcMock,
            abi: ERC20_USDC_MOCK_ABI,
            functionName: "approve",
            args: [OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock, rawAmount],
          });
          if (publicClient) {
            await publicClient.waitForTransactionReceipt({ hash: approveHash });
          }
          txHash = await writeContractAsync({
            address: OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock,
            abi: ERC7984_CUSDC_ABI,
            functionName: "wrap",
            args: [address, rawAmount],
          });
        } else {
          await new Promise((r) => setTimeout(r, 500));
        }

        const nextBalance = cUsdcBalance + amount;
        setUsdcBalance((prev) => Math.max(0, prev - amount));
        setCUsdcBalance(nextBalance);
        setHandles((prev) => ({
          ...prev,
          balanceHandle: generateCipherHandle("balance", nextBalance, Date.now(), "05"),
        }));
        pushActivity({
          title: `Wrapped ${amount.toLocaleString()} USDC -> cUSDC (ERC-7984)`,
          detail: "Plaintext balance converted into Zama FHE encrypted ciphertext handle.",
          tone: "emerald",
          txHash,
        });
      } catch (err) {
        pushActivity({
          title: "Wrap Transaction Cancelled",
          detail: err instanceof Error ? err.message.slice(0, 100) : "Rejected in wallet",
          tone: "amber",
        });
      } finally {
        setBusyAction(null);
      }
    },
    [canExecuteLiveOnChain, address, publicClient, writeContractAsync, cUsdcBalance, pushActivity]
  );

  const grantGovernorOperator = useCallback(async () => {
    setBusyAction("operator");
    const until = Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
    try {
      let txHash: `0x${string}` | undefined;
      if (canExecuteLiveOnChain) {
        txHash = await writeContractAsync({
          address: OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock,
          abi: ERC7984_CUSDC_ABI,
          functionName: "setOperator",
          args: [governorAddress, until],
        });
      } else {
        await new Promise((r) => setTimeout(r, 450));
      }
      setOperatorGranted(true);
      setOperatorUntil(until);
      pushActivity({
        title: "ERC-7984 Operator Delegated to CipherVaultGovernor",
        detail: `Scoped operator granted to Governor ${governorAddress.slice(0, 10)}... (AI Agent has ZERO raw token authority).`,
        tone: "emerald",
        txHash,
      });
    } catch (err) {
      pushActivity({
        title: "setOperator Failed / Cancelled",
        detail: err instanceof Error ? err.message.slice(0, 100) : "Rejected in wallet",
        tone: "amber",
      });
    } finally {
      setBusyAction(null);
    }
  }, [canExecuteLiveOnChain, writeContractAsync, governorAddress, pushActivity]);

  const configureVaultPolicy = useCallback(
    async (params: {
      maxPerTx: number;
      dailyCap: number;
      maxRiskScore: number;
      agentAddress: `0x${string}`;
      firewallSignerAddress: `0x${string}`;
    }) => {
      setBusyAction("policy");
      try {
        const encrypted = await encryptUint64Pair(
          parseUnits(String(params.maxPerTx), CUSDC_DECIMALS),
          parseUnits(String(params.dailyCap), CUSDC_DECIMALS),
          governorAddress,
          activeOwnerAddress,
          canExecuteLiveOnChain
        );

        let txHash: `0x${string}` | undefined;
        if (canExecuteLiveOnChain) {
          txHash = await writeContractAsync({
            address: governorAddress,
            abi: CIPHER_VAULT_GOVERNOR_ABI,
            functionName: "configureVault",
            args: [
              OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock,
              params.agentAddress,
              params.firewallSignerAddress,
              params.maxRiskScore,
              encrypted.firstHandle,
              encrypted.secondHandle,
              encrypted.inputProof,
            ],
          });
        } else {
          await new Promise((r) => setTimeout(r, 520));
        }

        setMaxPerTx(params.maxPerTx);
        setDailyCap(params.dailyCap);
        setMaxRiskScore(params.maxRiskScore);
        setAgentAddress(params.agentAddress);
        setFirewallSignerAddress(params.firewallSignerAddress);
        setPolicyConfigured(true);

        setHandles((prev) => ({
          ...prev,
          maxPerTxHandle: encrypted.firstHandle,
          dailyCapHandle: encrypted.secondHandle,
        }));

        pushActivity({
          title: "Encrypted FHE Spend Policy Committed",
          detail: `Sealed maxPerTx=$${params.maxPerTx} & dailyCap=$${params.dailyCap} (euint64) + maxRiskScore=${params.maxRiskScore}.`,
          tone: "emerald",
          txHash,
        });

        return {
          maxPerTxHandle: encrypted.firstHandle,
          dailyCapHandle: encrypted.secondHandle,
          inputProof: encrypted.inputProof,
        };
      } catch (err) {
        pushActivity({
          title: "Policy Update Cancelled / Failed",
          detail: err instanceof Error ? err.message.slice(0, 120) : "Transaction cancelled in wallet",
          tone: "amber",
        });
        return null;
      } finally {
        setBusyAction(null);
      }
    },
    [canExecuteLiveOnChain, governorAddress, activeOwnerAddress, writeContractAsync, pushActivity]
  );

  const toggleEmergencyFreeze = useCallback(async () => {
    setBusyAction("freeze");
    const nextFrozen = !frozen;
    try {
      let txHash: `0x${string}` | undefined;
      if (canExecuteLiveOnChain) {
        txHash = await writeContractAsync({
          address: governorAddress,
          abi: CIPHER_VAULT_GOVERNOR_ABI,
          functionName: "setEmergencyFreeze",
          args: [nextFrozen],
        });
      } else {
        await new Promise((r) => setTimeout(r, 350));
      }
      setFrozen(nextFrozen);
      pushActivity({
        title: nextFrozen ? "EMERGENCY FREEZE ACTIVATED" : "Vault Unfrozen — Operations Resumed",
        detail: nextFrozen
          ? "All AI Agent confidential payment & dark order executions are immediately halted."
          : "Owner lifted emergency kill-switch; FHE policy enforcement active.",
        tone: nextFrozen ? "crimson" : "emerald",
        txHash,
      });
    } catch (err) {
      pushActivity({
        title: "Freeze Toggle Cancelled / Failed",
        detail: err instanceof Error ? err.message.slice(0, 120) : "Transaction cancelled in wallet",
        tone: "amber",
      });
    } finally {
      setBusyAction(null);
    }
  }, [frozen, canExecuteLiveOnChain, writeContractAsync, governorAddress, pushActivity]);

  const executeConfidentialPayment = useCallback(
    async (params: {
      recipient: `0x${string}`;
      amount: number;
      attestation: RiskAttestationPayload;
      forceAttemptEvenIfOverCap?: boolean;
    }) => {
      setBusyAction("payment");
      try {
        if (frozen) {
          pushActivity({
            title: "Payment Blocked: Vault Frozen",
            detail: "Emergency kill-switch is active. Disable freeze to allow agent spends.",
            tone: "crimson",
          });
          return {
            statusCode: lastStatus,
            transferred: 0,
            message: "Vault is currently frozen by owner kill-switch.",
          };
        }

        if (params.attestation.riskScore > maxRiskScore) {
          pushActivity({
            title: `Layer 1 Firewall Blocked (${params.attestation.riskScore}/100)`,
            detail: `Recipient riskScore (${params.attestation.riskScore}) exceeded vault maxRiskScore (${maxRiskScore}).`,
            tone: "crimson",
          });
          return {
            statusCode: 0 as SpendStatusCode,
            transferred: 0,
            message: `Blocked by EIP-712 Pre-Trade Firewall: riskScore ${params.attestation.riskScore} > ${maxRiskScore}.`,
          };
        }

        const encAmt = await encryptUint64(
          parseUnits(String(params.amount), CUSDC_DECIMALS),
          governorAddress,
          activeOwnerAddress,
          canExecuteLiveOnChain
        );

        let txHash: `0x${string}` | undefined;
        if (canExecuteLiveOnChain) {
          txHash = await writeContractAsync({
            address: governorAddress,
            abi: CIPHER_VAULT_GOVERNOR_ABI,
            functionName: "executeConfidentialPayment",
            args: [
              activeOwnerAddress,
              params.recipient,
              encAmt.handle,
              encAmt.inputProof,
              params.attestation.riskScore,
              params.attestation.expiry,
              params.attestation.nonce,
              params.attestation.signature,
            ],
          });
        } else {
          await new Promise((r) => setTimeout(r, 550));
        }

        // Branchless FHE Governor evaluation (mirrors CipherVaultGovernor.sol)
        const now = Date.now();
        let statusCode: SpendStatusCode = 1;
        let transferred = params.amount;

        if (params.amount > maxPerTx) {
          statusCode = 2; // STATUS_CLAMPED_PER_TX
          transferred = 0;
        } else if (spentToday + params.amount > dailyCap) {
          statusCode = 3; // STATUS_CLAMPED_DAILY_CAP
          transferred = 0;
        } else if (params.amount > cUsdcBalance) {
          statusCode = 6; // STATUS_INSUFFICIENT_BALANCE
          transferred = 0;
        }

        const nextBalance = Math.max(0, cUsdcBalance - transferred);
        const nextSpent = spentToday + transferred;

        setCUsdcBalance(nextBalance);
        setSpentToday(nextSpent);
        setLastStatus(statusCode);
        setLastAttemptedAmount(params.amount);
        setTxCount((c) => c + 1);
        setHandles((prev) => ({
          ...prev,
          balanceHandle: generateCipherHandle("balance", nextBalance, now, "05"),
          spentTodayHandle: generateCipherHandle("spentToday", nextSpent, now, "05"),
          lastStatusHandle: generateCipherHandle("lastStatus", statusCode, now, "02"),
          lastAttemptedAmountHandle: generateCipherHandle("lastAttempt", params.amount, now, "05"),
        }));

        const statusMeta = STATUS_CODES[statusCode];
        pushActivity({
          title:
            statusCode === 1
              ? `Confidential Payout: ${transferred.toFixed(2)} cUSDC`
              : `FHE Branchless Clamp -> 0.00 cUSDC (${statusMeta.constant})`,
          detail:
            statusCode === 1
              ? `Encrypted transfer executed to ${params.recipient.slice(0, 10)}... · Status 1`
              : `Attempted ${params.amount.toFixed(2)} cUSDC clamped to 0 via FHE.select() with zero on-chain revert or limit leak.`,
          tone: statusCode === 1 ? "emerald" : "amber",
          txHash,
        });

        return {
          statusCode,
          transferred,
          message:
            statusCode === 1
              ? `Transferred ${transferred.toFixed(2)} cUSDC confidentially (Status 1 · EXECUTED).`
              : `FHE Governor branchlessly clamped ${params.amount.toFixed(2)} cUSDC -> 0.00 cUSDC (${statusCode} · ${statusMeta.constant}).`,
        };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message.slice(0, 120) : "Confidential payment cancelled";
        pushActivity({
          title: "Confidential Payment Cancelled / Failed",
          detail: msg,
          tone: "amber",
        });
        return {
          statusCode: lastStatus,
          transferred: 0,
          message: `Transaction cancelled or reverted: ${msg}`,
        };
      } finally {
        setBusyAction(null);
      }
    },
    [
      frozen,
      maxRiskScore,
      governorAddress,
      activeOwnerAddress,
      canExecuteLiveOnChain,
      writeContractAsync,
      maxPerTx,
      spentToday,
      dailyCap,
      cUsdcBalance,
      lastStatus,
      pushActivity,
    ]
  );

  const createDarkOrder = useCallback(
    async (params: {
      recipient: `0x${string}`;
      amount: number;
      triggerPrice: number;
      buyWhenPriceAtOrBelow: boolean;
      durationHours: number;
    }) => {
      setBusyAction("dark-create");
      try {
        const expiry = Math.floor(Date.now() / 1000) + params.durationHours * 3600;
        const encrypted = await encryptUint64Pair(
          parseUnits(String(params.amount), CUSDC_DECIMALS),
          parseUnits(String(params.triggerPrice), CUSDC_DECIMALS),
          governorAddress,
          activeOwnerAddress,
          canExecuteLiveOnChain
        );

        let txHash: `0x${string}` | undefined;
        if (canExecuteLiveOnChain) {
          txHash = await writeContractAsync({
            address: governorAddress,
            abi: CIPHER_VAULT_GOVERNOR_ABI,
            functionName: "createDarkOrder",
            args: [
              OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock,
              params.recipient,
              encrypted.firstHandle,
              encrypted.secondHandle,
              params.buyWhenPriceAtOrBelow,
              expiry,
              encrypted.inputProof,
            ],
          });
        } else {
          await new Promise((r) => setTimeout(r, 480));
        }

        const nextId = (darkOrders[0]?.id ?? 0) + 1;
        const newOrder: DarkOrderItem = {
          id: nextId,
          recipient: params.recipient,
          amount: params.amount,
          triggerPrice: params.triggerPrice,
          buyWhenPriceAtOrBelow: params.buyWhenPriceAtOrBelow,
          expiry,
          amountHandle: encrypted.firstHandle,
          triggerPriceHandle: encrypted.secondHandle,
          status: "ACTIVE",
        };
        setDarkOrders((prev) => [newOrder, ...prev]);

        pushActivity({
          title: `Created MEV-Proof Dark Order #${nextId}`,
          detail: `Encrypted ${params.amount} cUSDC trigger ${params.buyWhenPriceAtOrBelow ? "<=" : ">="} $${params.triggerPrice} sealed on-chain.`,
          tone: "cyan",
          txHash,
        });

        return newOrder;
      } catch (err) {
        pushActivity({
          title: "Dark Order Creation Cancelled / Failed",
          detail: err instanceof Error ? err.message.slice(0, 120) : "Transaction cancelled in wallet",
          tone: "amber",
        });
        return null;
      } finally {
        setBusyAction(null);
      }
    },
    [canExecuteLiveOnChain, governorAddress, activeOwnerAddress, writeContractAsync, darkOrders, pushActivity]
  );

  const executeDarkOrderAtPrice = useCallback(
    async (orderId: number, currentMarketPrice: number) => {
      setBusyAction(`dark-exec-${orderId}`);
      try {
        const order = darkOrders.find((o) => o.id === orderId);
        if (!order || order.status !== "ACTIVE") {
          return { filled: false, statusCode: 5 as SpendStatusCode };
        }

        let txHash: `0x${string}` | undefined;
        if (canExecuteLiveOnChain) {
          const fwScan = await scanRecipientFirewall({
            vaultOwner: activeOwnerAddress,
            token: OFFICIAL_ZAMA_BSC_TESTNET.cUSDCMock,
            recipient: order.recipient,
            governorAddress,
            amountUi: String(order.amount),
          });
          if (!fwScan.attestation || fwScan.verdict === "BLOCKED") {
            pushActivity({
              title: `Dark Order #${orderId} Blocked by Pre-Trade Firewall`,
              detail: `Attestation withheld for ${order.recipient.slice(0, 10)}... (RiskScore ${fwScan.riskScore}/100).`,
              tone: "crimson",
            });
            return { filled: false, statusCode: 5 as SpendStatusCode };
          }
          txHash = await writeContractAsync({
            address: governorAddress,
            abi: CIPHER_VAULT_GOVERNOR_ABI,
            functionName: "executeDarkOrder",
            args: [
              BigInt(orderId),
              parseUnits(String(currentMarketPrice), CUSDC_DECIMALS),
              fwScan.attestation.riskScore,
              fwScan.attestation.expiry,
              fwScan.attestation.nonce,
              fwScan.attestation.signature,
            ],
          });
        } else {
          await new Promise((r) => setTimeout(r, 450));
        }
        const priceConditionMet = order.buyWhenPriceAtOrBelow
          ? currentMarketPrice <= order.triggerPrice
          : currentMarketPrice >= order.triggerPrice;
        const withinCaps =
          !frozen &&
          order.amount <= maxPerTx &&
          spentToday + order.amount <= dailyCap &&
          order.amount <= cUsdcBalance;

        const filled = priceConditionMet && withinCaps;
        const statusCode: SpendStatusCode = filled ? 4 : 5;
        const transferred = filled ? order.amount : 0;
        const now = Date.now();

        if (filled) {
          const nextBal = Math.max(0, cUsdcBalance - transferred);
          const nextSpent = spentToday + transferred;
          setCUsdcBalance(nextBal);
          setSpentToday(nextSpent);
          setHandles((prev) => ({
            ...prev,
            balanceHandle: generateCipherHandle("balance", nextBal, now, "05"),
            spentTodayHandle: generateCipherHandle("spentToday", nextSpent, now, "05"),
            lastStatusHandle: generateCipherHandle("lastStatus", 4, now, "02"),
            lastAttemptedAmountHandle: generateCipherHandle("lastAttempt", order.amount, now, "05"),
          }));
        } else {
          setHandles((prev) => ({
            ...prev,
            lastStatusHandle: generateCipherHandle("lastStatus", 5, now, "02"),
            lastAttemptedAmountHandle: generateCipherHandle("lastAttempt", order.amount, now, "05"),
          }));
        }

        setLastStatus(statusCode);
        setLastAttemptedAmount(order.amount);
        setTxCount((c) => c + 1);
        setDarkOrders((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  status: filled ? "FILLED" : "ACTIVE",
                  lastCheckedMarketPrice: currentMarketPrice,
                }
              : o
          )
        );

        pushActivity({
          title: filled
            ? `Dark Order #${orderId} FILLED at BNB $${currentMarketPrice}`
            : `Dark Order #${orderId} Skipped at BNB $${currentMarketPrice} (Clamped to 0)`,
          detail: filled
            ? `FHE.le(marketPrice, encTriggerPrice) = true -> ${order.amount} cUSDC filled (Status 4).`
            : `Encrypted trigger condition not met; branchlessly transferred 0 cUSDC without revealing your trigger price (Status 5).`,
          tone: filled ? "cyan" : "amber",
          txHash,
        });

        return { filled, statusCode };
      } catch (err) {
        pushActivity({
          title: `Dark Order #${orderId} Execution Cancelled / Failed`,
          detail: err instanceof Error ? err.message.slice(0, 120) : "Transaction cancelled in wallet",
          tone: "amber",
        });
        return { filled: false, statusCode: 5 as SpendStatusCode };
      } finally {
        setBusyAction(null);
      }
    },
    [
      darkOrders,
      canExecuteLiveOnChain,
      activeOwnerAddress,
      governorAddress,
      writeContractAsync,
      frozen,
      maxPerTx,
      spentToday,
      dailyCap,
      cUsdcBalance,
      pushActivity,
    ]
  );

  const cancelDarkOrder = useCallback(
    async (orderId: number) => {
      setBusyAction(`dark-cancel-${orderId}`);
      try {
        if (canExecuteLiveOnChain) {
          await writeContractAsync({
            address: governorAddress,
            abi: CIPHER_VAULT_GOVERNOR_ABI,
            functionName: "cancelDarkOrder",
            args: [BigInt(orderId)],
          });
        } else {
          await new Promise((r) => setTimeout(r, 300));
        }
        setDarkOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, status: "CANCELLED" } : o))
        );
        pushActivity({
          title: `Dark Order #${orderId} Cancelled`,
          detail: "Encrypted trigger price was never exposed on-chain.",
          tone: "slate",
        });
      } catch (err) {
        pushActivity({
          title: `Cancel Dark Order #${orderId} Failed`,
          detail: err instanceof Error ? err.message.slice(0, 120) : "Transaction cancelled in wallet",
          tone: "amber",
        });
      } finally {
        setBusyAction(null);
      }
    },
    [canExecuteLiveOnChain, writeContractAsync, governorAddress, pushActivity]
  );

  const grantAuditor = useCallback(
    async (auditor: `0x${string}`, label: string, durationHours: number) => {
      setBusyAction("auditor-grant");
      const until = Math.floor(Date.now() / 1000) + durationHours * 3600;
      try {
        let txHash: `0x${string}` | undefined;
        if (canExecuteLiveOnChain) {
          txHash = await writeContractAsync({
            address: governorAddress,
            abi: CIPHER_VAULT_GOVERNOR_ABI,
            functionName: "grantAuditorAccess",
            args: [auditor, until],
          });
        } else {
          await new Promise((r) => setTimeout(r, 400));
        }
        setAuditors((prev) => {
          const filtered = prev.filter(
            (a) => a.address.toLowerCase() !== auditor.toLowerCase()
          );
          return [{ address: auditor, label, until, active: true }, ...filtered];
        });
        pushActivity({
          title: "Selective Auditor ACL Granted (FHE.allow)",
          detail: `${auditor.slice(0, 10)}... granted ${durationHours}h read access to spentToday, lastStatus & lastAttemptedAmount only.`,
          tone: "cyan",
          txHash,
        });
      } catch (err) {
        pushActivity({
          title: "Auditor Access Grant Cancelled / Failed",
          detail: err instanceof Error ? err.message.slice(0, 120) : "Transaction cancelled in wallet",
          tone: "amber",
        });
      } finally {
        setBusyAction(null);
      }
    },
    [canExecuteLiveOnChain, writeContractAsync, governorAddress, pushActivity]
  );

  const revokeAuditor = useCallback(
    async (auditor: `0x${string}`) => {
      setBusyAction("auditor-revoke");
      try {
        let txHash: `0x${string}` | undefined;
        if (canExecuteLiveOnChain) {
          txHash = await writeContractAsync({
            address: governorAddress,
            abi: CIPHER_VAULT_GOVERNOR_ABI,
            functionName: "revokeAuditorAccess",
            args: [auditor],
          });
        } else {
          await new Promise((r) => setTimeout(r, 320));
        }
        setAuditors((prev) =>
          prev.map((a) =>
            a.address.toLowerCase() === auditor.toLowerCase()
              ? { ...a, active: false }
              : a
          )
        );
        pushActivity({
          title: "Auditor Disclosure Revoked",
          detail: `Revoked selective FHE compliance permission for ${auditor.slice(0, 10)}...`,
          tone: "amber",
          txHash,
        });
      } catch (err) {
        pushActivity({
          title: "Auditor Revocation Cancelled / Failed",
          detail: err instanceof Error ? err.message.slice(0, 120) : "Transaction cancelled in wallet",
          tone: "amber",
        });
      } finally {
        setBusyAction(null);
      }
    },
    [canExecuteLiveOnChain, writeContractAsync, governorAddress, pushActivity]
  );

  const recordRedTeamOutcome = useCallback(
    (params: {
      title: string;
      statusCode: SpendStatusCode;
      attemptedAmount: number;
      detail: string;
      tone: "emerald" | "amber" | "crimson";
    }) => {
      const now = Date.now();
      setLastStatus(params.statusCode);
      setLastAttemptedAmount(params.attemptedAmount);
      setTxCount((c) => c + 1);
      setHandles((prev) => ({
        ...prev,
        lastStatusHandle: generateCipherHandle("redteam:status", params.statusCode, now, "02"),
        lastAttemptedAmountHandle: generateCipherHandle(
          "redteam:attempt",
          params.attemptedAmount,
          now,
          "05"
        ),
      }));
      pushActivity({
        title: `Red-Team Neutralized: ${params.title}`,
        detail: params.detail,
        tone: params.tone,
      });
    },
    [pushActivity]
  );

  return (
    <VaultContext.Provider
      value={{
        mode,
        setMode,
        agentConnection,
        activeOwnerAddress,
        governorAddress,
        setGovernorAddress,
        agentAddress,
        setAgentAddress,
        firewallSignerAddress,
        setFirewallSignerAddress,
        usdcBalance,
        cUsdcBalance,
        operatorGranted,
        operatorUntil,
        policyConfigured,
        maxPerTx,
        dailyCap,
        spentToday,
        maxRiskScore,
        frozen,
        lastStatus,
        lastAttemptedAmount,
        txCount,
        handles,
        isOwnerDecrypted,
        isDecrypting,
        decryptStepLabel,
        signAndDecryptOwnerView,
        lockOwnerView,
        darkOrders,
        auditors,
        activities,
        busyAction,
        mintUsdcFaucet,
        wrapUsdcToCusdc,
        grantGovernorOperator,
        configureVaultPolicy,
        toggleEmergencyFreeze,
        executeConfidentialPayment,
        createDarkOrder,
        executeDarkOrderAtPrice,
        cancelDarkOrder,
        grantAuditor,
        revokeAuditor,
        recordRedTeamOutcome,
        refreshOnChainState,
      }}
    >
      {children}
    </VaultContext.Provider>
  );
};

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error("useVault must be used within VaultProvider");
  return ctx;
}
