// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IB20} from "base-std/interfaces/IB20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {HeliosBase} from "./HeliosBase.t.sol";
import {IHeliosWalls} from "../src/interfaces/IHeliosWalls.sol";

contract HeliosFuzzTest is HeliosBase {
    uint256 private constant MEMBERS = 6;

    function _member(uint256 i) private returns (address who) {
        who = vm.addr(0x1000 + i);
        vm.prank(who);
        IERC20(stock).approve(address(helios), type(uint256).max);
    }

    /// @dev Any mix of stakes and breakers: everyone can exit, nothing is left behind, nothing is created,
    ///      and nobody who stayed to the end gets less than they put in.
    function testFuzz_fullLifecycleConserves(
        uint96[MEMBERS] memory rawStakes,
        uint8 breakers,
        uint16 feeBps,
        bool breakBeforeSeal
    ) public {
        feeBps = uint16(bound(feeBps, 100, 5000));
        address[MEMBERS] memory who;
        uint128[MEMBERS] memory stakes;
        uint256 deposited;
        uint256 id;

        for (uint256 i = 0; i < MEMBERS; ++i) {
            who[i] = _member(i);
            stakes[i] = uint128(bound(rawStakes[i], 1, type(uint96).max));
            deposited += stakes[i];
            vm.prank(admin);
            IB20(stock).mint(who[i], stakes[i]);
            if (i == 0) {
                IHeliosWalls.RaiseParams memory p = _params(stakes[0]);
                p.minStake = 1;
                p.breakFeeBps = feeBps;
                vm.prank(who[0]);
                id = helios.raiseWall(p);
            } else {
                _join(id, who[i], stakes[i]);
            }
        }

        if (!breakBeforeSeal) vm.warp(helios.getWall(id).sealsAt);
        for (uint256 i = 0; i < MEMBERS; ++i) {
            if (breakers & (1 << i) != 0) {
                (uint256 expected,,) = helios.previewBreak(id, who[i]);
                assertEq(_break(id, who[i]), expected);
            }
        }

        _mature(id);
        for (uint256 i = 0; i < MEMBERS; ++i) {
            if (breakers & (1 << i) == 0) assertGe(_withdraw(id, who[i]), stakes[i]);
        }

        uint256 returned;
        for (uint256 i = 0; i < MEMBERS; ++i) {
            returned += _bal(who[i]);
        }
        assertEq(returned, deposited);
        assertEq(helios.getWall(id).balance, 0);
        assertEq(_bal(address(helios)), 0);
    }

    function testFuzz_breakNeverPaysMoreThanStakeWhenOthersHold(uint128 stake, uint16 feeBps) public {
        stake = uint128(bound(stake, 1, 1_000 * UNIT));
        feeBps = uint16(bound(feeBps, 100, 5000));
        IHeliosWalls.RaiseParams memory p = _params(UNIT);
        p.minStake = 1;
        p.breakFeeBps = feeBps;
        vm.prank(alice);
        uint256 id = helios.raiseWall(p);
        _join(id, bob, stake);

        uint256 payout = _break(id, bob);
        assertLt(payout, stake);
        assertGe((uint256(stake) - payout) * 10_000, uint256(stake) * feeBps);
    }
}
