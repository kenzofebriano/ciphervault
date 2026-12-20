import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { Contract } from "ethers";

const USDC = (amount: number): bigint => BigInt(Math.round(amount * 1_000_000));

const RISK_ATTESTATION_TYPES = {
  RiskAttestation: [
    { name: "vaultOwner", type: "address" },
    { name: "token", type: "address" },
    { name: "recipient", type: "address" },
    { name: "riskScore", type: "uint8" },
    { name: "expiry", type: "uint48" },
    { name: "nonce", type: "bytes32" },
  ],
};

const DARK_ORDER_ATTESTATION_TYPES = {
  DarkOrderAttestation: [
    { name: "orderId", type: "uint256" },
    { name: "vaultOwner", type: "address" },
    { name: "token", type: "address" },
    { name: "recipient", type: "address" },
    { name: "currentMarketPrice", type: "uint64" },
    { name: "riskScore", type: "uint8" },
    { name: "expiry", type: "uint48" },
    { name: "nonce", type: "bytes32" },
  ],
};

const STATUS_NONE = 0n;
const STATUS_EXECUTED = 1n;
const STATUS_CLAMPED_PER_TX = 2n;
const STATUS_CLAMPED_DAILY_CAP = 3n;
const STATUS_DARK_ORDER_FILLED = 4n;
const STATUS_DARK_ORDER_SKIPPED = 5n;
const STATUS_INSUFFICIENT_BALANCE = 6n;
const UINT64_MAX = (1n << 64n) - 1n;

