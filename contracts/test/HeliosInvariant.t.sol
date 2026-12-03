// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {CommonBase} from "forge-std/Base.sol";
import {StdUtils} from "forge-std/StdUtils.sol";
import {IB20} from "base-std/interfaces/IB20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {HeliosBase} from "./HeliosBase.t.sol";
import {HeliosWalls} from "../src/HeliosWalls.sol";
import {IHeliosWalls} from "../src/interfaces/IHeliosWalls.sol";

/// @dev Drives random raise / join / break / withdraw / time-travel sequences. Every call it makes must
///      succeed (`fail_on_revert`), so it also proves that no legal action can get stuck.
contract Handler is CommonBase, StdUtils {
    uint256 public constant ACTORS = 8;
    uint256 private constant MAX_WALLS = 4;

    HeliosWalls private immutable helios;
    address private immutable stock;
    address private immutable minter;

    uint256 public deposited;
    uint256 public paidOut;
    uint256 public joins;
    uint256 public breaks;
    uint256 public withdrawals;

    constructor(HeliosWalls helios_, address stock_, address minter_) {
        helios = helios_;
        stock = stock_;
        minter = minter_;
        for (uint256 i = 0; i < ACTORS; ++i) {
            vm.prank(actor(i));
            IERC20(stock_).approve(address(helios_), type(uint256).max);
        }
    }

    function actor(uint256 i) public pure returns (address) {
        return address(uint160(0xA11CE000 + i));
    }

    function raiseWall(uint256 who, uint128 stake, uint16 feeBps, uint40 hold) external {
        if (helios.wallCount() >= MAX_WALLS) return;
        address captain = actor(who % ACTORS);
        stake = _mint(captain, stake);
        IHeliosWalls.RaiseParams memory p = IHeliosWalls.RaiseParams({
            token: stock,
            name: "wall",
            emblem: 0,
            recruitDuration: 1 days,
            holdDuration: uint40(bound(hold, 10 minutes, 5 days)),
            breakFeeBps: uint16(bound(feeBps, 100, 5000)),
            minStake: 1,
            stake: stake
        });
        vm.prank(captain);
        helios.raiseWall(p);
        deposited += stake;
        ++joins;
    }

    function join(uint256 wallSeed, uint256 who, uint128 stake) external {
        uint256 id = _wall(wallSeed);
        if (id == 0 || block.timestamp >= helios.getWall(id).sealsAt) return;
        address member = actor(who % ACTORS);
        if (helios.getPosition(id, member).standing != IHeliosWalls.Standing.None) return;
        stake = _mint(member, stake);
        vm.prank(member);
        helios.joinWall(id, stake);
        deposited += stake;
        ++joins;
    }

    function breakRanks(uint256 wallSeed, uint256 who) external {
        uint256 id = _wall(wallSeed);
        if (id == 0 || block.timestamp >= helios.getWall(id).endsAt) return;
        address member = _holder(id, who);
        if (member == address(0)) return;
        (uint256 expected,,) = helios.previewBreak(id, member);
        vm.prank(member);
        uint256 payout = helios.breakRanks(id, expected);
        paidOut += payout;
        ++breaks;
    }

    function withdraw(uint256 wallSeed, uint256 who) external {
        uint256 id = _wall(wallSeed);
        if (id == 0 || block.timestamp < helios.getWall(id).endsAt) return;
        address member = _holder(id, who);
        if (member == address(0)) return;
        vm.prank(member);
        paidOut += helios.withdraw(id);
        ++withdrawals;
    }

    function warp(uint256 secondsForward) external {
        vm.warp(block.timestamp + bound(secondsForward, 1, 12 hours));
    }

    function _mint(address to, uint128 stake) private returns (uint128 amount) {
        amount = uint128(bound(stake, 1, 1e18));
        vm.prank(minter);
        IB20(stock).mint(to, amount);
    }

    function _wall(uint256 seed) private view returns (uint256) {
        uint256 count = helios.wallCount();
        return count == 0 ? 0 : 1 + (seed % count);
    }

    function _holder(uint256 id, uint256 seed) private view returns (address) {
        for (uint256 i = 0; i < ACTORS; ++i) {
            address candidate = actor((seed % ACTORS + i) % ACTORS);
            if (helios.getPosition(id, candidate).standing == IHeliosWalls.Standing.Holding) return candidate;
        }
        return address(0);
    }
}

contract HeliosInvariantTest is HeliosBase {
    Handler private handler;

    function setUp() public override {
        super.setUp();
        handler = new Handler(helios, stock, admin);
        targetContract(address(handler));
    }

    /// @dev The contract holds exactly what its walls say they hold.
    function invariant_tokenBalanceEqualsSumOfWallBalances() public view {
        uint256 sum;
        for (uint256 id = 1; id <= helios.wallCount(); ++id) {
            sum += helios.getWall(id).balance;
        }
        assertEq(_bal(address(helios)), sum);
    }

    /// @dev Every wall can always pay every holder their stake and spoils.
    function invariant_everyWallIsSolvent() public view {
        for (uint256 id = 1; id <= helios.wallCount(); ++id) {
            IHeliosWalls.Wall memory w = helios.getWall(id);
            IHeliosWalls.MemberView[] memory roster = helios.getRoster(id, 0, type(uint256).max);
            uint256 owed;
            uint256 staked;
            uint256 holding;
            for (uint256 i = 0; i < roster.length; ++i) {
                if (roster[i].standing != IHeliosWalls.Standing.Holding) continue;
                owed += roster[i].stake + roster[i].spoils;
                staked += roster[i].stake;
                ++holding;
            }
            assertGe(w.balance, owed, "insolvent");
            assertEq(w.totalStaked, staked, "stake total drifted");
            assertEq(w.holdingCount, holding, "holder count drifted");
            assertEq(w.memberCount, roster.length, "member count drifted");
            if (holding == 0) assertEq(w.balance, 0, "orphaned funds");
        }
    }

    /// @dev Nothing is created or destroyed.
    function invariant_conservation() public view {
        assertEq(handler.deposited(), handler.paidOut() + _bal(address(helios)));
    }
}
