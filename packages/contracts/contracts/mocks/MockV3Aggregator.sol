// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

/**
 * @title MockV3Aggregator
 * @notice Minimal Chainlink/Binance AggregatorV3 mock for testing CipherVaultGovernor oracle bounds.
 */
contract MockV3Aggregator {
    uint8 public immutable decimals;
    uint80 public roundId;
    int256 public answer;
    uint256 public updatedAt;
    uint80 public answeredInRound;

    constructor(uint8 decimals_, int256 initialAnswer) {
        decimals = decimals_;
        updateAnswer(initialAnswer);
    }

    function updateAnswer(int256 newAnswer) public {
        roundId += 1;
        answer = newAnswer;
        updatedAt = block.timestamp;
        answeredInRound = roundId;
    }

    function setRoundData(
        uint80 roundId_,
        int256 answer_,
        uint256 updatedAt_,
        uint80 answeredInRound_
    ) external {
        roundId = roundId_;
        answer = answer_;
        updatedAt = updatedAt_;
        answeredInRound = answeredInRound_;
    }

    function latestRoundData()
        external
        view
        returns (
            uint80,
            int256,
            uint256,
            uint256,
            uint80
        )
    {
        return (roundId, answer, updatedAt, updatedAt, answeredInRound);
    }
}
