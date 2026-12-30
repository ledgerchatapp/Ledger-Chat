// SPDX-License-Identifier: MIT
// Test doubles around Shield's real portal: USDC, and the three Aztec contracts it talks to on Ethereum.
pragma solidity ^0.8.24;

contract TestUSDC {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    uint8 public constant decimals = 6;

    function mint(address to, uint256 v) external { balanceOf[to] += v; }
    function approve(address s, uint256 v) external returns (bool) { allowance[msg.sender][s] = v; return true; }
    function transfer(address to, uint256 v) external returns (bool) { balanceOf[msg.sender] -= v; balanceOf[to] += v; return true; }
    function transferFrom(address from, address to, uint256 v) external returns (bool) {
        allowance[from][msg.sender] -= v; balanceOf[from] -= v; balanceOf[to] += v; return true;
    }
}

/// Computes the message key as Aztec's Inbox does: sha256ToField(abi.encode(L1ToL2Msg)).
contract TestInbox {
    struct L1Actor { address actor; uint256 chainId; }
    struct L2Actor { bytes32 actor; uint256 version; }
    struct L1ToL2Msg { L1Actor sender; L2Actor recipient; bytes32 content; bytes32 secretHash; uint256 index; }
    uint256 public next;

    function sendL2Message(L2Actor calldata recipient, bytes32 content, bytes32 secretHash) external returns (bytes32 key, uint256 index) {
        index = next++;
        L1ToL2Msg memory m = L1ToL2Msg(L1Actor(msg.sender, block.chainid), recipient, content, secretHash, index);
        key = bytes32(uint256(sha256(abi.encode(m))) >> 8);
    }
}

contract TestRollup {
    address private immutable inbox;
    constructor(address i) { inbox = i; }
    function getInbox() external view returns (address) { return inbox; }
    function getOutbox() external view returns (address) { return address(this); }
    function getVersion() external pure returns (uint256) { return 2070860440; }
}

contract TestRegistry {
    address private immutable rollup;
    constructor(address r) { rollup = r; }
    function getCanonicalRollup() external view returns (address) { return rollup; }
}
