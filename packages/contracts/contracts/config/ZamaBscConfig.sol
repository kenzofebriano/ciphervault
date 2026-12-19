// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE} from "@fhevm/solidity/lib/FHE.sol";
import {CoprocessorConfig} from "@fhevm/solidity/lib/Impl.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @title ZamaBscConfig
 * @notice Network-aware FHEVM configuration targeting Official Zama BNB Smart Chain Testnet (Chain ID: 97)
 *         while seamlessly supporting local Hardhat FHEVM testing (Chain ID: 31337).
 */
abstract contract ZamaBscConfig {
    uint256 public constant BSC_TESTNET_CHAIN_ID = 97;

    /// @notice Official Zama BSC Testnet Coprocessor Infrastructure (Chain ID 97)
    address public constant BSC_TESTNET_ACL = 0x9Adac873Ae2f737AF011f0778305Cff0B220ac36;
    address public constant BSC_TESTNET_FHEVM_EXECUTOR = 0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08;
    address public constant BSC_TESTNET_INPUT_VERIFIER = 0xDd378841F0125656b97818d9d371e1027Df4c424;
    address public constant BSC_TESTNET_KMS_VERIFIER = 0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB;
    address public constant BSC_TESTNET_DECRYPTION_GATEWAY = 0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478;

    constructor() {
        if (block.chainid == BSC_TESTNET_CHAIN_ID) {
            FHE.setCoprocessor(
                CoprocessorConfig({
                    ACLAddress: BSC_TESTNET_ACL,
                    CoprocessorAddress: BSC_TESTNET_FHEVM_EXECUTOR,
                    KMSVerifierAddress: BSC_TESTNET_KMS_VERIFIER
                })
            );
        } else {
            FHE.setCoprocessor(ZamaConfig.getEthereumCoprocessorConfig());
        }
    }
}
