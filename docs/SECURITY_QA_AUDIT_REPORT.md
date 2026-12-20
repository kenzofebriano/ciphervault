# CipherVault — Adversarial Security, FHEVM & QA Audit Report

**Audit Date:** December 2026  
**Target Track:** Zama — Confidential Onchain Finance on BNB Smart Chain Testnet (Chain ID `97`)  
**Live Hardened v2 Contract (`Chain ID 97`):** [`0x7802F0fce2b5AeB6EE80aAa575699DB1040b898e`](https://testnet.bscscan.com/address/0x7802F0fce2b5AeB6EE80aAa575699DB1040b898e) · [Deploy Tx](https://testnet.bscscan.com/tx/0x58d0815830ae50f1c11c3adfb13e0376ae0a76e4c48da3bbbaacfd0672d43384) · [Verified on Sourcify](https://repo.sourcify.dev/97/0x7802F0fce2b5AeB6EE80aAa575699DB1040b898e)  
**Audited Components:**
- **Smart Contracts (`packages/contracts`):** `CipherVaultGovernor.sol`, `ZamaBscConfig.sol`, `scripts/deploy.ts`, `test/CipherVaultGovernor.test.ts` (`@fhevm/solidity@0.11.1`, `@openzeppelin/confidential-contracts@0.5.3`, `@openzeppelin/contracts@^5.6.1`)
- **AI Agent & Pre-Trade Security Firewall (`packages/agent`):** `scanner.ts`, `attestation.ts`, `promptGuard.ts`, `intentEngine.ts`, `server.ts`, `config.ts`, `simulator.ts`
- **Web Dashboard & Deployment (`apps/web`):** `VaultContext.tsx`, `agentApi.ts`, `fheClient.ts`, `AgentFirewallTab.tsx`, `VaultPolicyTab.tsx`, `DarkOrdersAuditorTab.tsx`, `RedTeamLabTab.tsx`, `PitchDeckView.tsx`, `ErrorBoundary.tsx`, `vercel.json`
- **Repository & OSINT Hygiene:** Full Git commit history (`git log -p --all`), `.gitignore`, `.env.example` templates

---

## 1. Executive Summary

CipherVault underwent an internal multi-specialist adversarial security & QA audit spanning **Zama FHEVM homomorphic access control (ACL)**, **ERC-7984 confidential token mechanics**, **EIP-712 cryptographic signature isolation**, **EVM bytecode analysis**, **LLM prompt-injection resilience**, **frontend web security headers (CSP / COOP / COEP)**, and **offensive-OSINT secret scanning**.

Every actionable finding identified during the review was **remediated in code and locked down with automated regression tests**, expanding automated test coverage from `23` tests to **`33/33` passing security & functional tests** (`12/12` Zama FHEVM contract tests + `21/21` Firewall & Agent security tests).

| Audit Domain | Critical | High | Medium | Low | Status |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Smart Contracts & Zama FHEVM (`packages/contracts`)** | 0 | 2 | 3 | 4 | **100% Remediated & Verified (`12/12` Tests)** |
| **Firewall API & AI Agent (`packages/agent`)** | 1 | 4 | 3 | 1 | **100% Remediated & Verified (`21/21` Tests)** |
| **Frontend dApp & Vercel Headers (`apps/web`)** | 0 | 1 | 2 | 1 | **100% Remediated & Verified (`tsc` + `vite build`)** |
| **Git Commit History & OSINT Secret Scan** | 0 | 0 | 0 | 0 | **Clean (`0` Secrets, `0` API Keys, `0` PII)** |

---

## 2. Confirmed Cryptographic & Architectural Security Guarantees

1. **Non-Custodial ERC-7984 Delegation Isolation:**
   - User balances remain in `vaultOwner`'s wallet; `CipherVaultGovernor` holds zero custody and never grants `setOperator` to the AI agent.
   - Outbound settlements grant `FHE.allowTransient(clampedAmount, address(vault.token))` for single-transaction scope immediately prior to `confidentialTransferFrom`.
2. **ZKPoK Input Proof Binding (`FHE.fromExternal`):**
   - All external encrypted inputs (`encMaxPerTx`, `encDailyCap`, `encAmount`, `encTriggerPrice`) are verified via `FHE.fromExternal(handle, inputProof)`, binding ciphertexts to `(address(CipherVaultGovernor), msg.sender)` and preventing cross-user or cross-contract ciphertext replay.
3. **Branchless Side-Channel Resistance & Underflow-Safe Budget Arithmetic:**
   - Policy checks (`FHE.le`, `FHE.and`, `FHE.select`) clamp over-budget spends and unmet dark-order triggers to `euint64(0)` without reverting, closing revert-oracle binary-search attacks.
   - `_computeRemainingDaily` guards `FHE.sub(vault.dailyCap, vault.spentToday)` with `FHE.ge` + `FHE.select` so mid-day policy reductions below `spentToday` clamp cleanly to `0` instead of wrapping modulo $2^{64}$.
4. **Complete Persistent `FHE.allowThis` & Selective 3-of-5 Auditor Revocation:**
   - Every homomorphic mutation restores `FHE.allowThis` and `FHE.allow(..., vaultOwner)`, preventing live-network ACL lockouts while keeping `vault.agent` blind to policy thresholds and clamp status codes.
   - Auditors receive `FHE.allow` strictly on `spentToday`, `lastStatus`, and `lastAttemptedAmount` (never `maxPerTx`, `dailyCap`, or `DarkOrder` terms). Both `revokeAuditorAccess` and `pruneExpiredAuditor` evict the auditor and re-randomize all three compliance handles via `FHE.add(handle, 0)`.
5. **Zero XSS Sinks & Clean Full-History OSINT Posture:**
   - Zero occurrences of `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `javascript:` URLs across `apps/web`.
   - Full `git log -p --all` inspection confirmed zero `.env` files, zero real private keys, zero API tokens, and zero personal machine paths or personal emails.

---

## 3. Smart Contract & FHEVM Findings & Remediations (`packages/contracts`)

| ID | Severity | Finding Summary | Remediation Applied |
| :--- | :---: | :--- | :--- |
| **`SC-HIGH-01`** | **High** | `executeDarkOrder` accepted unauthenticated `currentMarketPrice` calldata from `vault.agent`, allowing a compromised agent key to pass `0` or `UINT64_MAX` to bypass encrypted `triggerPrice`. | Rejected `0` and `type(uint64).max` (`InvalidMarketPrice()`); added configurable on-chain Chainlink/Binance `IAggregatorV3` verification (`configurePriceOracle` with staleness & bps deviation checks) plus `DARK_ORDER_ATTESTATION_TYPEHASH` (`executeDarkOrderWithPriceAttestation` & `setRequireSignedDarkOrderPrice`) binding `(orderId, currentMarketPrice)` to `firewallSigner`. |
| **`SC-HIGH-02`** | **High** | `executeDarkOrder` did not re-verify `order.token == address(vault.token)` if `vaultOwner` switched tokens via `configureVault`, enabling cross-token settlement against an old-token EIP-712 attestation. | Added `if (order.token != address(vault.token)) revert TokenMismatch(address(vault.token), order.token);` in `_loadAndValidateDarkOrder`. |
| **`SC-MED-01`** | **Medium** | OpenZeppelin ERC-7984 `confidentialTransferFrom` silently transfers `0` (without reverting) on insufficient token balance, while `vault.lastStatus` previously recorded `STATUS_EXECUTED (1)` / `STATUS_DARK_ORDER_FILLED (4)`. | Added `STATUS_INSUFFICIENT_BALANCE = 6` and reconciled `vault.lastStatus` post-settlement via `FHE.select(FHE.eq(transferred, clampedAmount), status, FHE.asEuint8(6))` across payments and dark orders. |
| **`SC-MED-02`** | **Medium** | Shared `RiskAttestation` across direct payments and dark orders allowed cross-endpoint substitution when `requireSignedDarkOrderPrice` was not enabled. | Introduced distinct `DARK_ORDER_ATTESTATION_TYPEHASH` binding `orderId` and `currentMarketPrice` alongside `setRequireSignedDarkOrderPrice(true)`. |
| **`SC-MED-03`** | **Medium** | `revokeAuditorAccess` zeroed `auditorExpiry` without removing the address from `_vaultAuditors`, causing permanent `MaxAuditorsReached()` exhaustion after 16 historical auditors. | Implemented swap-and-pop eviction from `_vaultAuditors` and cleared `_isTrackedAuditor` inside `revokeAuditorAccess`, verified by a >16-auditor rotation regression test. |
| **`SC-LOW-01`** | **Low** | Passively expired auditors retained `persistAllowed` on idle compliance handles until the next vault transaction rotated them. | Added permissionless `pruneExpiredAuditor(vaultOwner, auditor)` allowing immediate eviction and 3-handle `FHE.add(handle, 0)` re-randomization as soon as `block.timestamp > auditorExpiry`. |
| **`SC-LOW-02`** | **Low** | Policy/admin entrypoints lacked `nonReentrant` against malicious hooked `IERC7984` callbacks, and counters updated post-transfer. | Added `nonReentrant` to all state-mutating external functions and incremented `vault.txCount` / `order.executionAttempts` prior to `_settleConfidentialTransfer`. |
| **`SC-LOW-03`** | **Low** | Daily spend reset timestamp drifted forward (`lastDayTimestamp = block.timestamp`) after idle periods. | Aligned `lastDayTimestamp` to deterministic UTC midnight boundaries: `uint48((block.timestamp / 1 days) * 1 days)`. |
| **`SC-LOW-04`** | **Low** | `scripts/deploy.ts` hardcoded `deployments/bscTestnet.json` and overwrote `apps/web/.env` even on local test networks. | Parameterized manifest output to `deployments/${network.name}.json` with `Number(net.chainId)` and gated `apps/web/.env` sync strictly to `net.chainId === 97n`. |

---

## 4. AppSec, Firewall API & Frontend QA Remediations (`packages/agent` & `apps/web`)

| ID | Severity | Finding Summary | Remediation Applied |
| :--- | :---: | :--- | :--- |
| **`APP-CRIT-01`** | **Critical** | `scanner.ts` failed **open** (`SAFE 12/100` + signed EIP-712 attestation) when live BSC Testnet `eth_getCode` timed out (`RPC_UNAVAILABLE`). | Changed `RPC_UNAVAILABLE` handling on unverified targets to **fail closed** (`verdict: "BLOCKED"`, `riskScore: 75`, `attestation: null`, `bytecode-inspection: FAIL`). |
| **`APP-HIGH-01`** | **High** | REST endpoints accepted arbitrary caller-supplied `chainId` and zero `governorAddress`, creating a cross-chain EIP-712 signing oracle risk. | Enforced `body.chainId === config.chainId` and rejected zero `verifyingContract` / malformed `nonce` / invalid `uint48` `expiry` in both `server.ts` and `attestation.ts`. |
| **`APP-HIGH-02`** | **High** | Regex prompt-injection guard could be bypassed via Unicode NFKC fullwidth characters, zero-width joiners, Cyrillic/Greek homoglyphs, or punctuation separators; Gemini fallback passed API key in URL query string and ran on `BLOCKED` prompts. | Added `canonicalizePrompt()` (NFKC normalization, zero-width/control stripping, Cyrillic/Greek homoglyph folding, separator collapsing), skipped Gemini on `BLOCKED` verdicts, moved API key to `x-goog-api-key` header, isolated `systemInstruction`, and rejected any LLM output introducing unverified `0x` addresses. |
| **`APP-HIGH-03`** | **High** | `1mb` JSON body limit, unbounded `prompt` length, and no IP rate limiting exposed RPC/LLM endpoints to DoS abuse. | Tightened body limit to `32kb`, capped `prompt.length <= 1500`, and added bounded-Map IP rate limiting (`60 req/min`) plus `X-Content-Type-Options: nosniff` & `Cache-Control: no-store`. |
| **`APP-HIGH-04`** | **High** | Bytecode analyzer did not inspect EIP-1967 implementation storage slots, missed `CALLCODE (0xf2)` / `CREATE2 (0xf5)` / `PUSH3` selectors, and scored standalone `SELFDESTRUCT` as `CAUTION (53)`. | Added live depth-1 `eth_getStorageAt` EIP-1967 implementation bytecode scanning, byte-aligned proxy marker checks, `CALLCODE`/`CREATE2`/`PUSH3` detection, and raised `SELFDESTRUCT` to `+50` (`BLOCKED`). |
| **`APP-HIGH-05`** | **High** | Frontend `agentApi.ts` fabricated zero-signature `RiskAttestation` objects when `attestation` was `null` on `BLOCKED` scans, displaying `"Signed EIP-712 RiskAttestation"` on malicious targets. | Made `FirewallScanResponse.attestation` nullable (`null` on all `BLOCKED` verdicts), blocked `ZERO_ADDRESS` (`riskScore: 100`), and updated `AgentFirewallTab.tsx` to display an explicit **"EIP-712 RiskAttestation Withheld — Target Blocked"** notice. |
| **`APP-MED-01`** | **Medium** | `apps/web/vercel.json` configured COOP/COEP without clickjacking, CSP, HSTS, or `Permissions-Policy` headers. | Added `Content-Security-Policy` (`frame-ancestors 'none'`, `'wasm-unsafe-eval'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security`. |
| **`APP-MED-02..04`** | **Medium** | Demo-key detection drift on malformed env vars, verbose 500 error strings, and negative/overflow/multi-address prompt parsing edge cases. | Hardened `config.ts` production demo-key guard, added `400`/`413` Express error handlers, rejected negative/`>6`-decimal/`>uint64` amounts, and disambiguated multi-address prompts via `\bto\s+0x...`. |
| **`APP-MED-05` & `LOW-02`** | **Medium** | Live `approve -> wrap` lacked intermediate receipt confirmation, async wallet rejections lacked `catch` handlers, and `<App />` lacked an `ErrorBoundary`. | Awaited `waitForTransactionReceipt` on `approve` before `wrap`, added `try/catch/finally` user notifications across all `VaultContext` mutations, wired live on-chain `executeDarkOrder`, wrapped `<App />` in `ErrorBoundary`, and enforced `rel="noopener noreferrer"`. |

---

## 5. Verification Commands

```bash
# 1. Zama FHEVM Smart Contract & Adversarial Regression Suite (12/12 tests)
npm test --prefix packages/contracts

# 2. Pre-Trade Bytecode Firewall, Prompt Guard & API Security Suite (21/21 tests)
npm test --prefix packages/agent

# 3. Frontend TypeScript Strict Check & Production Bundle Build
npm run build --prefix apps/web
```
