// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint8, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ZamaBscConfig} from "./config/ZamaBscConfig.sol";

/**
 * @title IAggregatorV3
 * @notice Chainlink / Binance Oracle AggregatorV3 interface for optional on-chain dark order price bounds.
 */
interface IAggregatorV3 {
    function latestRoundData()
        external
        view
        returns (
            uint80 roundId,
            int256 answer,
            uint256 startedAt,
            uint256 updatedAt,
            uint80 answeredInRound
        );

    function decimals() external view returns (uint8);
}

/**
 * @title CipherVaultGovernor
 * @notice Dual-Layer FHE-Encrypted ERC-7984 AI Spend Governor, Confidential Dark Limit Orders,
 *         Selective Compliance Disclosure & EIP-712 Pre-Trade Web3 Security Firewall on BNB Smart Chain.
 */
contract CipherVaultGovernor is ZamaBscConfig, EIP712, ReentrancyGuard {
    // =========================================================================
    // EIP-712 Pre-Trade Security Firewall Typehashes
    // =========================================================================

    bytes32 public constant RISK_ATTESTATION_TYPEHASH =
        keccak256(
            "RiskAttestation(address vaultOwner,address token,address recipient,uint8 riskScore,uint48 expiry,bytes32 nonce)"
        );

    bytes32 public constant DARK_ORDER_ATTESTATION_TYPEHASH =
        keccak256(
            "DarkOrderAttestation(uint256 orderId,address vaultOwner,address token,address recipient,uint64 currentMarketPrice,uint8 riskScore,uint48 expiry,bytes32 nonce)"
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
    uint8 public constant STATUS_INSUFFICIENT_BALANCE = 6;

    uint256 public constant MAX_AUDITORS_PER_VAULT = 16;

    // =========================================================================
    // Custom Errors
    // =========================================================================

    error InvalidAddress();
    error InvalidMaxRiskScore(uint8 provided);
    error InvalidExpiry(uint48 expiry);
    error InvalidMarketPrice();
    error InvalidOracleConfig();
    error StaleOraclePrice();
    error OraclePriceDeviation(uint64 providedPrice, uint64 oraclePrice);
    error SignedDarkOrderPriceRequired();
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
    error AuditorNotActive(address auditor);
    error AuditorStillActive(address auditor, uint48 until);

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

    mapping(address vaultOwner => address oracle) public vaultPriceOracle;
    mapping(address vaultOwner => uint48 maxStaleness) public vaultOracleMaxStaleness;
    mapping(address vaultOwner => uint16 maxDeviationBps) public vaultOracleMaxDeviationBps;
    mapping(address vaultOwner => bool required) public requireSignedDarkOrderPrice;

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

    event PriceOracleConfigured(
        address indexed vaultOwner,
        address indexed oracle,
        uint48 maxStaleness,
        uint16 maxDeviationBps
    );

    event SignedDarkOrderPriceRequirementUpdated(address indexed vaultOwner, bool required);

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
    // Vault Policy Configuration, Oracle & Emergency Controls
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
    ) external nonReentrant {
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
        uint48 alignedUtcDay = uint48((block.timestamp / 1 days) * 1 days);

        if (!vault.initialized) {
            vault.initialized = true;
            vault.spentToday = FHE.asEuint64(0);
            vault.lastStatus = FHE.asEuint8(STATUS_NONE);
            vault.lastAttemptedAmount = FHE.asEuint64(0);
            vault.lastDayTimestamp = alignedUtcDay;
        } else if (tokenChanged) {
            vault.spentToday = FHE.asEuint64(0);
            vault.lastStatus = FHE.asEuint8(STATUS_NONE);
            vault.lastAttemptedAmount = FHE.asEuint64(0);
            vault.lastDayTimestamp = alignedUtcDay;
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
    function setEmergencyFreeze(bool frozen) external nonReentrant {
        VaultPolicy storage vault = _vaults[msg.sender];
        if (!vault.initialized) {
            revert VaultNotConfigured();
        }
        vault.frozen = frozen;
        emit EmergencyFreezeUpdated(msg.sender, frozen);
    }

    /**
     * @notice Configure optional on-chain Chainlink/Binance AggregatorV3 price oracle bounds for dark orders.
     * @dev Pass `oracle = address(0)` to disable on-chain oracle requirement.
     */
    function configurePriceOracle(
        address oracle,
        uint48 maxStaleness,
        uint16 maxDeviationBps
    ) external nonReentrant {
        VaultPolicy storage vault = _vaults[msg.sender];
        if (!vault.initialized) {
            revert VaultNotConfigured();
        }
        if (oracle == address(0)) {
            vaultPriceOracle[msg.sender] = address(0);
            vaultOracleMaxStaleness[msg.sender] = 0;
            vaultOracleMaxDeviationBps[msg.sender] = 0;
            emit PriceOracleConfigured(msg.sender, address(0), 0, 0);
            return;
        }
        if (maxStaleness == 0 || maxDeviationBps > 10_000) {
            revert InvalidOracleConfig();
        }
        vaultPriceOracle[msg.sender] = oracle;
        vaultOracleMaxStaleness[msg.sender] = maxStaleness;
        vaultOracleMaxDeviationBps[msg.sender] = maxDeviationBps;
        emit PriceOracleConfigured(msg.sender, oracle, maxStaleness, maxDeviationBps);
    }

    /**
     * @notice Require dark orders for `msg.sender`'s vault to carry a `firewallSigner` price-bound EIP-712 signature.
     */
    function setRequireSignedDarkOrderPrice(bool required) external nonReentrant {
        VaultPolicy storage vault = _vaults[msg.sender];
        if (!vault.initialized) {
            revert VaultNotConfigured();
        }
        requireSignedDarkOrderPrice[msg.sender] = required;
        emit SignedDarkOrderPriceRequirementUpdated(msg.sender, required);
    }

    // =========================================================================
    // Layer 1 (EIP-712 Firewall) + Layer 2 (FHE Spend Governor) Payment Execution
    // =========================================================================

    /**
     * @notice Execute a confidential ERC-7984 payment governed by Pre-Trade Firewall + FHE budget caps.
     * @dev Callable by the vault's authorized `agent` OR `vaultOwner`. Never leaks budget cap overflows via revert;
     *      instead branchlessly clamps transfer to `0` and writes encrypted `euint8` status `1`, `2`, `3`, or `6`.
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

        vault.txCount += 1;
        uint256 currentTxCount = vault.txCount;

        transferred = _settleConfidentialTransfer(vault, vaultOwner, recipient, clampedAmount);

        ebool settledFull = FHE.eq(transferred, clampedAmount);
        vault.spentToday = FHE.add(vault.spentToday, transferred);
        vault.lastStatus = FHE.select(
            settledFull,
            status,
            FHE.asEuint8(STATUS_INSUFFICIENT_BALANCE)
        );
        vault.lastAttemptedAmount = requestedAmount;

        _syncCompliancePermissions(vaultOwner, vault);

        emit ConfidentialPaymentProcessed(
            vaultOwner,
            address(vault.token),
            recipient,
            msg.sender,
            riskScore,
            nonce,
            currentTxCount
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
    ) external nonReentrant returns (uint256 orderId) {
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
        (DarkOrder storage order, VaultPolicy storage vault, address vaultOwner) =
            _loadAndValidateDarkOrder(orderId);

        if (requireSignedDarkOrderPrice[vaultOwner]) {
            revert SignedDarkOrderPriceRequired();
        }

        _validateDarkOrderMarketPrice(vaultOwner, currentMarketPrice);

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

        transferred = _settleValidatedDarkOrder(
            orderId,
            order,
            vault,
            currentMarketPrice,
            riskScore,
            nonce
        );
    }

    /**
     * @notice Evaluate and settle a dark limit order using a `firewallSigner` EIP-712 attestation that also
     *         cryptographically authenticates `(orderId, currentMarketPrice)`.
     */
    function executeDarkOrderWithPriceAttestation(
        uint256 orderId,
        uint64 currentMarketPrice,
        uint8 riskScore,
        uint48 attestationExpiry,
        bytes32 nonce,
        bytes calldata firewallSig
    ) external nonReentrant returns (euint64 transferred) {
        (DarkOrder storage order, VaultPolicy storage vault, address vaultOwner) =
            _loadAndValidateDarkOrder(orderId);

        _validateDarkOrderMarketPrice(vaultOwner, currentMarketPrice);

        _verifyAndConsumeDarkOrderAttestation(
            vault,
            orderId,
            order,
            currentMarketPrice,
            riskScore,
            attestationExpiry,
            nonce,
            firewallSig
        );

        transferred = _settleValidatedDarkOrder(
            orderId,
            order,
            vault,
            currentMarketPrice,
            riskScore,
            nonce
        );
    }

    /**
     * @notice Cancel an active dark limit order (callable only by `order.vaultOwner`).
     */
    function cancelDarkOrder(uint256 orderId) external nonReentrant {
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
    function grantAuditorAccess(address auditor, uint48 until) external nonReentrant {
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
     * @notice Revoke auditor access immediately, evict the auditor slot via swap-and-pop, and rotate
     *         compliance ciphertext handles so revoked auditors cannot decrypt current vault handles.
     */
    function revokeAuditorAccess(address auditor) external nonReentrant {
        VaultPolicy storage vault = _vaults[msg.sender];
        if (!vault.initialized) {
            revert VaultNotConfigured();
        }
        if (auditor == address(0)) {
            revert InvalidAddress();
        }
        if (!_isTrackedAuditor[msg.sender][auditor]) {
            revert AuditorNotActive(auditor);
        }

        _evictAuditorAndRotateHandles(msg.sender, vault, auditor);
    }

    /**
     * @notice Evict an expired auditor (`block.timestamp > until`) and rotate all 3 compliance ciphertext
     *         handles so expired auditors lose ACL decryption capability on current resting handles.
     */
    function pruneExpiredAuditor(address vaultOwner, address auditor) external nonReentrant {
        if (vaultOwner == address(0) || auditor == address(0)) {
            revert InvalidAddress();
        }
        VaultPolicy storage vault = _vaults[vaultOwner];
        if (!vault.initialized) {
            revert VaultNotConfigured();
        }
        if (!_isTrackedAuditor[vaultOwner][auditor]) {
            revert AuditorNotActive(auditor);
        }
        uint48 exp = auditorExpiry[vaultOwner][auditor];
        if (exp == 0 || block.timestamp <= exp) {
            revert AuditorStillActive(auditor, exp);
        }

        _evictAuditorAndRotateHandles(vaultOwner, vault, auditor);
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

    function _loadAndValidateDarkOrder(
        uint256 orderId
    )
        internal
        view
        returns (DarkOrder storage order, VaultPolicy storage vault, address vaultOwner)
    {
        order = _darkOrders[orderId];
        vaultOwner = order.vaultOwner;
        if (vaultOwner == address(0)) {
            revert DarkOrderNotFound(orderId);
        }
        if (order.cancelled) {
            revert DarkOrderIsCancelled(orderId);
        }
        if (block.timestamp > order.expiry) {
            revert DarkOrderExpired(orderId, order.expiry);
        }

        vault = _validateExecutionCaller(vaultOwner, order.recipient);
        if (order.token != address(vault.token)) {
            revert TokenMismatch(address(vault.token), order.token);
        }
    }

    function _validateDarkOrderMarketPrice(
        address vaultOwner,
        uint64 currentMarketPrice
    ) internal view {
        if (currentMarketPrice == 0 || currentMarketPrice == type(uint64).max) {
            revert InvalidMarketPrice();
        }

        address oracle = vaultPriceOracle[vaultOwner];
        if (oracle == address(0)) {
            return;
        }

        (uint80 roundId, int256 answer, , uint256 updatedAt, uint80 answeredInRound) =
            IAggregatorV3(oracle).latestRoundData();

        uint48 maxStaleness = vaultOracleMaxStaleness[vaultOwner];
        if (
            answer <= 0 ||
            updatedAt == 0 ||
            answeredInRound < roundId ||
            updatedAt > block.timestamp ||
            block.timestamp - updatedAt > maxStaleness
        ) {
            revert StaleOraclePrice();
        }

        uint8 feedDecimals = IAggregatorV3(oracle).decimals();
        uint256 normalized;
        if (feedDecimals > 6) {
            uint8 diff = feedDecimals - 6;
            if (diff > 30) {
                revert InvalidOracleConfig();
            }
            normalized = uint256(answer) / (10 ** diff);
        } else if (feedDecimals < 6) {
            normalized = uint256(answer) * (10 ** (6 - feedDecimals));
        } else {
            normalized = uint256(answer);
        }

        if (normalized == 0 || normalized > type(uint64).max) {
            revert StaleOraclePrice();
        }

        uint256 market = uint256(currentMarketPrice);
        uint256 absDiff = market > normalized ? market - normalized : normalized - market;
        uint256 maxAllowedDiff =
            (normalized * uint256(vaultOracleMaxDeviationBps[vaultOwner])) / 10_000;
        if (absDiff > maxAllowedDiff) {
            revert OraclePriceDeviation(currentMarketPrice, uint64(normalized));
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
        _consumeAttestationMeta(vault, vaultOwner, riskScore, expiry, nonce);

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
        _verifyFirewallDigest(vault.firewallSigner, structHash, firewallSig);
    }

    function _verifyAndConsumeDarkOrderAttestation(
        VaultPolicy storage vault,
        uint256 orderId,
        DarkOrder storage order,
        uint64 currentMarketPrice,
        uint8 riskScore,
        uint48 expiry,
        bytes32 nonce,
        bytes calldata firewallSig
    ) internal {
        address vaultOwner = order.vaultOwner;
        _consumeAttestationMeta(vault, vaultOwner, riskScore, expiry, nonce);

        bytes32 structHash = keccak256(
            abi.encode(
                DARK_ORDER_ATTESTATION_TYPEHASH,
                orderId,
                vaultOwner,
                order.token,
                order.recipient,
                currentMarketPrice,
                riskScore,
                expiry,
                nonce
            )
        );
        _verifyFirewallDigest(vault.firewallSigner, structHash, firewallSig);
    }

    function _consumeAttestationMeta(
        VaultPolicy storage vault,
        address vaultOwner,
        uint8 riskScore,
        uint48 expiry,
        bytes32 nonce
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
    }

    function _verifyFirewallDigest(
        address expectedSigner,
        bytes32 structHash,
        bytes calldata firewallSig
    ) internal view {
        bytes32 digest = _hashTypedDataV4(structHash);
        address recovered = ECDSA.recover(digest, firewallSig);
        if (recovered != expectedSigner) {
            revert InvalidFirewallSignature();
        }
    }

    function _settleValidatedDarkOrder(
        uint256 orderId,
        DarkOrder storage order,
        VaultPolicy storage vault,
        uint64 currentMarketPrice,
        uint8 riskScore,
        bytes32 nonce
    ) internal returns (euint64 transferred) {
        address vaultOwner = order.vaultOwner;
        _rollDailyWindowIfNeeded(vaultOwner, vault);

        euint64 attemptedOrderAmount = order.amount;
        (euint64 clampedAmount, euint8 status) = _evaluateDarkOrder(
            vault,
            order,
            currentMarketPrice
        );

        order.executionAttempts += 1;
        uint256 currentAttempts = order.executionAttempts;
        vault.txCount += 1;

        transferred = _settleConfidentialTransfer(vault, vaultOwner, order.recipient, clampedAmount);

        // Homomorphically deduct transferred amount so a filled order becomes 0 (preventing double-fill)
        // while a skipped or insufficient-balance order (transferred == 0) retains its full encrypted amount.
        order.amount = FHE.sub(order.amount, transferred);
        FHE.allowThis(order.amount);
        FHE.allow(order.amount, vaultOwner);

        ebool settledFull = FHE.eq(transferred, clampedAmount);
        vault.spentToday = FHE.add(vault.spentToday, transferred);
        vault.lastStatus = FHE.select(
            settledFull,
            status,
            FHE.asEuint8(STATUS_INSUFFICIENT_BALANCE)
        );
        vault.lastAttemptedAmount = attemptedOrderAmount;

        _syncCompliancePermissions(vaultOwner, vault);

        emit DarkOrderEvaluated(
            orderId,
            vaultOwner,
            order.recipient,
            currentMarketPrice,
            riskScore,
            nonce,
            currentAttempts
        );
    }

    function _rollDailyWindowIfNeeded(address vaultOwner, VaultPolicy storage vault) internal {
        uint48 alignedUtcDay = uint48((block.timestamp / 1 days) * 1 days);
        if (alignedUtcDay > vault.lastDayTimestamp) {
            vault.spentToday = FHE.asEuint64(0);
            FHE.allowThis(vault.spentToday);
            vault.lastDayTimestamp = alignedUtcDay;
            emit DailySpendWindowReset(vaultOwner, alignedUtcDay);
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

    function _evictAuditorAndRotateHandles(
        address vaultOwner,
        VaultPolicy storage vault,
        address auditor
    ) internal {
        auditorExpiry[vaultOwner][auditor] = 0;
        _isTrackedAuditor[vaultOwner][auditor] = false;

        address[] storage auditors = _vaultAuditors[vaultOwner];
        uint256 len = auditors.length;
        for (uint256 i = 0; i < len; ++i) {
            if (auditors[i] == auditor) {
                auditors[i] = auditors[len - 1];
                auditors.pop();
                break;
            }
        }

        // Refresh ciphertext handles so previously permitted handle IDs are superseded in storage
        vault.spentToday = FHE.add(vault.spentToday, FHE.asEuint64(0));
        vault.lastStatus = FHE.add(vault.lastStatus, FHE.asEuint8(0));
        vault.lastAttemptedAmount = FHE.add(vault.lastAttemptedAmount, FHE.asEuint64(0));

        _syncCompliancePermissions(vaultOwner, vault);

        emit AuditorAccessRevoked(vaultOwner, auditor);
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
