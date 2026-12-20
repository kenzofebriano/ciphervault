# CipherVault

> **Confidential FHE-Encrypted ERC-7984 AI Spend Governor, Anti-MEV Dark Limit Orders & Pre-Trade Web3 Security Firewall on BNB Smart Chain Testnet (Chain ID 97)**

[![Zama FHEVM](https://img.shields.io/badge/Zama-FHEVM%20v0.11-FFD208?style=flat-square&logo=ethereum&logoColor=black)](https://docs.zama.ai/)
[![ERC-7984](https://img.shields.io/badge/Standard-ERC--7984%20Confidential-10B981?style=flat-square)](https://github.com/OpenZeppelin/openzeppelin-confidential-contracts)
[![BNB Smart Chain Testnet](https://img.shields.io/badge/Network-BSC%20Testnet%20(97)-F0B90B?style=flat-square)](https://testnet.bscscan.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](./LICENSE)

Built for the **Zama Confidential Onchain Finance Track on BNB Smart Chain** (HackQuest).

- **Live Web App:** [https://ciphervault-fhe.vercel.app](https://ciphervault-fhe.vercel.app)
- **Interactive 8-Slide Pitch Deck:** [https://ciphervault-fhe.vercel.app/#pitch](https://ciphervault-fhe.vercel.app/#pitch)
- **GitHub Repository:** [https://github.com/kenzofebriano/ciphervault](https://github.com/kenzofebriano/ciphervault)
- **Live BSC Testnet `CipherVaultGovernor` (Chain ID 97 — Audit-Hardened v2):** [`0x7802F0fce2b5AeB6EE80aAa575699DB1040b898e`](https://testnet.bscscan.com/address/0x7802F0fce2b5AeB6EE80aAa575699DB1040b898e) · [Verified Source on Sourcify](https://repo.sourcify.dev/97/0x7802F0fce2b5AeB6EE80aAa575699DB1040b898e)
- **Adversarial Security, FHEVM & QA Audit Report (`33/33` Tests Passing):** [`docs/SECURITY_QA_AUDIT_REPORT.md`](./docs/SECURITY_QA_AUDIT_REPORT.md)

---

## 1. The Problem: Why Autonomous AI Agents + ERC-7984 Is a Catastrophic Drain Vector

Confidential finance on EVM is standardizing around **ERC-7984** (`@openzeppelin/confidential-contracts`), where token balances and transfer amounts are stored as Zama FHE `euint64` ciphertexts.

However, ERC-7984 introduces a **critical delegation hazard** for autonomous AI agents, trading bots, and treasury automation:

1. **All-or-Nothing `setOperator(operator, until)` Authority:**
   Unlike ERC-20's `approve(spender, amount)`, ERC-7984 does **not** have a numeric spend allowance. Granting an AI agent `setOperator(agent, until)` hands it **unlimited transfer authority over 100% of the treasury's confidential `cUSDC` balance** until expiry. A single prompt injection, hallucinated recipient, or compromised agent key results in a total, instantaneous treasury drain.
2. **Plaintext Spend Caps Leak Alpha & Treasury Runway:**
   Wrapping `setOperator` in a conventional Solidity spend-limit contract solves the unlimited-drain risk only by publishing `maxPerTx`, `dailyCap`, `spentToday`, and limit-order `triggerPrice` in cleartext on BscScan. Competitors, MEV searchers, and adversarial counterparties can trivially scrape your exact treasury budget, stop-loss levels, and remaining runway—or probe your cap via revert side-channels.
3. **Zero Pre-Trade Contract & Rug Protection:**
   Even a budgeted agent can still be tricked via indirect prompt injection into sending funds to a phishing drainer, a 99% sell-tax honeypot token, or an unverified upgradeable proxy with a retained admin `DELEGATECALL` / `SELFDESTRUCT` backdoor.

---

## 2. The Solution: CipherVault Dual-Layer Defense

**CipherVault** eliminates the unlimited-operator vulnerability without sacrificing confidentiality. The vault owner grants ERC-7984 `setOperator(CipherVaultGovernor, until)` **only to the immutable `CipherVaultGovernor` smart contract**—never to the AI agent directly. Every autonomous spend or dark limit order must pass **two independent cryptographic security layers**:

### Layer 1 — Off-Chain + On-Chain EIP-712 Pre-Trade Web3 Security & Rug Firewall
- **Prompt-Injection Guard (`packages/agent`):** Detects jailbreak patterns, override directives, and exfiltration payloads in natural-language agent prompts before any signing occurs.
- **PUSH-Skipping EVM Bytecode Analyzer (`packages/agent/src/firewall/scanner.ts`):** Queries live BSC Testnet bytecode (`eth_getCode`) and walks EVM opcodes while cleanly skipping `PUSH1..PUSH32` immediate data—preventing false positives on `0xff`/`0xf4` constants while inspecting `PUSH4` (`0x63`) dispatchers for 12 rug-capable selectors (`mint`, `blacklist`, `isBlackListed`, `pause`, `setFee`, `setSellFee`, `setTaxFeePercent`, `upgradeTo`, `upgradeToAndCall`, `emergencyWithdraw`), plus `SELFDESTRUCT (0xff)`, `DELEGATECALL (0xf4)`, EIP-1167 minimal proxies, and EIP-1967 implementation slots.
- **On-Chain EIP-712 `RiskAttestation` Verification:** Only recipients scoring `SAFE` (`0–35`) or `CAUTION` (`36–65`) receive a signed EIP-712 `RiskAttestation(vaultOwner, token, recipient, riskScore, expiry, nonce)`. `CipherVaultGovernor` enforces `ECDSA.recover`, `expiry`, single-use replay protection (`isNonceUsed[vaultOwner][nonce]`), and `riskScore <= vault.maxRiskScore`. `BLOCKED` targets (`66–100`) never receive a signature and revert immediately on-chain.

### Layer 2 — On-Chain Zama FHE Coprocessor Spend Governor (BSC Testnet 97)
- **Branchless `euint64` Spend Governor (`CipherVaultGovernor.sol`):** Evaluates `FHE.le(requestedAmount, vault.maxPerTx)` and `FHE.le(requestedAmount, remainingDaily)` entirely over encrypted state, combines them via `FHE.and`, and clamps unauthorized over-budget requests to `0` using `FHE.select`—**never reverting on a cap breach**, eliminating revert side-channel leaks.
- **Transient ACL Settlement:** Passes the clamped `euint64` handle to `cUSDCMock.confidentialTransferFrom` via `FHE.allowTransient(clampedAmount, address(vault.token))`.
- **Encrypted `euint8` Status Receipts (`0..6`):** Writes an encrypted outcome code (`STATUS_EXECUTED = 1`, `STATUS_CLAMPED_PER_TX = 2`, `STATUS_CLAMPED_DAILY_CAP = 3`, `STATUS_DARK_ORDER_FILLED = 4`, `STATUS_DARK_ORDER_SKIPPED = 5`, `STATUS_INSUFFICIENT_BALANCE = 6`) decryptable **only** by `vaultOwner` and active authorized auditors.
- **Anti-MEV Confidential Dark Limit Orders:** Stores both `amount` and `triggerPrice` as `euint64`. During `executeDarkOrder`, the contract homomorphically compares the public `currentMarketPrice` against the encrypted `triggerPrice` (`FHE.le` / `FHE.ge`), deducts `transferred` via `FHE.sub` to prevent double-fills, and preserves the full encrypted order if the trigger was not met—zero leakage of stop-loss or limit price to MEV bots.
- **Selective Compliance Disclosure & Handle-Rotation Revocation:** Vault owners can grant time-bounded `FHE.allow` permissions on `spentToday`, `lastStatus`, and `lastAttemptedAmount` to an auditor (without ever exposing `maxPerTx` or `dailyCap`). Calling `revokeAuditorAccess(auditor)` immediately zeroes expiry and **re-randomizes the compliance ciphertext handles** via `FHE.add(handle, FHE.asEuint64(0))` / `FHE.asEuint8(0)`, cutting off future decryption.
- **1-Click Emergency Freeze:** `setEmergencyFreeze(true)` instantly halts all agent spend and dark-order executions.

---

## 3. System Architecture

```mermaid
flowchart LR
    Owner["Vault Owner Wallet (EIP-712 Decrypt + Policy)"]
    AgentUI["CipherVault Dashboard (apps/web)"]
    AgentAPI["AI Agent & Pre-Trade Firewall (packages/agent :4000)"]
    Gov["CipherVaultGovernor.sol (BSC Testnet 97)"]
    FHE["Zama FHE Coprocessor (ACL + FHEVMExecutor + KMS)"]
    Token["cUSDCMock (Official ERC-7984)"]
    Auditor["Compliance Auditor (Selective FHE.allow)"]

    Owner -->|"1. Wrap USDC -> cUSDC / 2. setOperator / 3. configureVault"| Gov
    AgentUI -->|"Natural Language Prompt or Red-Team Attack"| AgentAPI
    AgentAPI -->|"Layer 1: Prompt Guard + PUSH-Skipping Bytecode Scan"| AgentAPI
    AgentAPI -->|"EIP-712 RiskAttestation (riskScore <= 65)"| Gov
    Gov -->|"Layer 2: Branchless FHE.le / FHE.and / FHE.select"| FHE
    Gov -->|"FHE.allowTransient + confidentialTransferFrom"| Token
    Gov -.->|"Public BscScan View: Ciphertext Handles Only"| AgentUI
    FHE -.->|"EIP-712 User Decrypt (Owner Full View)"| Owner
    FHE -.->|"Scoped Compliance Handles (spentToday, lastStatus)"| Auditor
```

### Encrypted `euint8` Spend Status Codes

| Code | Constant | Meaning (Decrypted Only by Owner / Active Auditor) |
| :---: | :--- | :--- |
| `0` | `STATUS_NONE` | Vault initialized; no agent spend attempted yet |
| `1` | `STATUS_EXECUTED` | Approved by FHE Spend Governor; full encrypted amount transferred |
| `2` | `STATUS_CLAMPED_PER_TX` | Requested amount exceeded encrypted `maxPerTx`; branchlessly clamped to `0` |
| `3` | `STATUS_CLAMPED_DAILY_CAP` | Cumulative spend exceeded encrypted `dailyCap`; branchlessly clamped to `0` |
| `4` | `STATUS_DARK_ORDER_FILLED` | Public market price satisfied encrypted `triggerPrice`; dark order filled |
| `5` | `STATUS_DARK_ORDER_SKIPPED` | Market price did not satisfy encrypted `triggerPrice`; clamped to `0`, order preserved |
| `6` | `STATUS_INSUFFICIENT_BALANCE` | ERC-7984 `confidentialTransferFrom` returned less than `clampedAmount` due to insufficient balance |

---

## 4. Zama Confidentiality & Threat-Model Matrix

This matrix directly answers the Zama Confidential Onchain Finance rubric: **what stays encrypted**, **what remains public**, **who holds ACL decryption rights**, and **why cleartext EVM fails**.

| Data / State Variable | On-Chain Representation | Confidentiality Tier | Who Holds ACL Decryption Rights (`FHE.allow`) | Why Cleartext EVM Fails |
| :--- | :--- | :--- | :--- | :--- |
| **Vault `maxPerTx` & `dailyCap`** | `euint64` ciphertext handles | **Strictly Encrypted** | `CipherVaultGovernor` (`allowThis`) + `vaultOwner` **only** (never exposed to auditors or agent) | Cleartext caps reveal exact treasury limits and allow adversaries to craft drain payloads just below the threshold. |
| **Payment `requestedAmount` & `transferred`** | `euint64` ciphertext handles | **Strictly Encrypted** | `CipherVaultGovernor`, `vaultOwner`, `recipient` (on `transferred`), transient `cUSDCMock` (`allowTransient`) | Cleartext ERC-20 transfers expose vendor pricing, payroll, and trading size to competitors and front-runners. |
| **Daily Cumulative `spentToday` & `lastAttemptedAmount`** | `euint64` ciphertext handles | **Encrypted + Selective Disclosure** | `CipherVaultGovernor`, `vaultOwner`, and **active time-bounded auditors** (revoked via handle rotation `FHE.add(x, 0)`) | Cleartext accumulators leak real-time treasury runway and burn rate to the entire public mempool. |
| **Execution Outcome `lastStatus`** | `euint8` (`0..6`) ciphertext handle | **Encrypted + Selective Disclosure** | `CipherVaultGovernor`, `vaultOwner`, and **active time-bounded auditors** | In cleartext EVM, reverting on a budget breach acts as a binary oracle letting attackers binary-search your exact cap. Branchless `FHE.select` + encrypted `euint8` status closes this side-channel completely. |
| **Dark Order `amount` & `triggerPrice`** | `euint64` ciphertext handles | **Strictly Encrypted** | `CipherVaultGovernor` (`allowThis`) + `vaultOwner` **only** | Cleartext limit/stop-loss orders on-chain are immediately hunted and sandwiched by MEV searchers. |
| **`vaultOwner`, `token`, `recipient`, `agent`, `firewallSigner`** | Plaintext `address` & events | **Intentionally Public (AML / Compliance)** | Public on BscScan | Preserves full institutional AML/sanctions auditability, verifiable firewall attestation provenance, and on-chain kill-switch transparency without leaking financial amounts. |
| **`riskScore`, `maxRiskScore`, `nonce`, `txCount`, `frozen`** | Plaintext `uint8` / `bytes32` / `bool` | **Intentionally Public (Firewall Audit)** | Public on BscScan | Guarantees that Layer 1 Pre-Trade Security Firewall enforcement, replay protection, and emergency freezes are publicly verifiable by anyone. |

### ACL Revocation Guarantee
In Zama FHEVM, ACL permissions are bound to specific ciphertext handle IDs. When `vaultOwner` calls `revokeAuditorAccess(auditor)`:
1. `auditorExpiry[vaultOwner][auditor]` is immediately set to `0`.
2. `CipherVaultGovernor` re-randomizes `spentToday`, `lastStatus`, and `lastAttemptedAmount` in storage via homomorphic zero-addition (`FHE.add(handle, FHE.asEuint64(0))` / `FHE.asEuint8(0)`), producing brand-new ciphertext handles.
3. `_syncCompliancePermissions` grants `FHE.allow` on the new handles **only** to `vaultOwner` and remaining valid auditors (`isAuditorValid == true`), ensuring the revoked auditor cannot decrypt any current or future vault state.

---

## 5. Official Zama BSC Testnet (`Chain ID: 97`) Contracts

| Contract | Role | Address (BNB Smart Chain Testnet — Chain ID `97`) |
| :--- | :--- | :--- |
| **`CipherVaultGovernor`** | CipherVault FHE Spend Governor, Dark Orders & EIP-712 Firewall (v2 Audit-Hardened) | [`0x7802F0fce2b5AeB6EE80aAa575699DB1040b898e`](https://testnet.bscscan.com/address/0x7802F0fce2b5AeB6EE80aAa575699DB1040b898e) ([Deploy Tx](https://testnet.bscscan.com/tx/0x58d0815830ae50f1c11c3adfb13e0376ae0a76e4c48da3bbbaacfd0672d43384) · [Sourcify Verified](https://repo.sourcify.dev/97/0x7802F0fce2b5AeB6EE80aAa575699DB1040b898e)) |
| **`cUSDCMock`** | Official Zama ERC-7984 Confidential USDC | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| **`USDCMock`** | Underlying ERC-20 Testnet USDC (6 decimals) | [`0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`](https://testnet.bscscan.com/address/0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC) |
| **`WrappersRegistry`** | Official Zama ERC-7984 Wrapper Registry | [`0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43`](https://testnet.bscscan.com/address/0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43) |
| **`ACL`** | Zama Access Control List | [`0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`](https://testnet.bscscan.com/address/0x9Adac873Ae2f737AF011f0778305Cff0B220ac36) |
| **`FHEVMExecutor`** | Zama FHE Coprocessor Executor | [`0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08`](https://testnet.bscscan.com/address/0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08) |
| **`InputVerifier`** | Zama ZKPoK Encrypted Input Verifier | [`0xDd378841F0125656b97818d9d371e1027Df4c424`](https://testnet.bscscan.com/address/0xDd378841F0125656b97818d9d371e1027Df4c424) |
| **`KMSVerifier`** | Zama Key Management System Verifier | [`0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB`](https://testnet.bscscan.com/address/0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB) |
| **`DecryptionGateway`** | Zama Decryption Gateway | [`0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478`](https://testnet.bscscan.com/address/0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478) |

- **Primary RPC:** `https://bsc-testnet-rpc.publicnode.com`
- **Fallback RPC:** `https://bsc-testnet.drpc.org`
- **Zama Testnet Relayer:** `https://relayer.testnet.zama.org`

---

## 6. Repository Structure

```text
ciphervault/
├── packages/
│   ├── contracts/   # CipherVaultGovernor.sol, ZamaBscConfig, Hardhat FHEVM tests & BSC Testnet deploy script
│   └── agent/       # Express REST API (:4000), PUSH-skipping EVM bytecode scanner, EIP-712 signer & Red-Team lab
├── apps/
│   └── web/         # React + Vite + Tailwind + Wagmi dashboard (Split-Screen Cipher View + 4 interactive tabs)
├── docs/
│   ├── INTERFACE_SPEC.md            # Single source of truth for addresses, EIP-712 types, status codes & REST API
│   ├── SECURITY_QA_AUDIT_REPORT.md  # Adversarial FHEVM, Smart Contract & AppSec QA Audit Report (33/33 tests)
│   └── HACKQUEST_SUBMISSION_PACK.md # Ready-to-submit HackQuest form answers, X launch thread & 3-min pitch script
├── LICENSE          # MIT License
└── README.md
```

---

## 7. Quick Start

> **Prerequisites:** Node.js `>= 20`, npm `>= 10`.

### 1. Smart Contracts (`packages/contracts`)
Compile `CipherVaultGovernor.sol`, export the shared ABI, run the full FHEVM test suite (branchless cap clamping, dark orders, EIP-712 firewall verification, and auditor handle-rotation revocation), or deploy to BSC Testnet:

```bash
cd packages/contracts
npm install
npm run compile
npm test

# Optional: Deploy & verify on BNB Smart Chain Testnet (requires DEPLOYER_PRIVATE_KEY in .env with tBNB)
cp .env.example .env
npm run deploy:bscTestnet
npm run verify:bscTestnet
```

### 2. AI Agent & Pre-Trade Security Firewall API (`packages/agent`)
Run unit tests (bytecode scanner, prompt-injection guard, EIP-712 signing) and start the local firewall & agent server on `http://localhost:4000`:

```bash
cd packages/agent
npm install
npm test
npm run dev
```

### 3. Web Dashboard (`apps/web`)
Start the Vite frontend on `http://localhost:5173` (or build for production):

```bash
cd apps/web
npm install
npm run dev

# Production typecheck + bundle verification
npm run build
```

### Interactive Judge Sandbox Mode vs. Live BSC Testnet Wallet Mode
CipherVault's dashboard supports **two seamless operating modes** in the top header so judges can evaluate the full cryptographic workflow immediately:
- **Interactive Judge Sandbox Mode (Default — Zero Setup):** Works out of the box without needing tBNB or a configured browser wallet. Lets judges test the always-visible **Split-Screen BscScan Ciphertext vs. Owner EIP-712 Decrypted View**, configure encrypted `euint64` spend caps, chat with the AI treasury agent, place & trigger Dark Limit Orders, grant/revoke selective auditor access, and fire all **4 Red-Team Attack Lab vectors** (`prompt_injection_drain`, `honeypot_contract`, `unverified_proxy`, `budget_overflow_clamp`) against the live `packages/agent` firewall API.
- **Live BSC Testnet Wallet Mode (Chain ID 97):** Connect MetaMask / Rabby / Binance Web3 Wallet on BNB Smart Chain Testnet (`97`) to wrap `USDCMock -> cUSDCMock`, call `setOperator(CipherVaultGovernor, until)`, submit live FHE-encrypted `configureVault` / `executeConfidentialPayment` / `createDarkOrder` transactions, and verify ciphertext handles directly on `testnet.bscscan.com`.

---

## 8. Roadmap to Q1 2027 Zama BNB Chain Mainnet Launch

| Phase | Target Window | Milestones |
| :--- | :--- | :--- |
| **Phase 1 — Hackathon MVP (Complete)** | Q4 2026 | `CipherVaultGovernor.sol` on BSC Testnet (97) integrated with official Zama `cUSDCMock`, PUSH-skipping EVM bytecode firewall with EIP-712 attestations, branchless `euint64` spend caps, Dark Limit Orders, selective auditor disclosure, and 4-vector Red-Team Lab. |
| **Phase 2 — Multi-Agent & Institutional Hardening** | Jan–Feb 2027 | Multi-sig / Safe owner support, Chainlink/Pyth signed oracle feeds for autonomous Dark Order keepers, multi-token ERC-7984 vault support (`cBNB`, `cUSDT`, `cETH`), and external smart-contract + FHE side-channel security audit. |
| **Phase 3 — Zama BNB Chain Mainnet Launch** | Q1 2027 | Production deployment on BNB Smart Chain Mainnet alongside Zama FHEVM Mainnet launch, SDK release (`@ciphervault/sdk`) for ERC-7984 AI agent frameworks, and decentralized threshold firewall signers. |

---

## License

Released under the [MIT License](./LICENSE).
