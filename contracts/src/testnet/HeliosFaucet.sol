// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @title IMintable
/// @author Dev Dee
/// @notice The one function the faucet needs from a test stock.
interface IMintable {
    /// @notice Create `amount` new tokens for `to`.
    /// @param to Receiver.
    /// @param amount Number of base units.
    function mint(address to, uint256 amount) external;
}

/// @title HeliosFaucet
/// @author Dev Dee
/// @notice TESTNET ONLY. Hands out Helios test stocks, which have no value and represent no shares.
///         Needs the mint role on every token it drips.
contract HeliosFaucet is Ownable2Step {
    /// @notice Time an address must wait between claims.
    uint256 public constant COOLDOWN = 1 days;
    /// @notice Most tokens the faucet will drip, which bounds the gas of a claim.
    uint256 public constant MAX_TOKENS = 10;

    /// @notice Earliest time each address may claim again.
    mapping(address account => uint256 timestamp) public nextClaimAt;

    address[] private _tokens;
    mapping(address token => uint256 amount) private _drips;

    /// @notice A token's drip was set.
    /// @param token The test stock.
    /// @param amount Base units sent per claim.
    event DripSet(address indexed token, uint256 amount);
    /// @notice An address claimed.
    /// @param account Receiver.
    event Claimed(address indexed account);

    /// @notice The address claimed too recently.
    /// @param availableAt When it may claim again.
    error TooSoon(uint256 availableAt);
    /// @notice A token or amount is invalid, or the token list is full.
    error InvalidDrip();
    /// @notice No token has been registered yet.
    error NothingToClaim();

    /// @notice Deploy with the account that registers tokens.
    /// @param owner_ That account.
    constructor(address owner_) Ownable(owner_) {}

    /// @notice Register a token or change how much of it a claim sends.
    /// @param token The test stock.
    /// @param amount Base units per claim; must be non-zero.
    function setDrip(address token, uint256 amount) external onlyOwner {
        if (token == address(0) || amount == 0) revert InvalidDrip();
        if (_drips[token] == 0) {
            if (_tokens.length == MAX_TOKENS) revert InvalidDrip();
            _tokens.push(token);
        }
        _drips[token] = amount;
        emit DripSet(token, amount);
    }

    /// @notice Receive every registered test stock.
    function claim() external {
        uint256 length = _tokens.length;
        if (length == 0) revert NothingToClaim();
        uint256 availableAt = nextClaimAt[msg.sender];
        // A one-day cooldown is not sensitive to block timestamp drift.
        // slither-disable-next-line timestamp
        if (availableAt > block.timestamp) revert TooSoon(availableAt);
        nextClaimAt[msg.sender] = block.timestamp + COOLDOWN;
        emit Claimed(msg.sender);
        // Bounded by MAX_TOKENS; only owner-registered tokens are called.
        // slither-disable-start calls-loop
        for (uint256 i = 0; i < length; ++i) {
            address token = _tokens[i];
            IMintable(token).mint(msg.sender, _drips[token]);
        }
        // slither-disable-end calls-loop
    }

    /// @notice Registered tokens and the amount each claim sends.
    /// @return tokens Token addresses.
    /// @return amounts Base units per claim, in the same order.
    function drips() external view returns (address[] memory tokens, uint256[] memory amounts) {
        tokens = _tokens;
        amounts = new uint256[](tokens.length);
        for (uint256 i = 0; i < tokens.length; ++i) {
            amounts[i] = _drips[tokens[i]];
        }
    }
}
