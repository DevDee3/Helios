// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {BaseTest} from "base-std-test/lib/BaseTest.sol";
import {IB20} from "base-std/interfaces/IB20.sol";
import {IB20Asset} from "base-std/interfaces/IB20Asset.sol";
import {IB20Factory} from "base-std/interfaces/IB20Factory.sol";
import {B20FactoryLib} from "base-std/lib/B20FactoryLib.sol";
import {B20Constants} from "base-std/lib/B20Constants.sol";
import {StdPrecompiles} from "base-std/StdPrecompiles.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {HeliosWalls} from "../src/HeliosWalls.sol";
import {IHeliosWalls} from "../src/interfaces/IHeliosWalls.sol";

/// @dev Runs against B20 tokens: base-std's reference mocks under stock forge, or Base's real
///      precompiles under base-forge with `FOUNDRY_PROFILE=live`.
abstract contract HeliosBase is BaseTest {
    uint40 internal constant RECRUIT = 1 days;
    uint40 internal constant HOLD = 7 days;
    uint16 internal constant FEE_BPS = 1000; // 10%
    uint128 internal constant UNIT = 1e8; // one share at 8 decimals
    uint128 internal constant MIN_STAKE = UNIT / 100;

    HeliosWalls internal helios;
    address internal stock;

    address internal carol = makeAddr("carol");
    address internal dave = makeAddr("dave");

    function setUp() public virtual override {
        super.setUp();
        helios = new HeliosWalls(admin);
        stock = _createStock("Helios Test NVDA", "tNVDA", keccak256("tNVDA"));
        vm.prank(admin);
        helios.setListed(stock, true);

        _fund(alice);
        _fund(bob);
        _fund(carol);
        _fund(dave);
    }

    // ------------------------------------------------------------------ helpers

    function _createStock(string memory name, string memory symbol, bytes32 salt) internal returns (address token) {
        bytes[] memory init = new bytes[](5);
        init[0] = B20FactoryLib.encodeGrantRole(B20Constants.MINT_ROLE, admin);
        init[1] = B20FactoryLib.encodeGrantRole(B20Constants.OPERATOR_ROLE, admin);
        init[2] = B20FactoryLib.encodeGrantRole(B20Constants.PAUSE_ROLE, admin);
        init[3] = B20FactoryLib.encodeGrantRole(B20Constants.UNPAUSE_ROLE, admin);
        init[4] = B20FactoryLib.encodeUpdateSupplyCap(type(uint128).max);
        token = StdPrecompiles.B20_FACTORY
            .createB20(
                IB20Factory.B20Variant.ASSET, salt, B20FactoryLib.encodeAssetCreateParams(name, symbol, admin, 8), init
            );
    }

    function _fund(address who) internal {
        vm.prank(admin);
        IB20(stock).mint(who, 1_000 * UNIT);
        vm.prank(who);
        IERC20(stock).approve(address(helios), type(uint256).max);
    }

    function _params(uint128 stake) internal view returns (IHeliosWalls.RaiseParams memory) {
        return IHeliosWalls.RaiseParams({
            token: stock,
            name: "Diamond Dawn",
            emblem: 3,
            recruitDuration: RECRUIT,
            holdDuration: HOLD,
            breakFeeBps: FEE_BPS,
            minStake: MIN_STAKE,
            stake: stake
        });
    }

    function _raise(address captain, uint128 stake) internal returns (uint256 wallId) {
        IHeliosWalls.RaiseParams memory p = _params(stake);
        vm.prank(captain);
        wallId = helios.raiseWall(p);
    }

    function _join(uint256 wallId, address who, uint128 stake) internal {
        vm.prank(who);
        helios.joinWall(wallId, stake);
    }

    function _break(uint256 wallId, address who) internal returns (uint256 payout) {
        vm.prank(who);
        payout = helios.breakRanks(wallId, 0);
    }

    function _withdraw(uint256 wallId, address who) internal returns (uint256 payout) {
        vm.prank(who);
        payout = helios.withdraw(wallId);
    }

    function _bal(address who) internal view returns (uint256) {
        return IERC20(stock).balanceOf(who);
    }

    function _mature(uint256 wallId) internal {
        vm.warp(helios.getWall(wallId).endsAt);
    }
}
