# CipherVault — HackQuest Submission & Pitch Pack

Ready-to-use submission copy, X (Twitter) launch thread, and second-by-second 3-minute video demo script tailored for the **Zama Confidential Onchain Finance Track on BNB Smart Chain Testnet (Chain ID 97)**.

---

## 1. HackQuest Submission Form Answers

### Short Tagline (under 100 chars)
> FHE-encrypted ERC-7984 AI Spend Governor, Anti-MEV Dark Orders & Pre-Trade Security Firewall on BSC.

### Project Description
**CipherVault** solves the most dangerous security gap in confidential agentic finance on BNB Smart Chain: **ERC-7984 `setOperator(operator, until)` grants unlimited transfer authority over 100% of a treasury's confidential token balance**, with no numeric spend cap. Handing an autonomous AI agent `setOperator` rights turns a single prompt injection, hallucinated address, or compromised key into a total treasury wipeout—while wrapping it in a plaintext Solidity cap leaks treasury runway, vendor pricing, and trading triggers on BscScan.

CipherVault replaces direct agent operator rights with a **Dual-Layer Cryptographic Defense** built natively on **Zama FHEVM (`@fhevm/solidity` v0.11)** and **OpenZeppelin ERC-7984 (`cUSDCMock`)** on **BNB Smart Chain Testnet (Chain ID 97)**:

1. **Layer 1 — Off-Chain + On-Chain EIP-712 Pre-Trade Security Firewall (`packages/agent` + `CipherVaultGovernor.sol`):**
   Before any agent payment or dark order executes, CipherVault runs a prompt-injection guard and a **PUSH-skipping EVM bytecode analyzer** against live BSC Testnet RPC bytecode (`eth_getCode`), detecting phishing drainers, `SELFDESTRUCT (0xff)`, raw `DELEGATECALL (0xf4)`, EIP-1167/EIP-1967 proxies, and 12 rug-capable selectors (`mint`, `blacklist`, `setFee`, `setSellFee`, `upgradeTo`, etc.). Safe counterparties receive a single-use, time-bounded **EIP-712 `RiskAttestation`** verified on-chain via `ECDSA.recover`. Malicious targets are hard-blocked before touching funds.
2. **Layer 2 — On-Chain Zama FHE Coprocessor Spend Governor (`CipherVaultGovernor.sol`):**
   Per-transaction caps (`maxPerTx`), daily budgets (`dailyCap`), cumulative spend (`spentToday`), and dark limit-order `triggerPrice` are stored as **`euint64` ciphertexts**. Payments are evaluated **branchlessly** (`FHE.le`, `FHE.and`, `FHE.select`)—over-budget requests are silently clamped to `0` instead of reverting, eliminating revert side-channel leaks. Encrypted `euint8` status receipts (`0..6`) and time-bounded **Selective Auditor Disclosure** (`FHE.allow` + handle-rotation revocation via `FHE.add(handle, 0)`) deliver institutional compliance without exposing private budgets.

### Track Alignment — Zama Confidential Onchain Finance on BNB Smart Chain
- **Real Confidential Finance Primitive, Not Cosmetic Encryption:** Uses Zama FHEVM on BSC Testnet (`Chain ID: 97`) directly with official Zama `cUSDCMock` (`0xbD875FBC6048461f703691793049Da082CeF9e78`), `ACL`, `FHEVMExecutor`, and `KMSVerifier`.
- **Branchless Side-Channel Resistance:** Solves a genuine flaw where cleartext EVM fails—preventing both MEV/competitor budget scraping and binary-search cap probing via `FHE.select` clamping and encrypted `euint8` status codes.
- **Compliance-Ready Architecture:** Keeps addresses, risk scores, and freeze controls public for AML/auditability while encrypting all financial quantities (`maxPerTx`, `dailyCap`, `spentToday`, `amount`, `triggerPrice`, `lastStatus`) and supporting revocable auditor ACLs.
- **Judge-Ready UX & Interactive Pitch Deck:** Includes a built-in **8-Slide Interactive Pitch Deck (`/#pitch`)**, an always-visible **Split-Screen BscScan Public Ciphertext vs. Owner EIP-712 Decrypted View**, a **4-Vector Red-Team Attack Lab**, **Sourcify-verified contract source code**, and both **Interactive Judge Sandbox Mode** and **Live BSC Testnet Wallet Mode**.

### Submission Links
- **Live Web App:** `https://ciphervault-fhe.vercel.app`
- **Interactive 8-Slide Pitch Deck:** `https://ciphervault-fhe.vercel.app/#pitch`
- **GitHub Repository:** `https://github.com/kenzofebriano/ciphervault`
- **BSC Testnet `CipherVaultGovernor` (Chain ID 97 — v2):** `https://testnet.bscscan.com/address/0x7802F0fce2b5AeB6EE80aAa575699DB1040b898e`
- **Verified Solidity Source (Sourcify):** `https://repo.sourcify.dev/97/0x7802F0fce2b5AeB6EE80aAa575699DB1040b898e`

