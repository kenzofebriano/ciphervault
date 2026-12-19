// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint8, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ZamaBscConfig} from "./config/ZamaBscConfig.sol";

/**
 * @title CipherVaultGovernor
 * @notice Dual-Layer FHE-Encrypted ERC-7984 AI Spend Governor, Confidential Dark Limit Orders,
 *         Selective Compliance Disclosure & EIP-712 Pre-Trade Web3 Security Firewall on BNB Smart Chain.
 */
contract CipherVaultGovernor is ZamaBscConfig, EIP712, ReentrancyGuard {
    // =========================================================================
    // EIP-712 Pre-Trade Security Firewall Typehash
    // =========================================================================

    bytes32 public constant RISK_ATTESTATION_TYPEHASH =
        keccak256(
            "RiskAttestation(address vaultOwner,address token,address recipient,uint8 riskScore,uint48 expiry,bytes32 nonce)"
        );

    // =========================================================================
    // Encrypted Spend Status Codes (stored as euint8)
    // =========================================================================

    uint8 public constant STATUS_NONE = 0;
    uint8 public constant STATUS_EXECUTED = 1;
    uint8 public constant STATUS_CLAMPED_PER_TX = 2;
    uint8 public constant STATUS_CLAMPED_DAILY_CAP = 3;
    uint8 public constant STATUS_DARK_ORDER_FILLED = 4;
    uint8 public constant STATUS_DARK_ORDER_SKIPPED = 5;

    uint256 public constant MAX_AUDITORS_PER_VAULT = 16;

    // =========================================================================
    // Custom Errors
    // =========================================================================

    error InvalidAddress();
    error InvalidMaxRiskScore(uint8 provided);
    error InvalidExpiry(uint48 expiry);
    error VaultNotConfigured();
    error VaultEmergencyFrozen();
    error UnauthorizedCaller();
    error TokenMismatch(address expected, address provided);
    error AttestationExpired(uint48 expiry, uint256 currentTimestamp);
    error AttestationNonceAlreadyUsed(bytes32 nonce);
    error RiskScoreTooHigh(uint8 riskScore, uint8 maxRiskScore);
    error InvalidFirewallSignature();
    error DarkOrderNotFound(uint256 orderId);
    error DarkOrderIsCancelled(uint256 orderId);
    error DarkOrderExpired(uint256 orderId, uint48 expiry);
    error MaxAuditorsReached();

    // =========================================================================
    // Data Structures
    // =========================================================================

    struct VaultPolicy {
        bool initialized;
        IERC7984 token;
        address agent;
        address firewallSigner;
        uint8 maxRiskScore;
        bool frozen;
        uint48 lastDayTimestamp;
        uint256 txCount;
        euint64 maxPerTx;
        euint64 dailyCap;
        euint64 spentToday;
        euint8 lastStatus;
        euint64 lastAttemptedAmount;
    }

    struct DarkOrder {
        address vaultOwner;
        address token;
        address recipient;
        euint64 amount;
        euint64 triggerPrice;
        bool buyWhenPriceAtOrBelow;
        uint48 expiry;
        bool cancelled;
        uint256 executionAttempts;
    }

    // =========================================================================
    // Storage
    // =========================================================================

    mapping(address vaultOwner => VaultPolicy) private _vaults;
    mapping(address vaultOwner => mapping(bytes32 nonce => bool used)) public isNonceUsed;

    uint256 public nextOrderId = 1;
    mapping(uint256 orderId => DarkOrder) private _darkOrders;

    mapping(address vaultOwner => mapping(address auditor => uint48 until)) public auditorExpiry;
    mapping(address vaultOwner => mapping(address auditor => bool tracked)) private _isTrackedAuditor;
    mapping(address vaultOwner => address[]) private _vaultAuditors;

    // =========================================================================
    // Events (Zero plaintext leakage of encrypted amounts, caps, or statuses)
    // =========================================================================

    event VaultConfigured(
        address indexed vaultOwner,
        address indexed token,
        address indexed agent,
        address firewallSigner,
        uint8 maxRiskScore
    );

    event EmergencyFreezeUpdated(address indexed vaultOwner, bool frozen);

    event DailySpendWindowReset(address indexed vaultOwner, uint48 newDayTimestamp);

    event ConfidentialPaymentProcessed(
        address indexed vaultOwner,
        address indexed token,
        address indexed recipient,
        address executor,
        uint8 riskScore,
        bytes32 nonce,
        uint256 txCount
    );

    event DarkOrderCreated(
        uint256 indexed orderId,
        address indexed vaultOwner,
        address indexed token,
        address recipient,
        bool buyWhenPriceAtOrBelow,
        uint48 expiry
    );

    event DarkOrderEvaluated(
        uint256 indexed orderId,
        address indexed vaultOwner,
        address indexed recipient,
        uint64 currentMarketPrice,
        uint8 riskScore,
        bytes32 nonce,
        uint256 executionAttempts
    );

    event DarkOrderCancelled(uint256 indexed orderId, address indexed vaultOwner);

    event AuditorAccessGranted(address indexed vaultOwner, address indexed auditor, uint48 until);

    event AuditorAccessRevoked(address indexed vaultOwner, address indexed auditor);

    // =========================================================================
    // Constructor
    // =========================================================================

    constructor() EIP712("CipherVaultGovernor", "1") {}

    // =========================================================================
    // Vault Policy Configuration & Emergency Controls
    // =========================================================================

    /**
     * @notice Configure or update encrypted spend policy for `msg.sender` (vaultOwner).
     * @dev `vaultOwner` must also grant `IERC7984(token).setOperator(address(this), until)` on the confidential token.
     */
    function configureVault(
        address token,
        address agent,
        address firewallSigner,
        uint8 maxRiskScore,
        externalEuint64 encMaxPerTx,
        externalEuint64 encDailyCap,
        bytes calldata inputProof
    ) external {
        if (token == address(0) || agent == address(0) || firewallSigner == address(0)) {
            revert InvalidAddress();
        }
        if (maxRiskScore > 100) {
            revert InvalidMaxRiskScore(maxRiskScore);
        }

        euint64 maxPerTx = FHE.fromExternal(encMaxPerTx, inputProof);
        euint64 dailyCap = FHE.fromExternal(encDailyCap, inputProof);

        VaultPolicy storage vault = _vaults[msg.sender];
        bool tokenChanged = vault.initialized && address(vault.token) != token;

        if (!vault.initialized) {
            vault.initialized = true;
            vault.spentToday = FHE.asEuint64(0);
            vault.lastStatus = FHE.asEuint8(STATUS_NONE);
            vault.lastAttemptedAmount = FHE.asEuint64(0);
            vault.lastDayTimestamp = uint48(block.timestamp);
        } else if (tokenChanged) {
            vault.spentToday = FHE.asEuint64(0);
            vault.lastStatus = FHE.asEuint8(STATUS_NONE);
            vault.lastAttemptedAmount = FHE.asEuint64(0);
            vault.lastDayTimestamp = uint48(block.timestamp);
        }

        vault.token = IERC7984(token);
        vault.agent = agent;
        vault.firewallSigner = firewallSigner;
        vault.maxRiskScore = maxRiskScore;
        vault.maxPerTx = maxPerTx;
        vault.dailyCap = dailyCap;

        FHE.allowThis(vault.maxPerTx);
        FHE.allow(vault.maxPerTx, msg.sender);

        FHE.allowThis(vault.dailyCap);
        FHE.allow(vault.dailyCap, msg.sender);

        _syncCompliancePermissions(msg.sender, vault);

        emit VaultConfigured(msg.sender, token, agent, firewallSigner, maxRiskScore);
    }

    /**
     * @notice 1-click vault owner kill-switch freezing or unfreezing all agent executions.
     */
    function setEmergencyFreeze(bool frozen) external {
        VaultPolicy storage vault = _vaults[msg.sender];
        if (!vault.initialized) {
            revert VaultNotConfigured();
        }
        vault.frozen = frozen;
        emit EmergencyFreezeUpdated(msg.sender, frozen);
    }

    // =========================================================================
    // Layer 1 (EIP-712 Firewall) + Layer 2 (FHE Spend Governor) Payment Execution
    // =========================================================================

    /**
     * @notice Execute a confidential ERC-7984 payment governed by Pre-Trade Firewall + FHE budget caps.
     * @dev Callable by the vault's authorized `agent` OR `vaultOwner`. Never leaks budget cap overflows via revert;
     *      instead branchlessly clamps transfer to `0` and writes encrypted `euint8` status `1`, `2`, or `3`.
     */
    function executeConfidentialPayment(
        address vaultOwner,
        address recipient,
        externalEuint64 encAmount,
        bytes calldata inputProof,
        uint8 riskScore,
        uint48 expiry,
        bytes32 nonce,
        bytes calldata firewallSig
    ) external nonReentrant returns (euint64 transferred) {
        VaultPolicy storage vault = _validateExecutionCaller(vaultOwner, recipient);

        _verifyAndConsumeAttestation(
            vault,
            vaultOwner,
            address(vault.token),
            recipient,
            riskScore,
            expiry,
            nonce,
            firewallSig
        );

        _rollDailyWindowIfNeeded(vaultOwner, vault);

        euint64 requestedAmount = FHE.fromExternal(encAmount, inputProof);
        (euint64 clampedAmount, euint8 status) = _evaluatePaymentBudget(vault, requestedAmount);

        transferred = _settleConfidentialTransfer(vault, vaultOwner, recipient, clampedAmount);

        vault.spentToday = FHE.add(vault.spentToday, transferred);
        vault.lastStatus = status;
        vault.lastAttemptedAmount = requestedAmount;
        vault.txCount += 1;

        _syncCompliancePermissions(vaultOwner, vault);

        emit ConfidentialPaymentProcessed(
            vaultOwner,
            address(vault.token),
            recipient,
            msg.sender,
            riskScore,
            nonce,
            vault.txCount
        );
    }

    // =========================================================================
    // Confidential Dark Limit Orders
    // =========================================================================

    /**
     * @notice Create an anti-MEV dark limit order with FHE-encrypted `amount` and `triggerPrice`.
     */
    function createDarkOrder(
        address token,
        address recipient,
        externalEuint64 encAmount,
        externalEuint64 encTriggerPrice,
        bool buyWhenPriceAtOrBelow,
        uint48 expiry,
        bytes calldata inputProof
    ) external returns (uint256 orderId) {
        VaultPolicy storage vault = _vaults[msg.sender];
        if (!vault.initialized) {
            revert VaultNotConfigured();
        }
        if (token == address(0) || recipient == address(0)) {
            revert InvalidAddress();
        }
        if (token != address(vault.token)) {
            revert TokenMismatch(address(vault.token), token);
        }
        if (expiry <= block.timestamp) {
            revert InvalidExpiry(expiry);
        }

        euint64 amount = FHE.fromExternal(encAmount, inputProof);
        euint64 triggerPrice = FHE.fromExternal(encTriggerPrice, inputProof);

        FHE.allowThis(amount);
        FHE.allow(amount, msg.sender);

        FHE.allowThis(triggerPrice);
        FHE.allow(triggerPrice, msg.sender);

        orderId = nextOrderId++;
        _darkOrders[orderId] = DarkOrder({
            vaultOwner: msg.sender,
            token: token,
            recipient: recipient,
            amount: amount,
            triggerPrice: triggerPrice,
            buyWhenPriceAtOrBelow: buyWhenPriceAtOrBelow,
            expiry: expiry,
            cancelled: false,
            executionAttempts: 0
        });

        emit DarkOrderCreated(orderId, msg.sender, token, recipient, buyWhenPriceAtOrBelow, expiry);
    }

    /**
     * @notice Evaluate and settle a dark limit order homomorphically against `currentMarketPrice`.
     * @dev If `currentMarketPrice` does not satisfy encrypted `triggerPrice`, transfers `0`, sets encrypted
     *      `STATUS_DARK_ORDER_SKIPPED (5)`, and preserves `order.amount` for future fills without leaking triggerPrice.
     */
    function executeDarkOrder(
        uint256 orderId,
        uint64 currentMarketPrice,
        uint8 riskScore,
        uint48 attestationExpiry,
        bytes32 nonce,
        bytes calldata firewallSig
    ) external nonReentrant returns (euint64 transferred) {
        DarkOrder storage order = _darkOrders[orderId];
        address vaultOwner = order.vaultOwner;
        if (vaultOwner == address(0)) {
            revert DarkOrderNotFound(orderId);
        }
        if (order.cancelled) {
            revert DarkOrderIsCancelled(orderId);
        }
        if (block.timestamp > order.expiry) {
            revert DarkOrderExpired(orderId, order.expiry);
        }

        VaultPolicy storage vault = _validateExecutionCaller(vaultOwner, order.recipient);

        _verifyAndConsumeAttestation(
            vault,
            vaultOwner,
            order.token,
            order.recipient,
            riskScore,
            attestationExpiry,
            nonce,
            firewallSig
        );

        _rollDailyWindowIfNeeded(vaultOwner, vault);

        euint64 attemptedOrderAmount = order.amount;
        (euint64 clampedAmount, euint8 status) = _evaluateDarkOrder(vault, order, currentMarketPrice);

        transferred = _settleConfidentialTransfer(vault, vaultOwner, order.recipient, clampedAmount);

        // Homomorphically deduct transferred amount so a filled order becomes 0 (preventing double-fill)
        // while a skipped order (transferred == 0) retains its full encrypted amount.
        order.amount = FHE.sub(order.amount, transferred);
        FHE.allowThis(order.amount);
        FHE.allow(order.amount, vaultOwner);
        order.executionAttempts += 1;

        vault.spentToday = FHE.add(vault.spentToday, transferred);
        vault.lastStatus = status;
        vault.lastAttemptedAmount = attemptedOrderAmount;
        vault.txCount += 1;

        _syncCompliancePermissions(vaultOwner, vault);

        emit DarkOrderEvaluated(
            orderId,
            vaultOwner,
            order.recipient,
            currentMarketPrice,
            riskScore,
            nonce,
            order.executionAttempts
        );
    }

    /**
     * @notice Cancel an active dark limit order (callable only by `order.vaultOwner`).
     */
    function cancelDarkOrder(uint256 orderId) external {
        DarkOrder storage order = _darkOrders[orderId];
        if (order.vaultOwner == address(0)) {
            revert DarkOrderNotFound(orderId);
        }
        if (order.vaultOwner != msg.sender) {
            revert UnauthorizedCaller();
        }
        if (order.cancelled) {
            revert DarkOrderIsCancelled(orderId);
        }
        order.cancelled = true;
        emit DarkOrderCancelled(orderId, msg.sender);
    }

    // =========================================================================
    // Selective Compliance / Auditor Disclosure
    // =========================================================================

    /**
     * @notice Grant time-bounded FHE decryption permission (`FHE.allow`) on `spentToday`, `lastStatus`,
     *         and `lastAttemptedAmount` to `auditor` without exposing `maxPerTx` or `dailyCap`.
     */
    function grantAuditorAccess(address auditor, uint48 until) external {
        VaultPolicy storage vault = _vaults[msg.sender];
        if (!vault.initialized) {
            revert VaultNotConfigured();
        }
        if (auditor == address(0)) {
            revert InvalidAddress();
        }
        if (until <= block.timestamp) {
            revert InvalidExpiry(until);
        }

        if (!_isTrackedAuditor[msg.sender][auditor]) {
            if (_vaultAuditors[msg.sender].length >= MAX_AUDITORS_PER_VAULT) {
                revert MaxAuditorsReached();
            }
            _isTrackedAuditor[msg.sender][auditor] = true;
            _vaultAuditors[msg.sender].push(auditor);
        }

        auditorExpiry[msg.sender][auditor] = until;

        FHE.allow(vault.spentToday, auditor);
        FHE.allow(vault.lastStatus, auditor);
        FHE.allow(vault.lastAttemptedAmount, auditor);

        emit AuditorAccessGranted(msg.sender, auditor, until);
    }

    /**
     * @notice Revoke auditor access immediately and re-randomize compliance ciphertext handles so revoked
     *         auditors cannot decrypt current vault compliance handles.
     */
    function revokeAuditorAccess(address auditor) external {
        VaultPolicy storage vault = _vaults[msg.sender];
        if (!vault.initialized) {
            revert VaultNotConfigured();
        }
        if (auditor == address(0)) {
            revert InvalidAddress();
        }

        auditorExpiry[msg.sender][auditor] = 0;

        // Refresh ciphertext handles so previously permitted handle IDs are superseded in storage
        vault.spentToday = FHE.add(vault.spentToday, FHE.asEuint64(0));
        vault.lastStatus = FHE.add(vault.lastStatus, FHE.asEuint8(0));
        vault.lastAttemptedAmount = FHE.add(vault.lastAttemptedAmount, FHE.asEuint64(0));

        _syncCompliancePermissions(msg.sender, vault);

        emit AuditorAccessRevoked(msg.sender, auditor);
    }

    // =========================================================================
    // Public View Functions
    // =========================================================================

    function getVaultMeta(
        address vaultOwner
    )
        external
        view
        returns (
            bool initialized,
            address token,
            address agent,
            address firewallSigner,
            uint8 maxRiskScore,
            bool frozen,
            uint48 lastDayTimestamp,
            uint256 txCount
        )
    {
        VaultPolicy storage vault = _vaults[vaultOwner];
        return (
            vault.initialized,
            address(vault.token),
            vault.agent,
            vault.firewallSigner,
            vault.maxRiskScore,
            vault.frozen,
            vault.lastDayTimestamp,
            vault.txCount
        );
    }

    function getEncryptedVaultHandles(
        address vaultOwner
    )
        external
        view
        returns (
            euint64 maxPerTx,
            euint64 dailyCap,
            euint64 spentToday,
            euint8 lastStatus,
            euint64 lastAttemptedAmount
        )
    {
        VaultPolicy storage vault = _vaults[vaultOwner];
        return (
            vault.maxPerTx,
            vault.dailyCap,
            vault.spentToday,
            vault.lastStatus,
            vault.lastAttemptedAmount
        );
    }

    function getDarkOrder(
        uint256 orderId
    )
        external
        view
        returns (
            address vaultOwner,
            address token,
            address recipient,
            euint64 amount,
            euint64 triggerPrice,
            bool buyWhenPriceAtOrBelow,
            uint48 expiry,
            bool cancelled,
            uint256 executionAttempts
        )
    {
        DarkOrder storage order = _darkOrders[orderId];
        return (
            order.vaultOwner,
            order.token,
            order.recipient,
            order.amount,
            order.triggerPrice,
            order.buyWhenPriceAtOrBelow,
            order.expiry,
            order.cancelled,
            order.executionAttempts
        );
    }

    function isAuditorValid(address vaultOwner, address auditor) public view returns (bool) {
        uint48 until = auditorExpiry[vaultOwner][auditor];
        return until != 0 && block.timestamp <= until;
    }

    function domainSeparator() external view returns (bytes32) {
        return _domainSeparatorV4();
    }

    // =========================================================================
    // Internal Helpers
    // =========================================================================

    function _validateExecutionCaller(
        address vaultOwner,
        address recipient
    ) internal view returns (VaultPolicy storage vault) {
        if (vaultOwner == address(0) || recipient == address(0)) {
            revert InvalidAddress();
        }
        vault = _vaults[vaultOwner];
        if (!vault.initialized) {
            revert VaultNotConfigured();
        }
        if (vault.frozen) {
            revert VaultEmergencyFrozen();
        }
        if (msg.sender != vault.agent && msg.sender != vaultOwner) {
            revert UnauthorizedCaller();
        }
    }

    function _verifyAndConsumeAttestation(
        VaultPolicy storage vault,
        address vaultOwner,
        address token,
        address recipient,
        uint8 riskScore,
        uint48 expiry,
        bytes32 nonce,
        bytes calldata firewallSig
    ) internal {
        if (block.timestamp > expiry) {
            revert AttestationExpired(expiry, block.timestamp);
        }
        if (isNonceUsed[vaultOwner][nonce]) {
            revert AttestationNonceAlreadyUsed(nonce);
        }
        if (riskScore > vault.maxRiskScore) {
            revert RiskScoreTooHigh(riskScore, vault.maxRiskScore);
        }

        isNonceUsed[vaultOwner][nonce] = true;

        bytes32 structHash = keccak256(
            abi.encode(
                RISK_ATTESTATION_TYPEHASH,
                vaultOwner,
                token,
                recipient,
                riskScore,
                expiry,
                nonce
            )
        );
        bytes32 digest = _hashTypedDataV4(structHash);
        address recovered = ECDSA.recover(digest, firewallSig);
        if (recovered != vault.firewallSigner) {
            revert InvalidFirewallSignature();
        }
    }

    function _rollDailyWindowIfNeeded(address vaultOwner, VaultPolicy storage vault) internal {
        if (block.timestamp >= uint256(vault.lastDayTimestamp) + 1 days) {
            vault.spentToday = FHE.asEuint64(0);
            FHE.allowThis(vault.spentToday);
            vault.lastDayTimestamp = uint48(block.timestamp);
            emit DailySpendWindowReset(vaultOwner, vault.lastDayTimestamp);
        }
    }

    function _computeRemainingDaily(VaultPolicy storage vault) internal returns (euint64) {
        ebool hasRemaining = FHE.ge(vault.dailyCap, vault.spentToday);
        euint64 rawDiff = FHE.sub(vault.dailyCap, vault.spentToday);
        return FHE.select(hasRemaining, rawDiff, FHE.asEuint64(0));
    }

    function _evaluatePaymentBudget(
        VaultPolicy storage vault,
        euint64 requestedAmount
    ) internal returns (euint64 clampedAmount, euint8 status) {
        ebool withinPerTx = FHE.le(requestedAmount, vault.maxPerTx);
        euint64 remainingDaily = _computeRemainingDaily(vault);
        ebool withinDailyCap = FHE.le(requestedAmount, remainingDaily);
        ebool approved = FHE.and(withinPerTx, withinDailyCap);

        clampedAmount = FHE.select(approved, requestedAmount, FHE.asEuint64(0));

        euint8 clampReason = FHE.select(
            withinPerTx,
            FHE.asEuint8(STATUS_CLAMPED_DAILY_CAP),
            FHE.asEuint8(STATUS_CLAMPED_PER_TX)
        );
        status = FHE.select(approved, FHE.asEuint8(STATUS_EXECUTED), clampReason);
    }

    function _evaluateDarkOrder(
        VaultPolicy storage vault,
        DarkOrder storage order,
        uint64 currentMarketPrice
    ) internal returns (euint64 clampedAmount, euint8 status) {
        euint64 marketPriceEnc = FHE.asEuint64(currentMarketPrice);
        ebool priceMet = order.buyWhenPriceAtOrBelow
            ? FHE.le(marketPriceEnc, order.triggerPrice)
            : FHE.ge(marketPriceEnc, order.triggerPrice);

        ebool hasOrderBalance = FHE.gt(order.amount, FHE.asEuint64(0));
        ebool orderTriggered = FHE.and(priceMet, hasOrderBalance);

        ebool withinPerTx = FHE.le(order.amount, vault.maxPerTx);
        euint64 remainingDaily = _computeRemainingDaily(vault);
        ebool withinDailyCap = FHE.le(order.amount, remainingDaily);
        ebool withinBudget = FHE.and(withinPerTx, withinDailyCap);

        ebool canExecute = FHE.and(orderTriggered, withinBudget);
        clampedAmount = FHE.select(canExecute, order.amount, FHE.asEuint64(0));

        euint8 budgetClampStatus = FHE.select(
            withinPerTx,
            FHE.asEuint8(STATUS_CLAMPED_DAILY_CAP),
            FHE.asEuint8(STATUS_CLAMPED_PER_TX)
        );
        euint8 triggeredStatus = FHE.select(
            withinBudget,
            FHE.asEuint8(STATUS_DARK_ORDER_FILLED),
            budgetClampStatus
        );
        status = FHE.select(
            orderTriggered,
            triggeredStatus,
            FHE.asEuint8(STATUS_DARK_ORDER_SKIPPED)
        );
    }

    function _settleConfidentialTransfer(
        VaultPolicy storage vault,
        address vaultOwner,
        address recipient,
        euint64 clampedAmount
    ) internal returns (euint64 transferred) {
        FHE.allowTransient(clampedAmount, address(vault.token));
        transferred = vault.token.confidentialTransferFrom(vaultOwner, recipient, clampedAmount);

        FHE.allowThis(transferred);
        FHE.allow(transferred, vaultOwner);
        FHE.allow(transferred, recipient);
    }

    function _syncCompliancePermissions(address vaultOwner, VaultPolicy storage vault) internal {
        FHE.allowThis(vault.spentToday);
        FHE.allow(vault.spentToday, vaultOwner);

        FHE.allowThis(vault.lastStatus);
        FHE.allow(vault.lastStatus, vaultOwner);

        FHE.allowThis(vault.lastAttemptedAmount);
        FHE.allow(vault.lastAttemptedAmount, vaultOwner);

        address[] storage auditors = _vaultAuditors[vaultOwner];
        uint256 len = auditors.length;
        for (uint256 i = 0; i < len; ++i) {
            address auditor = auditors[i];
            if (isAuditorValid(vaultOwner, auditor)) {
                FHE.allow(vault.spentToday, auditor);
                FHE.allow(vault.lastStatus, auditor);
                FHE.allow(vault.lastAttemptedAmount, auditor);
            }
        }
    }
}
