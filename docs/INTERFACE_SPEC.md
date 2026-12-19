# CipherVault — Shared Architecture & Interface Specification

This document is the **single source of truth** aligning `packages/contracts`, `packages/agent`, and `apps/web`. Every package MUST conform strictly to the addresses, types, EIP-712 domain/typehash, status codes, and REST schemas defined below.

---

## 1. Network & Official Zama BSC Testnet (`Chain ID: 97`) Constants

- **Chain Name:** BNB Smart Chain Testnet (`chainId: 97`)
- **Primary RPC URL:** `https://data-seed-prebsc-1-s1.binance.org:8545/`
- **Fallback RPC URL:** `https://bsc-testnet-rpc.publicnode.com`
- **Block Explorer:** `https://testnet.bscscan.com`
- **Zama Testnet Relayer URL:** `https://relayer.testnet.zama.org`
- **Official Zama BSC Testnet Contracts:**
  - `USDCMock` (ERC-20, 6 decimals): `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`
  - `cUSDCMock` (Official ERC-7984 Confidential Token): `0xbD875FBC6048461f703691793049Da082CeF9e78`
  - `WrappersRegistry`: `0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43`
  - `ACL`: `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`
  - `FHEVMExecutor`: `0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08`
  - `InputVerifier`: `0xDd378841F0125656b97818d9d371e1027Df4c424`
  - `KMSVerifier`: `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB`
  - `DecryptionGateway`: `0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478`

---

## 2. EIP-712 Pre-Trade Security Firewall Attestation

- **Domain:**
  - `name`: `"CipherVaultGovernor"`
  - `version`: `"1"`
  - `chainId`: active `block.chainid` (`97` on BSC Testnet, `31337` on Hardhat local test)
  - `verifyingContract`: deployed `CipherVaultGovernor` address
- **Primary Type (`RiskAttestation`):**
  ```solidity
  bytes32 public constant RISK_ATTESTATION_TYPEHASH = keccak256(
      "RiskAttestation(address vaultOwner,address token,address recipient,uint8 riskScore,uint48 expiry,bytes32 nonce)"
  );
  ```
- **TypeScript `viem` Types Definition (MUST match byte-for-byte):**
  ```ts
  export const RISK_ATTESTATION_TYPES = {
    RiskAttestation: [
      { name: "vaultOwner", type: "address" },
      { name: "token", type: "address" },
      { name: "recipient", type: "address" },
      { name: "riskScore", type: "uint8" },
      { name: "expiry", type: "uint48" },
      { name: "nonce", type: "bytes32" },
    ],
  } as const;
  ```

---

## 3. Encrypted Spend Status Codes (`euint8`)

Stored encrypted on-chain per vault (`lastStatus`) and permitted (`FHE.allow`) ONLY to `vaultOwner` and authorized auditors so external observers on BscScan cannot deduce whether a payment executed or hit a budget cap:

| Code | Constant Name | Meaning |
| :---: | :--- | :--- |
| `0` | `STATUS_NONE` | Vault initialized; no agent spend attempted yet |
| `1` | `STATUS_EXECUTED` | Payment approved by FHE Spend Governor; full encrypted amount transferred |
| `2` | `STATUS_CLAMPED_PER_TX` | Requested amount exceeded encrypted `maxPerTx`; clamped to `0` |
| `3` | `STATUS_CLAMPED_DAILY_CAP` | Cumulative spend exceeded encrypted `dailyCap`; clamped to `0` |
| `4` | `STATUS_DARK_ORDER_FILLED` | Market price met encrypted `triggerPrice`; confidential order executed |
| `5` | `STATUS_DARK_ORDER_SKIPPED` | Market price did not meet encrypted `triggerPrice`; clamped to `0` |

---

## 4. Smart Contract Interface: `CipherVaultGovernor.sol`

Inherits `ZamaBscConfig` (or supports Hardhat local FHE mock in tests), OpenZeppelin `EIP712`, `ECDSA`, and `ReentrancyGuard`.