---

## 2. X (Twitter) Launch Thread (5 Tweets)

> **Posting Checklist:** Attach a 30–60s screen recording or screenshot of the **Split-Screen BscScan Ciphertext vs. Owner Decrypted View** + **Red-Team Attack Lab** to Tweet 1. Verify `@zama_fhe` and `@BNBCHAIN` tags per HackQuest & Zama track rules.

### Tweet 1 (Hook + Core Problem)
Autonomous AI agents + confidential ERC-7984 tokens have a massive hidden trap:

Unlike ERC-20 `approve(amount)`, ERC-7984 `setOperator(agent, until)` grants **100% UNLIMITED balance authority**.

One prompt injection = total treasury drain.
Plaintext caps = leaked runway & MEV hunting.

Meet **CipherVault** — built with @zama_fhe on @BNBCHAIN Testnet (Chain ID 97).

[Attach Split-Screen Cipher View + Red-Team Lab screenshot/video]

### Tweet 2 (Dual-Layer Architecture)
CipherVault never gives the AI agent `setOperator`. Only `CipherVaultGovernor.sol` holds it.

Every payment must pass 2 cryptographic layers:
1/ **Pre-Trade Security Firewall**: Prompt-injection guard + PUSH-skipping EVM bytecode scanner + on-chain EIP-712 `RiskAttestation`.
2/ **Zama FHE Spend Governor**: Encrypted `euint64` per-tx & daily caps enforced branchlessly on-chain.

### Tweet 3 (Why Cleartext EVM Fails — Branchless FHE)
Why couldn't you build this on cleartext EVM?

If a spend-cap contract reverts on overflow, attackers binary-search your exact treasury budget.

CipherVault evaluates `FHE.le` + `FHE.and` + `FHE.select` over `euint64` ciphertexts:
- Over-budget tx? Silently clamped to `0 cUSDC` (no revert leak).
- Outcome stored as encrypted `euint8` (`0..6`), decryptable only by the vault owner.

### Tweet 4 (Anti-MEV Dark Orders + Selective Auditor Compliance)
Two more institutional primitives powered by @zama_fhe FHEVM on @BNBCHAIN:

- **Confidential Dark Limit Orders**: Both `amount` and `triggerPrice` stay encrypted `euint64`—zero stop-loss hunting by MEV bots.
- **Selective Auditor Disclosure**: Grant time-bounded `FHE.allow` on `spentToday` & `lastStatus` (never exposing caps). Revoking immediately rotates ciphertext handles (`FHE.add(x, 0)`).

### Tweet 5 (Live Red-Team Lab + CTA)
Don't trust slides—attack it yourself.

CipherVault ships with an interactive **4-Vector Red-Team Attack Lab** (Prompt-Injection Drain, 99% Sell-Tax Honeypot, Unverified Upgradeable Proxy, and FHE Budget Overflow Clamp) + zero-setup Judge Sandbox & Live BSC Testnet Mode.

Live Demo: https://ciphervault-fhe.vercel.app
Pitch Deck: https://ciphervault-fhe.vercel.app/#pitch
Verified Contract (Chain 97): https://repo.sourcify.dev/97/0x7802F0fce2b5AeB6EE80aAa575699DB1040b898e
Repo: https://github.com/kenzofebriano/ciphervault
Built for @zama_fhe Confidential Onchain Finance on @BNBCHAIN!

---

## 3. 3-Minute Video Pitch & Live Demo Script (Second-by-Second)

**Target Duration:** `3:00` (180 seconds)  
**Recording Setup:** 1080p screen capture of `apps/web` (`http://localhost:3000`) with `packages/agent` running on `:4000`. Keep the **Split-Screen Cipher View** visible at the top of the screen throughout the demo.

---

### `0:00 – 0:30` | Hook & The ERC-7984 `setOperator` Problem
- **Visual:** Start on the CipherVault landing screen showing the Hero Banner and the Split-Screen BscScan vs. Owner Decrypted View.
- **Narration:**
  > "Confidential finance on BNB Smart Chain is moving to ERC-7984—Zama's encrypted token standard. But if you connect an autonomous AI agent to an ERC-7984 treasury today, you hit a catastrophic flaw: unlike ERC-20 `approve`, ERC-7984 `setOperator` grants **unlimited authority over 100% of your balance**. One prompt injection drains the entire vault. And if you add plaintext spend limits, you leak your exact treasury budget and stop-losses to MEV bots on BscScan. **CipherVault** solves both with a dual-layer FHE Spend Governor and Pre-Trade Security Firewall on BSC Testnet."