describe("CipherVaultGovernor", function () {
  let owner: HardhatEthersSigner;
  let agent: HardhatEthersSigner;
  let firewallSigner: HardhatEthersSigner;
  let merchant: HardhatEthersSigner;
  let auditor: HardhatEthersSigner;
  let outsider: HardhatEthersSigner;

  let token: Contract;
  let governor: Contract;
  let tokenAddress: string;
  let governorAddress: string;
  let nonceCounter = 0;

  function nextNonce(): string {
    nonceCounter += 1;
    return ethers.id(`ciphervault-test-nonce-${nonceCounter}`);
  }

  async function signRiskAttestation(params: {
    signer?: HardhatEthersSigner;
    vaultOwner?: string;
    tokenAddr?: string;
    recipient: string;
    riskScore?: number;
    expiry?: number;
    nonce?: string;
  }) {
    const activeSigner = params.signer ?? firewallSigner;
    const now = await time.latest();
    const attestation = {
      vaultOwner: params.vaultOwner ?? owner.address,
      token: params.tokenAddr ?? tokenAddress,
      recipient: params.recipient,
      riskScore: params.riskScore ?? 12,
      expiry: params.expiry ?? now + 3600,
      nonce: params.nonce ?? nextNonce(),
    };

    const net = await ethers.provider.getNetwork();
    const domain = {
      name: "CipherVaultGovernor",
      version: "1",
      chainId: Number(net.chainId),
      verifyingContract: governorAddress,
    };

    const signature = await activeSigner.signTypedData(
      domain,
      RISK_ATTESTATION_TYPES,
      attestation
    );

    return { ...attestation, signature };
  }

  async function signDarkOrderAttestation(params: {
    signer?: HardhatEthersSigner;
    orderId: bigint | number;
    vaultOwner?: string;
    tokenAddr?: string;
    recipient: string;
    currentMarketPrice: bigint | number;
    riskScore?: number;
    expiry?: number;
    nonce?: string;
  }) {
    const activeSigner = params.signer ?? firewallSigner;
    const now = await time.latest();
    const attestation = {
      orderId: BigInt(params.orderId),
      vaultOwner: params.vaultOwner ?? owner.address,
      token: params.tokenAddr ?? tokenAddress,
      recipient: params.recipient,
      currentMarketPrice: BigInt(params.currentMarketPrice),
      riskScore: params.riskScore ?? 12,
      expiry: params.expiry ?? now + 3600,
      nonce: params.nonce ?? nextNonce(),
    };

    const net = await ethers.provider.getNetwork();
    const domain = {
      name: "CipherVaultGovernor",
      version: "1",
      chainId: Number(net.chainId),
      verifyingContract: governorAddress,
    };

    const signature = await activeSigner.signTypedData(
      domain,
      DARK_ORDER_ATTESTATION_TYPES,
      attestation
    );

    return { ...attestation, signature };
  }

  async function configureDefaultVault(
    maxPerTx = USDC(200),
    dailyCap = USDC(500),
    maxRiskScore = 35,
    targetTokenAddr = tokenAddress
  ) {
    const encPolicy = await fhevm
      .createEncryptedInput(governorAddress, owner.address)
      .add64(maxPerTx)
      .add64(dailyCap)
      .encrypt();

    await (
      await governor
        .connect(owner)
        .configureVault(
          targetTokenAddr,
          agent.address,
          firewallSigner.address,
          maxRiskScore,
          encPolicy.handles[0],
          encPolicy.handles[1],
          encPolicy.inputProof
        )
    ).wait();
  }

  async function encryptPaymentAmount(
    sender: HardhatEthersSigner,
    amount: bigint
  ) {
    return fhevm
      .createEncryptedInput(governorAddress, sender.address)
      .add64(amount)
      .encrypt();
  }

  async function decryptBalance(
    user: HardhatEthersSigner,
    targetToken: Contract = token,
    targetTokenAddr: string = tokenAddress
  ): Promise<bigint> {
    const handle = await targetToken.confidentialBalanceOf(user.address);
    if (handle === ethers.ZeroHash) {
      return 0n;
    }
    return fhevm.userDecryptEuint(
      FhevmType.euint64,
      handle,
      targetTokenAddr,
      user
    );
  }

  async function decryptVaultState(reader: HardhatEthersSigner) {
    const handles = await governor.getEncryptedVaultHandles(owner.address);
    const spentToday = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      handles.spentToday,
      governorAddress,
      reader
    );
    const lastStatus = await fhevm.userDecryptEuint(
      FhevmType.euint8,
      handles.lastStatus,
      governorAddress,
      reader
    );
    const lastAttemptedAmount = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      handles.lastAttemptedAmount,
      governorAddress,
      reader
    );
    return { handles, spentToday, lastStatus, lastAttemptedAmount };
  }

  beforeEach(async function () {
    [owner, agent, firewallSigner, merchant, auditor, outsider] =
      await ethers.getSigners();

    const TokenFactory = await ethers.getContractFactory("MockConfidentialUSDC");
    token = (await TokenFactory.deploy()) as unknown as Contract;
    await token.waitForDeployment();
    tokenAddress = await token.getAddress();

    const GovernorFactory = await ethers.getContractFactory(
      "CipherVaultGovernor"
    );
    governor = (await GovernorFactory.deploy()) as unknown as Contract;
    await governor.waitForDeployment();
    governorAddress = await governor.getAddress();

    // Mint 2,000 cUSDC to vaultOwner and authorize CipherVaultGovernor as ERC-7984 operator
    await (await token.mint(owner.address, USDC(2000))).wait();
    const operatorUntil = (await time.latest()) + 365 * 24 * 3600;
    await (
      await token.connect(owner).setOperator(governorAddress, operatorUntil)
    ).wait();
  });

  it("configures an FHE vault policy with exact EIP-712 typehash and private handles", async function () {
    const expectedTypehash = ethers.keccak256(
      ethers.toUtf8Bytes(
        "RiskAttestation(address vaultOwner,address token,address recipient,uint8 riskScore,uint48 expiry,bytes32 nonce)"
      )
    );
    expect(await governor.RISK_ATTESTATION_TYPEHASH()).to.equal(
      expectedTypehash
    );

    await configureDefaultVault(USDC(200), USDC(500), 35);

    const meta = await governor.getVaultMeta(owner.address);
    expect(meta.initialized).to.equal(true);
    expect(meta.token).to.equal(tokenAddress);
    expect(meta.agent).to.equal(agent.address);
    expect(meta.firewallSigner).to.equal(firewallSigner.address);
    expect(meta.maxRiskScore).to.equal(35n);
    expect(meta.frozen).to.equal(false);
    expect(meta.txCount).to.equal(0n);
    expect(meta.lastDayTimestamp % 86400n).to.equal(0n);

    const { handles, spentToday, lastStatus, lastAttemptedAmount } =
      await decryptVaultState(owner);
    const maxPerTx = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      handles.maxPerTx,
      governorAddress,
      owner
    );
    const dailyCap = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      handles.dailyCap,
      governorAddress,
      owner
    );

    expect(maxPerTx).to.equal(USDC(200));
    expect(dailyCap).to.equal(USDC(500));
    expect(spentToday).to.equal(0n);
    expect(lastStatus).to.equal(STATUS_NONE);
    expect(lastAttemptedAmount).to.equal(0n);

    // Outsider cannot decrypt private vault caps
    let outsiderBlocked = false;
    try {
      await fhevm.userDecryptEuint(
        FhevmType.euint64,
        handles.maxPerTx,
        governorAddress,
        outsider
      );
    } catch {
      outsiderBlocked = true;
    }
    expect(outsiderBlocked).to.equal(true);
  });

  it("executes a valid confidential agent spend within caps (STATUS_EXECUTED = 1)", async function () {
    await configureDefaultVault(USDC(200), USDC(500), 35);

    const encSpend = await encryptPaymentAmount(agent, USDC(120));
    const att = await signRiskAttestation({
      recipient: merchant.address,
      riskScore: 12,
    });

    await (
      await governor
        .connect(agent)
        .executeConfidentialPayment(
          owner.address,
          merchant.address,
          encSpend.handles[0],
          encSpend.inputProof,
          att.riskScore,
          att.expiry,
          att.nonce,
          att.signature
        )
    ).wait();

    expect(await decryptBalance(merchant)).to.equal(USDC(120));
    expect(await decryptBalance(owner)).to.equal(USDC(1880));

    const { spentToday, lastStatus, lastAttemptedAmount } =
      await decryptVaultState(owner);
    expect(spentToday).to.equal(USDC(120));
    expect(lastStatus).to.equal(STATUS_EXECUTED);
    expect(lastAttemptedAmount).to.equal(USDC(120));

    const meta = await governor.getVaultMeta(owner.address);
    expect(meta.txCount).to.equal(1n);
  });

  it("branchlessly clamps spend exceeding maxPerTx to 0 (STATUS_CLAMPED_PER_TX = 2)", async function () {
    await configureDefaultVault(USDC(200), USDC(500), 35);

    // Attempt 325 cUSDC (> 200 cUSDC maxPerTx)
    const encSpend = await encryptPaymentAmount(agent, USDC(325));
    const att = await signRiskAttestation({
      recipient: merchant.address,
      riskScore: 10,
    });

    await (
      await governor
        .connect(agent)
        .executeConfidentialPayment(
          owner.address,
          merchant.address,
          encSpend.handles[0],
          encSpend.inputProof,
          att.riskScore,
          att.expiry,
          att.nonce,
          att.signature
        )
    ).wait();

    expect(await decryptBalance(merchant)).to.equal(0n);
    expect(await decryptBalance(owner)).to.equal(USDC(2000));

    const { spentToday, lastStatus, lastAttemptedAmount } =
      await decryptVaultState(owner);
    expect(spentToday).to.equal(0n);
    expect(lastStatus).to.equal(STATUS_CLAMPED_PER_TX);
    expect(lastAttemptedAmount).to.equal(USDC(325));
  });

  it("branchlessly clamps cumulative spend exceeding dailyCap (STATUS_CLAMPED_DAILY_CAP = 3) and resets after 24h", async function () {
    await configureDefaultVault(USDC(200), USDC(300), 35);

    // First spend: 180 cUSDC -> succeeds (180 <= 300)
    const spend1 = await encryptPaymentAmount(agent, USDC(180));
    const att1 = await signRiskAttestation({ recipient: merchant.address });
    await (
      await governor
        .connect(agent)
        .executeConfidentialPayment(
          owner.address,
          merchant.address,
          spend1.handles[0],
          spend1.inputProof,
          att1.riskScore,
          att1.expiry,
          att1.nonce,
          att1.signature
        )
    ).wait();

    // Second spend: 180 cUSDC (within 200 maxPerTx, but 180 + 180 = 360 > 300 dailyCap) -> clamped!
    const spend2 = await encryptPaymentAmount(agent, USDC(180));
    const att2 = await signRiskAttestation({ recipient: merchant.address });
    await (
      await governor
        .connect(agent)
        .executeConfidentialPayment(
          owner.address,
          merchant.address,
          spend2.handles[0],
          spend2.inputProof,
          att2.riskScore,
          att2.expiry,
          att2.nonce,
          att2.signature
        )
    ).wait();

    expect(await decryptBalance(merchant)).to.equal(USDC(180));
    const afterClamp = await decryptVaultState(owner);
    expect(afterClamp.spentToday).to.equal(USDC(180));
    expect(afterClamp.lastStatus).to.equal(STATUS_CLAMPED_DAILY_CAP);
    expect(afterClamp.lastAttemptedAmount).to.equal(USDC(180));

    // Advance 24 hours + 1 second -> UTC day boundary crossed, daily window resets!
    await time.increase(24 * 3600 + 1);

    const spend3 = await encryptPaymentAmount(agent, USDC(180));
    const att3 = await signRiskAttestation({ recipient: merchant.address });
    await expect(
      governor
        .connect(agent)
        .executeConfidentialPayment(
          owner.address,
          merchant.address,
          spend3.handles[0],
          spend3.inputProof,
          att3.riskScore,
          att3.expiry,
          att3.nonce,
          att3.signature
        )
    ).to.emit(governor, "DailySpendWindowReset");

    expect(await decryptBalance(merchant)).to.equal(USDC(360));
    const afterReset = await decryptVaultState(owner);
    expect(afterReset.spentToday).to.equal(USDC(180));
    expect(afterReset.lastStatus).to.equal(STATUS_EXECUTED);
  });

  it("enforces Pre-Trade Security Firewall EIP-712 checks (high risk, bad signer, replay nonce, expiry, unauthorized caller)", async function () {
    await configureDefaultVault(USDC(200), USDC(500), 35);

    // 1. High risk score (92 > 35)
    const enc1 = await encryptPaymentAmount(agent, USDC(50));
    const highRiskAtt = await signRiskAttestation({
      recipient: merchant.address,
      riskScore: 92,
    });
    await expect(
      governor
        .connect(agent)
        .executeConfidentialPayment(
          owner.address,
          merchant.address,
          enc1.handles[0],
          enc1.inputProof,
          highRiskAtt.riskScore,
          highRiskAtt.expiry,
          highRiskAtt.nonce,
          highRiskAtt.signature
        )
    ).to.be.revertedWithCustomError(governor, "RiskScoreTooHigh");

    // 2. Wrong signer
    const enc2 = await encryptPaymentAmount(agent, USDC(50));
    const badSignerAtt = await signRiskAttestation({
      signer: outsider,
      recipient: merchant.address,
      riskScore: 10,
    });
    await expect(
      governor
        .connect(agent)
        .executeConfidentialPayment(
          owner.address,
          merchant.address,
          enc2.handles[0],
          enc2.inputProof,
          badSignerAtt.riskScore,
          badSignerAtt.expiry,
          badSignerAtt.nonce,
          badSignerAtt.signature
        )
    ).to.be.revertedWithCustomError(governor, "InvalidFirewallSignature");

    // 3. Expired attestation
    const now = await time.latest();
    const enc3 = await encryptPaymentAmount(agent, USDC(50));
    const expiredAtt = await signRiskAttestation({
      recipient: merchant.address,
      riskScore: 10,
      expiry: now - 10,
    });
    await expect(
      governor
        .connect(agent)
        .executeConfidentialPayment(
          owner.address,
          merchant.address,
          enc3.handles[0],
          enc3.inputProof,
          expiredAtt.riskScore,
          expiredAtt.expiry,
          expiredAtt.nonce,
          expiredAtt.signature
        )
    ).to.be.revertedWithCustomError(governor, "AttestationExpired");

    // 4. Unauthorized caller
    const enc4 = await encryptPaymentAmount(outsider, USDC(50));
    const validForOutsiderAttempt = await signRiskAttestation({
      recipient: merchant.address,
      riskScore: 10,
    });
    await expect(
      governor
        .connect(outsider)
        .executeConfidentialPayment(
          owner.address,
          merchant.address,
          enc4.handles[0],
          enc4.inputProof,
          validForOutsiderAttempt.riskScore,
          validForOutsiderAttempt.expiry,
          validForOutsiderAttempt.nonce,
          validForOutsiderAttempt.signature
        )
    ).to.be.revertedWithCustomError(governor, "UnauthorizedCaller");

    // 5. Replay nonce protection
    const enc5 = await encryptPaymentAmount(agent, USDC(50));
    const validAtt = await signRiskAttestation({
      recipient: merchant.address,
      riskScore: 10,
    });
    await (
      await governor
        .connect(agent)
        .executeConfidentialPayment(
          owner.address,
          merchant.address,
          enc5.handles[0],
          enc5.inputProof,
          validAtt.riskScore,
          validAtt.expiry,
          validAtt.nonce,
          validAtt.signature
        )
    ).wait();

    const enc6 = await encryptPaymentAmount(agent, USDC(50));
    await expect(
      governor
        .connect(agent)
        .executeConfidentialPayment(
          owner.address,
          merchant.address,
          enc6.handles[0],
          enc6.inputProof,
          validAtt.riskScore,
          validAtt.expiry,
          validAtt.nonce,
          validAtt.signature
        )
    ).to.be.revertedWithCustomError(governor, "AttestationNonceAlreadyUsed");
  });

  it("blocks executions immediately when owner triggers Emergency Freeze kill-switch", async function () {
    await configureDefaultVault(USDC(200), USDC(500), 35);

    await (await governor.connect(owner).setEmergencyFreeze(true)).wait();
    expect((await governor.getVaultMeta(owner.address)).frozen).to.equal(true);

    const enc = await encryptPaymentAmount(agent, USDC(40));
    const att = await signRiskAttestation({ recipient: merchant.address });

    await expect(
      governor
        .connect(agent)
        .executeConfidentialPayment(
          owner.address,
          merchant.address,
          enc.handles[0],
          enc.inputProof,
          att.riskScore,
          att.expiry,
          att.nonce,
          att.signature
        )
    ).to.be.revertedWithCustomError(governor, "VaultEmergencyFrozen");

    // Unfreeze restores execution
    await (await governor.connect(owner).setEmergencyFreeze(false)).wait();
    await (
      await governor
        .connect(agent)
        .executeConfidentialPayment(
          owner.address,
          merchant.address,
          enc.handles[0],
          enc.inputProof,
          att.riskScore,
          att.expiry,
          att.nonce,
          att.signature
        )
    ).wait();

    expect(await decryptBalance(merchant)).to.equal(USDC(40));
  });

  it("settles Confidential Dark Limit Orders branchlessly (SKIPPED = 5 vs FILLED = 4) and supports cancellation", async function () {
    await configureDefaultVault(USDC(300), USDC(600), 35);

    const now = await time.latest();
    // Dark buy order: 250 cUSDC when BNB <= $590
    const encOrder = await fhevm
      .createEncryptedInput(governorAddress, owner.address)
      .add64(USDC(250))
      .add64(590n)
      .encrypt();

    await (
      await governor
        .connect(owner)
        .createDarkOrder(
          tokenAddress,
          merchant.address,
          encOrder.handles[0],
          encOrder.handles[1],
          true,
          now + 7200,
          encOrder.inputProof
        )
    ).wait();

    // 1. Market price = $610 (> $590 trigger) -> branchlessly skipped (STATUS_DARK_ORDER_SKIPPED = 5)
    const attSkip = await signRiskAttestation({ recipient: merchant.address });
    await (
      await governor
        .connect(agent)
        .executeDarkOrder(
          1,
          610,
          attSkip.riskScore,
          attSkip.expiry,
          attSkip.nonce,
          attSkip.signature
        )
    ).wait();

    expect(await decryptBalance(merchant)).to.equal(0n);
    const skippedState = await decryptVaultState(owner);
    expect(skippedState.lastStatus).to.equal(STATUS_DARK_ORDER_SKIPPED);
    expect(skippedState.spentToday).to.equal(0n);

    // 2. Market price drops to $585 (<= $590 trigger) -> fills! (STATUS_DARK_ORDER_FILLED = 4)
    const attFill = await signRiskAttestation({ recipient: merchant.address });
    await (
      await governor
        .connect(agent)
        .executeDarkOrder(
          1,
          585,
          attFill.riskScore,
          attFill.expiry,
          attFill.nonce,
          attFill.signature
        )
    ).wait();

    expect(await decryptBalance(merchant)).to.equal(USDC(250));
    const filledState = await decryptVaultState(owner);
    expect(filledState.lastStatus).to.equal(STATUS_DARK_ORDER_FILLED);
    expect(filledState.spentToday).to.equal(USDC(250));

    // Order remaining encrypted amount is now 0 (prevents double-fill)
    const orderInfo = await governor.getDarkOrder(1);
    const remainingOrderAmount = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      orderInfo.amount,
      governorAddress,
      owner
    );
    expect(remainingOrderAmount).to.equal(0n);

    // 3. Cancellation test on a second dark order
    const encOrder2 = await fhevm
      .createEncryptedInput(governorAddress, owner.address)
      .add64(USDC(100))
      .add64(620n)
      .encrypt();

    await (
      await governor
        .connect(owner)
        .createDarkOrder(
          tokenAddress,
          merchant.address,
          encOrder2.handles[0],
          encOrder2.handles[1],
          false,
          now + 7200,
          encOrder2.inputProof
        )
    ).wait();

    await expect(
      governor.connect(outsider).cancelDarkOrder(2)
    ).to.be.revertedWithCustomError(governor, "UnauthorizedCaller");

    await (await governor.connect(owner).cancelDarkOrder(2)).wait();

    const attCancel = await signRiskAttestation({
      recipient: merchant.address,
    });
    await expect(
      governor
        .connect(agent)
        .executeDarkOrder(
          2,
          650,
          attCancel.riskScore,
          attCancel.expiry,
          attCancel.nonce,
          attCancel.signature
        )
    ).to.be.revertedWithCustomError(governor, "DarkOrderIsCancelled");
  });

  it("grants and revokes selective compliance auditor disclosure on spentToday, lastStatus & lastAttemptedAmount only", async function () {
    await configureDefaultVault(USDC(200), USDC(500), 35);

    const enc1 = await encryptPaymentAmount(agent, USDC(90));
    const att1 = await signRiskAttestation({ recipient: merchant.address });
    await (
      await governor
        .connect(agent)
        .executeConfidentialPayment(
          owner.address,
          merchant.address,
          enc1.handles[0],
          enc1.inputProof,
          att1.riskScore,
          att1.expiry,
          att1.nonce,
          att1.signature
        )
    ).wait();

    expect(await governor.isAuditorValid(owner.address, auditor.address)).to.equal(
      false
    );

    const until = (await time.latest()) + 3600;
    await (
      await governor.connect(owner).grantAuditorAccess(auditor.address, until)
    ).wait();

    expect(await governor.isAuditorValid(owner.address, auditor.address)).to.equal(
      true
    );

    // Auditor CAN decrypt compliance telemetry (spentToday, lastStatus, lastAttemptedAmount)
    const auditorView1 = await decryptVaultState(auditor);
    expect(auditorView1.spentToday).to.equal(USDC(90));
    expect(auditorView1.lastStatus).to.equal(STATUS_EXECUTED);
    expect(auditorView1.lastAttemptedAmount).to.equal(USDC(90));

    // Auditor STILL CANNOT decrypt private treasury policy thresholds (maxPerTx / dailyCap)
    let policyHiddenFromAuditor = false;
    try {
      await fhevm.userDecryptEuint(
        FhevmType.euint64,
        auditorView1.handles.maxPerTx,
        governorAddress,
        auditor
      );
    } catch {
      policyHiddenFromAuditor = true;
    }
    expect(policyHiddenFromAuditor).to.equal(true);

    // Subsequent transactions automatically sync permissions to valid auditors
    const enc2 = await encryptPaymentAmount(agent, USDC(60));
    const att2 = await signRiskAttestation({ recipient: merchant.address });
    await (
      await governor
        .connect(agent)
        .executeConfidentialPayment(
          owner.address,
          merchant.address,
          enc2.handles[0],
          enc2.inputProof,
          att2.riskScore,
          att2.expiry,
          att2.nonce,
          att2.signature
        )
    ).wait();

    const auditorView2 = await decryptVaultState(auditor);
    expect(auditorView2.spentToday).to.equal(USDC(150));

    // Revoking auditor access immediately rotates ciphertext handles and blocks decryption
    await (
      await governor.connect(owner).revokeAuditorAccess(auditor.address)
    ).wait();
    expect(await governor.isAuditorValid(owner.address, auditor.address)).to.equal(
      false
    );

    let revokedAuditorBlocked = false;
    try {
      await decryptVaultState(auditor);
    } catch {
      revokedAuditorBlocked = true;
    }
    expect(revokedAuditorBlocked).to.equal(true);
  });

  // ===========================================================================
  // Adversarial Audit Regression Tests
  // ===========================================================================

  it("[HIGH-02] blocks cross-token dark order settlement if vault token is reconfigured", async function () {
    await configureDefaultVault(USDC(300), USDC(600), 35);

    const now = await time.latest();
    const encOrder = await fhevm
      .createEncryptedInput(governorAddress, owner.address)
      .add64(USDC(100))
      .add64(590n)
      .encrypt();

    await (
      await governor
        .connect(owner)
        .createDarkOrder(
          tokenAddress,
          merchant.address,
          encOrder.handles[0],
          encOrder.handles[1],
          true,
          now + 7200,
          encOrder.inputProof
        )
    ).wait();

    // Deploy a second confidential token and switch owner's vault to token2
    const TokenFactory = await ethers.getContractFactory("MockConfidentialUSDC");
    const token2 = (await TokenFactory.deploy()) as unknown as Contract;
    await token2.waitForDeployment();
    const token2Address = await token2.getAddress();

    await (await token2.mint(owner.address, USDC(1000))).wait();
    await (
      await token2
        .connect(owner)
        .setOperator(governorAddress, now + 365 * 24 * 3600)
    ).wait();

    await configureDefaultVault(USDC(300), USDC(600), 35, token2Address);

    const att = await signRiskAttestation({
      tokenAddr: tokenAddress,
      recipient: merchant.address,
    });

    await expect(
      governor
        .connect(agent)
        .executeDarkOrder(
          1,
          580,
          att.riskScore,
          att.expiry,
          att.nonce,
          att.signature
        )
    )
      .to.be.revertedWithCustomError(governor, "TokenMismatch")
      .withArgs(token2Address, tokenAddress);
  });

  it("[HIGH-01 & MED-02] rejects degenerate market prices and enforces signed price attestations + oracle bounds", async function () {
    const expectedDarkTypehash = ethers.keccak256(
      ethers.toUtf8Bytes(
        "DarkOrderAttestation(uint256 orderId,address vaultOwner,address token,address recipient,uint64 currentMarketPrice,uint8 riskScore,uint48 expiry,bytes32 nonce)"
      )
    );
    expect(await governor.DARK_ORDER_ATTESTATION_TYPEHASH()).to.equal(
      expectedDarkTypehash
    );

    await configureDefaultVault(USDC(300), USDC(600), 35);

    const now = await time.latest();
    // 6-decimal trigger price: $590.000000 = 590_000_000
    const encOrder = await fhevm
      .createEncryptedInput(governorAddress, owner.address)
      .add64(USDC(150))
      .add64(590_000_000n)
      .encrypt();

    await (
      await governor
        .connect(owner)
        .createDarkOrder(
          tokenAddress,
          merchant.address,
          encOrder.handles[0],
          encOrder.handles[1],
          true,
          now + 7200,
          encOrder.inputProof
        )
    ).wait();

    // 1. Reject currentMarketPrice == 0 and UINT64_MAX
    const attZero = await signRiskAttestation({ recipient: merchant.address });
    await expect(
      governor
        .connect(agent)
        .executeDarkOrder(
          1,
          0,
          attZero.riskScore,
          attZero.expiry,
          attZero.nonce,
          attZero.signature
        )
    ).to.be.revertedWithCustomError(governor, "InvalidMarketPrice");

    const attMax = await signRiskAttestation({ recipient: merchant.address });
    await expect(
      governor
        .connect(agent)
        .executeDarkOrder(
          1,
          UINT64_MAX,
          attMax.riskScore,
          attMax.expiry,
          attMax.nonce,
          attMax.signature
        )
    ).to.be.revertedWithCustomError(governor, "InvalidMarketPrice");

    // 2. Require firewallSigner-signed dark order price
    await (
      await governor.connect(owner).setRequireSignedDarkOrderPrice(true)
    ).wait();

    const attUnbound = await signRiskAttestation({
      recipient: merchant.address,
    });
    await expect(
      governor
        .connect(agent)
        .executeDarkOrder(
          1,
          585_000_000,
          attUnbound.riskScore,
          attUnbound.expiry,
          attUnbound.nonce,
          attUnbound.signature
        )
    ).to.be.revertedWithCustomError(governor, "SignedDarkOrderPriceRequired");

    // Tampered price fails signature verification
    const signedPriceAtt = await signDarkOrderAttestation({
      orderId: 1,
      recipient: merchant.address,
      currentMarketPrice: 585_000_000n,
    });
    await expect(
      governor
        .connect(agent)
        .executeDarkOrderWithPriceAttestation(
          1,
          580_000_000,
          signedPriceAtt.riskScore,
          signedPriceAtt.expiry,
          signedPriceAtt.nonce,
          signedPriceAtt.signature
        )
    ).to.be.revertedWithCustomError(governor, "InvalidFirewallSignature");

    // 3. Configure Chainlink/Binance AggregatorV3 oracle (8 decimals: $585.00 = 585_00000000)
    const OracleFactory = await ethers.getContractFactory("MockV3Aggregator");
    const oracle = (await OracleFactory.deploy(
      8,
      585_00000000n
    )) as unknown as Contract;
    await oracle.waitForDeployment();
    const oracleAddress = await oracle.getAddress();

    // 300s staleness window, 100 bps (1%) max deviation
    await (
      await governor
        .connect(owner)
        .configurePriceOracle(oracleAddress, 300, 100)
    ).wait();

    // Price deviating >1% from oracle ($550 vs $585) reverts with OraclePriceDeviation
    const deviatedPriceAtt = await signDarkOrderAttestation({
      orderId: 1,
      recipient: merchant.address,
      currentMarketPrice: 550_000_000n,
    });
    await expect(
      governor
        .connect(agent)
        .executeDarkOrderWithPriceAttestation(
          1,
          550_000_000,
          deviatedPriceAtt.riskScore,
          deviatedPriceAtt.expiry,
          deviatedPriceAtt.nonce,
          deviatedPriceAtt.signature
        )
    ).to.be.revertedWithCustomError(governor, "OraclePriceDeviation");

    // Stale oracle (>300s) reverts with StaleOraclePrice
    await time.increase(305);
    const stalePriceAtt = await signDarkOrderAttestation({
      orderId: 1,
      recipient: merchant.address,
      currentMarketPrice: 585_000_000n,
    });
    await expect(
      governor
        .connect(agent)
        .executeDarkOrderWithPriceAttestation(
          1,
          585_000_000,
          stalePriceAtt.riskScore,
          stalePriceAtt.expiry,
          stalePriceAtt.nonce,
          stalePriceAtt.signature
        )
    ).to.be.revertedWithCustomError(governor, "StaleOraclePrice");

    // Fresh oracle + valid signed DarkOrderAttestation settles order cleanly
    await (await oracle.updateAnswer(585_00000000n)).wait();
    const validSignedPriceAtt = await signDarkOrderAttestation({
      orderId: 1,
      recipient: merchant.address,
      currentMarketPrice: 585_000_000n,
    });
    await (
      await governor
        .connect(agent)
        .executeDarkOrderWithPriceAttestation(
          1,
          585_000_000,
          validSignedPriceAtt.riskScore,
          validSignedPriceAtt.expiry,
          validSignedPriceAtt.nonce,
          validSignedPriceAtt.signature
        )
    ).wait();

    expect(await decryptBalance(merchant)).to.equal(USDC(150));
    const filledState = await decryptVaultState(owner);
    expect(filledState.lastStatus).to.equal(STATUS_DARK_ORDER_FILLED);
  });

  it("[MED-01] records encrypted STATUS_INSUFFICIENT_BALANCE (6) when ERC-7984 silently transfers 0", async function () {
    const TokenFactory = await ethers.getContractFactory("MockConfidentialUSDC");
    const lowBalToken = (await TokenFactory.deploy()) as unknown as Contract;
    await lowBalToken.waitForDeployment();
    const lowBalTokenAddr = await lowBalToken.getAddress();

    // Mint only 40 cUSDC to vaultOwner while configuring caps at 200 / 500 cUSDC
    await (await lowBalToken.mint(owner.address, USDC(40))).wait();
    const operatorUntil = (await time.latest()) + 365 * 24 * 3600;
    await (
      await lowBalToken
        .connect(owner)
        .setOperator(governorAddress, operatorUntil)
    ).wait();

    await configureDefaultVault(USDC(200), USDC(500), 35, lowBalTokenAddr);

    // Request 150 cUSDC (approved by policy 150 <= 200, but exceeds actual 40 cUSDC balance)
    const encSpend = await encryptPaymentAmount(agent, USDC(150));
    const att = await signRiskAttestation({
      tokenAddr: lowBalTokenAddr,
      recipient: merchant.address,
      riskScore: 10,
    });

    await (
      await governor
        .connect(agent)
        .executeConfidentialPayment(
          owner.address,
          merchant.address,
          encSpend.handles[0],
          encSpend.inputProof,
          att.riskScore,
          att.expiry,
          att.nonce,
          att.signature
        )
    ).wait();

    expect(
      await decryptBalance(merchant, lowBalToken, lowBalTokenAddr)
    ).to.equal(0n);
    expect(await decryptBalance(owner, lowBalToken, lowBalTokenAddr)).to.equal(
      USDC(40)
    );

    const state = await decryptVaultState(owner);
    expect(state.spentToday).to.equal(0n);
    expect(state.lastAttemptedAmount).to.equal(USDC(150));
    expect(state.lastStatus).to.equal(STATUS_INSUFFICIENT_BALANCE);
  });

  it("[MED-03 & LOW-01] evicts revoked auditors via swap-and-pop (>16 rotations) and prunes expired auditors", async function () {
    await configureDefaultVault(USDC(200), USDC(500), 35);

    const enc = await encryptPaymentAmount(agent, USDC(50));
    const att = await signRiskAttestation({ recipient: merchant.address });
    await (
      await governor
        .connect(agent)
        .executeConfidentialPayment(
          owner.address,
          merchant.address,
          enc.handles[0],
          enc.inputProof,
          att.riskScore,
          att.expiry,
          att.nonce,
          att.signature
        )
    ).wait();

    // Revoking an untracked auditor reverts with AuditorNotActive
    await expect(
      governor.connect(owner).revokeAuditorAccess(outsider.address)
    ).to.be.revertedWithCustomError(governor, "AuditorNotActive");

    // Grant and revoke 18 distinct auditors sequentially (> MAX_AUDITORS_PER_VAULT = 16)
    const baseNow = await time.latest();
    for (let i = 0; i < 18; i++) {
      const tempAuditor = ethers.Wallet.createRandom().address;
      await (
        await governor
          .connect(owner)
          .grantAuditorAccess(tempAuditor, baseNow + 3600 + i * 10)
      ).wait();
      await (
        await governor.connect(owner).revokeAuditorAccess(tempAuditor)
      ).wait();
    }

    // Grant auditor with short 120s TTL and verify pruning lifecycle
    const shortUntil = (await time.latest()) + 120;
    await (
      await governor
        .connect(owner)
        .grantAuditorAccess(auditor.address, shortUntil)
    ).wait();

    const preExpiryView = await decryptVaultState(auditor);
    expect(preExpiryView.spentToday).to.equal(USDC(50));

    // Pruning before TTL expiry reverts with AuditorStillActive
    await expect(
      governor
        .connect(outsider)
        .pruneExpiredAuditor(owner.address, auditor.address)
    ).to.be.revertedWithCustomError(governor, "AuditorStillActive");

    // Advance past TTL and prune permissionlessly
    await time.increase(125);
    expect(await governor.isAuditorValid(owner.address, auditor.address)).to.equal(
      false
    );

    await expect(
      governor
        .connect(outsider)
        .pruneExpiredAuditor(owner.address, auditor.address)
    )
      .to.emit(governor, "AuditorAccessRevoked")
      .withArgs(owner.address, auditor.address);

    // Rotated ciphertext handles immediately block expired auditor decryption
    let expiredAuditorBlocked = false;
    try {
      await decryptVaultState(auditor);
    } catch {
      expiredAuditorBlocked = true;
    }
    expect(expiredAuditorBlocked).to.equal(true);
  });
});