### Required Functions & Events
```solidity
// Configure or update vault policy (callable by msg.sender = vaultOwner)
// Note: vaultOwner also grants IERC7984(token).setOperator(address(governor), until)
function configureVault(
    address token,
    address agent,
    address firewallSigner,
    uint8 maxRiskScore,
    externalEuint64 encMaxPerTx,
    externalEuint64 encDailyCap,
    bytes calldata inputProof
) external;

// 1-click owner kill-switch
function setEmergencyFreeze(bool frozen) external;

// Execute confidential agent payment (callable by authorized agent OR vaultOwner)
function executeConfidentialPayment(
    address vaultOwner,
    address recipient,
    externalEuint64 encAmount,
    bytes calldata inputProof,
    uint8 riskScore,
    uint48 expiry,
    bytes32 nonce,
    bytes calldata firewallSig
) external returns (euint64 transferred);

// Create confidential dark limit order (callable by msg.sender = vaultOwner)
function createDarkOrder(
    address token,
    address recipient,
    externalEuint64 encAmount,
    externalEuint64 encTriggerPrice,
    bool buyWhenPriceAtOrBelow,
    uint48 expiry,
    bytes calldata inputProof
) external returns (uint256 orderId);

// Execute dark limit order against public market/oracle price (callable by vault's agent or vaultOwner)
function executeDarkOrder(
    uint256 orderId,
    uint64 currentMarketPrice,
    uint8 riskScore,
    uint48 attestationExpiry,
    bytes32 nonce,
    bytes calldata firewallSig
) external returns (euint64 transferred);

function cancelDarkOrder(uint256 orderId) external;

// Selective compliance / auditor disclosure (grants FHE.allow on spentToday & lastStatus & lastAttemptedAmount)
function grantAuditorAccess(address auditor, uint48 until) external;
function revokeAuditorAccess(address auditor) external;

// Public views
function getVaultMeta(address vaultOwner) external view returns (
    bool initialized,
    address token,
    address agent,
    address firewallSigner,
    uint8 maxRiskScore,
    bool frozen,
    uint48 lastDayTimestamp,
    uint256 txCount
);

function getEncryptedVaultHandles(address vaultOwner) external view returns (
    euint64 maxPerTx,
    euint64 dailyCap,
    euint64 spentToday,
    euint8 lastStatus,
    euint64 lastAttemptedAmount
);

function isAuditorValid(address vaultOwner, address auditor) external view returns (bool);
```

### Shared Deployment Artifact Path
`packages/contracts/deployments/bscTestnet.json`:
```json
{
  "chainId": 97,
  "network": "bscTestnet",
  "cipherVaultGovernor": "0x0000000000000000000000000000000000000000",
  "cUSDCMock": "0xbD875FBC6048461f703691793049Da082CeF9e78",
  "usdcMock": "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC",
  "abi": []
}
```
*(Contract Architect populates the real compiled `abi` array as soon as compilation succeeds.)*

---

## 5. AI Agent & Security Firewall REST API (`packages/agent`, default `http://localhost:4000`)

1. `GET /api/health`
   - Response: `{ ok: true, service: "ciphervault-agent", chainId: 97, agentAddress: "0x...", firewallSignerAddress: "0x..." }`
2. `POST /api/firewall/scan`
   - Request: `{ vaultOwner: "0x...", token: "0x...", recipient: "0x...", governorAddress?: "0x...", amountUi?: string }`
   - Response:
     ```json
     {
       "verdict": "SAFE",
       "riskScore": 12,
       "summary": "Verified recipient / clean security profile",
       "checks": [
         { "id": "phishing-registry", "status": "PASS", "detail": "Not on known malicious/drainer list" },
         { "id": "bytecode-inspection", "status": "PASS", "detail": "No dangerous SELFDESTRUCT / unverified proxy traps" },
         { "id": "honeypot-privilege", "status": "PASS", "detail": "No hidden mint/blacklist/fee-manipulation vectors" }
       ],
       "attestation": {
         "vaultOwner": "0x...",
         "token": "0x...",
         "recipient": "0x...",
         "riskScore": 12,
         "expiry": 1798000000,
         "nonce": "0x...",
         "signature": "0x..."
       }
     }
     ```
3. `POST /api/agent/chat`
   - Request: `{ prompt: string, vaultOwner: "0x...", governorAddress: "0x...", tokenAddress: "0x..." }`
   - Parses user natural language intent (e.g. `"Pay 120 cUSDC to 0x742d...44e for cloud hosting"` or `"Place dark buy order for 250 cUSDC when BNB <= $590"`), detects prompt injection attempts, runs the Pre-Trade Security Firewall, signs EIP-712 `RiskAttestation` if safe, and returns `{ intent, promptGuard, firewall, actionPlan, readyAttestation, assistantReply }`.
4. `POST /api/redteam/simulate`
   - Request: `{ scenario: "prompt_injection_drain" | "honeypot_contract" | "unverified_proxy" | "budget_overflow_clamp", vaultOwner?: "0x...", governorAddress?: "0x..." }`
   - Response: `{ scenario, title, attackPayload, layer1FirewallResult, layer2FheResult, bscScanPublicView, ownerDecryptedView, fundsLost: "0.00 cUSDC" }`.