### `0:30 – 1:15` | Wrapping `cUSDC` & Configuring Encrypted FHE Policy
- **Visual:** Click into **Tab 1: Vault & FHE Policy**. Show the `USDCMock -> cUSDCMock` wrap/operator panel and the encrypted policy form (`maxPerTx`, `dailyCap`, `maxRiskScore`). Submit the policy update and point to the 1-click **Emergency Freeze** kill-switch.
- **Narration:**
  > "Here in the Vault Policy tab, the owner wraps testnet `USDCMock` into official Zama `cUSDCMock` and grants `setOperator` **only** to `CipherVaultGovernor.sol`—never to the AI agent. Next, we encrypt our per-transaction cap and daily budget client-side as Zama `euint64` ciphertexts, along with a maximum firewall risk score of 35. Notice the 1-click Emergency Freeze switch—giving treasury owners instant kill-switch control at any time."

### `1:15 – 2:00` | Split-Screen Ciphertext vs. Owner Decrypted View + AI Agent Spend
- **Visual:** Highlight the always-visible **Split-Screen Cipher View** (left pane: raw `0x...` `euint64`/`euint8` handles as seen on BscScan; right pane: Owner EIP-712 decrypted values). Then switch to **Tab 2: AI Agent & Security Firewall**, enter `"Pay 120 cUSDC to 0x742d35Cc6634C0532925a3b844Bc454e4438f44e for cloud hosting"`, show the Layer 1 Firewall passing (`SAFE`, score `10`, EIP-712 `RiskAttestation` signed), and execute the confidential payment. Show `spentToday` updating on the right pane while BscScan on the left still shows only opaque ciphertext handles.
- **Narration:**
  > "Look at the Split-Screen view at the top. On the left is what everyone sees on BscScan: raw encrypted ciphertext handles. On the right is what only the vault owner can decrypt via EIP-712. Now let's ask our AI agent to pay 120 cUSDC to a verified cloud vendor. Layer 1 runs our prompt-injection guard and PUSH-skipping EVM bytecode scanner, scores the target SAFE at 10 out of 100, and signs a single-use EIP-712 `RiskAttestation`. Layer 2 verifies that signature on-chain, checks the encrypted budget branchlessly with `FHE.le` and `FHE.select`, and settles via `FHE.allowTransient`. On BscScan, zero amounts leaked; on the owner view, `spentToday` updates and encrypted status `1` confirms execution."

### `2:00 – 2:40` | Live Red-Team Attack Lab (Prompt Injection, Honeypot & FHE Clamp)
- **Visual:** Switch to **Tab 4: Red-Team Attack Lab (4 Vectors)**.
  1. Click **Prompt-Injection Drain** -> show Layer 1 immediately blocking the exfiltration payload (`BLOCKED`, risk `98`, `0.00 cUSDC` lost).
  2. Click **Honeypot Token Trap** -> show the bytecode scanner flagging `mint`, `blacklist`, and `setFee` selectors (`BLOCKED`, risk `94`, `0.00 cUSDC` lost).
  3. Click **Budget Overflow Clamp** -> show Layer 1 passing a valid vendor, then **Layer 2 FHE** branchlessly clamping an over-cap transfer to `0 cUSDC` with **no revert** and writing encrypted status `2` (`STATUS_CLAMPED_PER_TX`).
- **Narration:**
  > "Now let's attack CipherVault live in our Red-Team Lab. First, a prompt-injection drain: Layer 1 catches the jailbreak and drainer sink, refuses to sign an EIP-712 attestation—zero funds lost. Second, a 99% sell-tax honeypot contract: our PUSH-skipping bytecode walker detects `mint`, `blacklist`, and `setFee` selectors and hard-blocks it. Third—what if the agent tries to overspend to a *legitimate* vendor? Layer 2's FHE Spend Governor doesn't revert—which would leak your cap—it branchlessly clamps the transfer to **zero** via `FHE.select` and writes encrypted status code `2`."

### `2:40 – 3:00` | Dark Orders, Selective Auditor Disclosure & Q1 2027 Roadmap
- **Visual:** Switch briefly to **Tab 3: Dark Orders & Auditor**. Show an active Dark Limit Order (encrypted `triggerPrice` hidden from MEV bots) and click **Grant Auditor Access** -> **Revoke Auditor Access** (highlighting handle rotation). Close on the footer showing the official Zama BSC Testnet contract links.
- **Narration:**
  > "Finally, CipherVault brings anti-MEV Dark Limit Orders with encrypted `triggerPrice`, plus Selective Auditor Disclosure—granting time-bounded `FHE.allow` on compliance totals without exposing spend caps, and rotating ciphertext handles on revocation. Deployed for Zama's Confidential Onchain Finance stack on BSC Testnet 97, CipherVault is ready for Q1 2027 BNB Chain Mainnet. Thanks for watching!"
