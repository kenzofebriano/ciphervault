// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {ZamaBscConfig} from "../config/ZamaBscConfig.sol";

/**
 * @title MockConfidentialUSDC
 * @notice ERC-7984 Confidential USDC mock token for local Hardhat FHEVM testing and demo flows.
 */
contract MockConfidentialUSDC is ZamaBscConfig, ERC7984 {
    constructor() ERC7984("Confidential USD Coin", "cUSDC", "https://ciphervault.finance/cusdc") {}

    /**
     * @notice Convenience faucet/test helper to mint `clearAmount` (6 decimals) as encrypted `euint64`.
     */
    function mint(address to, uint64 clearAmount) external returns (euint64 transferred) {
        euint64 encAmount = FHE.asEuint64(clearAmount);
        transferred = _mint(to, encAmount);
    }

    /**
     * @notice Mint confidential balance from an external FHE ciphertext + ZKPoK input proof.
     */
    function confidentialMint(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred) {
        euint64 encAmount = FHE.fromExternal(encryptedAmount, inputProof);
        transferred = _mint(to, encAmount);
    }
}
