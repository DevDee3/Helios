// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {HeliosBase} from "./HeliosBase.t.sol";
import {HeliosWalls} from "../src/HeliosWalls.sol";
import {IHeliosWalls} from "../src/interfaces/IHeliosWalls.sol";

contract HeliosWallsTest is HeliosBase {
    // ------------------------------------------------------------------ curation

    function test_curation_onlyOwnerCanList() public {
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, attacker));
        vm.prank(attacker);
        helios.setListed(attacker, true);
    }

    function test_curation_rejectsZeroAddress() public {
        vm.expectRevert(IHeliosWalls.ZeroAddress.selector);
        vm.prank(admin);
        helios.setListed(address(0), true);
    }

    function test_curation_listsAndDelists() public {
        assertTrue(helios.isListed(stock));
        assertEq(helios.listedTokens().length, 1);

        vm.expectEmit(address(helios));
        emit IHeliosWalls.TokenListed(stock, false);
        vm.prank(admin);
        helios.setListed(stock, false);

        assertFalse(helios.isListed(stock));
        assertEq(helios.listedTokens().length, 0);
    }

    function test_curation_noEventWhenNothingChanges() public {
        vm.recordLogs();
        vm.prank(admin);
        helios.setListed(stock, true);
        assertEq(vm.getRecordedLogs().length, 0);
    }

    function test_curation_delistingNeverTouchesExistingWalls() public {
        uint256 id = _raise(alice, 10 * UNIT);
        vm.prank(admin);
        helios.setListed(stock, false);

        _join(id, bob, 10 * UNIT);
        _mature(id);
        assertEq(_withdraw(id, alice), 10 * UNIT);
        assertEq(_withdraw(id, bob), 10 * UNIT);

        IHeliosWalls.RaiseParams memory p = _params(UNIT);
        vm.expectRevert(abi.encodeWithSelector(IHeliosWalls.TokenNotListed.selector, stock));
        vm.prank(alice);
        helios.raiseWall(p);
    }

    // ------------------------------------------------------------------ raising

    function test_raise_storesTermsAndSeatsCaptain() public {
        uint40 sealsAt = uint40(block.timestamp) + RECRUIT;
        vm.expectEmit(address(helios));
        emit IHeliosWalls.WallRaised(1, alice, stock, sealsAt, sealsAt + HOLD, FEE_BPS, MIN_STAKE, 3, "Diamond Dawn");
        vm.expectEmit(address(helios));
        emit IHeliosWalls.Joined(1, alice, 10 * UNIT);
        uint256 id = _raise(alice, 10 * UNIT);

        IHeliosWalls.Wall memory w = helios.getWall(id);
        assertEq(id, 1);
        assertEq(helios.wallCount(), 1);
        assertEq(w.token, stock);
        assertEq(w.captain, alice);
        assertEq(w.sealsAt, sealsAt);
        assertEq(w.endsAt, sealsAt + HOLD);
        assertEq(w.breakFeeBps, FEE_BPS);
        assertEq(w.emblem, 3);
        assertEq(w.minStake, MIN_STAKE);
        assertEq(w.name, "Diamond Dawn");
        assertEq(w.memberCount, 1);
        assertEq(w.holdingCount, 1);
        assertEq(w.totalStaked, 10 * UNIT);
        assertEq(w.balance, 10 * UNIT);
        assertEq(_bal(address(helios)), 10 * UNIT);
    }

    function _expectRaiseRevert(IHeliosWalls.RaiseParams memory p, bytes4 selector) internal {
        vm.expectRevert(selector);
        vm.prank(alice);
        helios.raiseWall(p);
    }

    function test_raise_rejectsBadNames() public {
        IHeliosWalls.RaiseParams memory p = _params(UNIT);
        p.name = "";
        _expectRaiseRevert(p, IHeliosWalls.InvalidName.selector);
        p.name = "123456789012345678901234567890123"; // 33 bytes
        _expectRaiseRevert(p, IHeliosWalls.InvalidName.selector);
    }

    function test_raise_rejectsBadDurations() public {
        IHeliosWalls.RaiseParams memory p = _params(UNIT);
        p.recruitDuration = 5 minutes - 1;
        _expectRaiseRevert(p, IHeliosWalls.InvalidDuration.selector);
        p.recruitDuration = 3 days + 1;
        _expectRaiseRevert(p, IHeliosWalls.InvalidDuration.selector);
        p = _params(UNIT);
        p.holdDuration = 10 minutes - 1;
        _expectRaiseRevert(p, IHeliosWalls.InvalidDuration.selector);
        p.holdDuration = 90 days + 1;
        _expectRaiseRevert(p, IHeliosWalls.InvalidDuration.selector);
    }

    function test_raise_acceptsBoundaryTerms() public {
        IHeliosWalls.RaiseParams memory p = _params(UNIT);
        (p.recruitDuration, p.holdDuration, p.breakFeeBps) = (5 minutes, 10 minutes, 100);
        p.name = "12345678901234567890123456789012"; // 32 bytes
        vm.prank(alice);
        helios.raiseWall(p);
        (p.recruitDuration, p.holdDuration, p.breakFeeBps) = (3 days, 90 days, 5000);
        vm.prank(alice);
        helios.raiseWall(p);
        assertEq(helios.wallCount(), 2);
    }

    function test_raise_rejectsBadFee() public {
        IHeliosWalls.RaiseParams memory p = _params(UNIT);
        p.breakFeeBps = 99;
        _expectRaiseRevert(p, IHeliosWalls.InvalidBreakFee.selector);
        p.breakFeeBps = 5001;
        _expectRaiseRevert(p, IHeliosWalls.InvalidBreakFee.selector);
    }

    function test_raise_rejectsBadStakes() public {
        IHeliosWalls.RaiseParams memory p = _params(UNIT);
        p.minStake = 0;
        _expectRaiseRevert(p, IHeliosWalls.InvalidStake.selector);
        p = _params(MIN_STAKE - 1);
        _expectRaiseRevert(p, IHeliosWalls.InvalidStake.selector);
    }

    // ------------------------------------------------------------------ joining

    function test_join_addsMember() public {
        uint256 id = _raise(alice, 10 * UNIT);
        vm.expectEmit(address(helios));
        emit IHeliosWalls.Joined(id, bob, 5 * UNIT);
        _join(id, bob, 5 * UNIT);

        IHeliosWalls.Wall memory w = helios.getWall(id);
        assertEq(w.holdingCount, 2);
        assertEq(w.totalStaked, 15 * UNIT);
        assertEq(w.balance, 15 * UNIT);
    }

    function test_join_revertsOnUnknownWall() public {
        vm.expectRevert(abi.encodeWithSelector(IHeliosWalls.UnknownWall.selector, 7));
        _join(7, bob, UNIT);
    }

    function test_join_openUntilTheLastSecondThenSealed() public {
        uint256 id = _raise(alice, UNIT);
        uint40 sealsAt = helios.getWall(id).sealsAt;
        vm.warp(sealsAt - 1);
        _join(id, bob, UNIT);
        vm.warp(sealsAt);
        vm.expectRevert(IHeliosWalls.WallSealed.selector);
        _join(id, carol, UNIT);
    }

    function test_join_enforcesMinimum() public {
        uint256 id = _raise(alice, UNIT);
        vm.expectRevert(IHeliosWalls.InvalidStake.selector);
        _join(id, bob, MIN_STAKE - 1);
    }

    function test_join_onlyOnce() public {
        uint256 id = _raise(alice, UNIT);
        vm.expectRevert(IHeliosWalls.AlreadyJoined.selector);
        _join(id, alice, UNIT);
    }

    function test_join_noReturnAfterBreakingRanks() public {
        uint256 id = _raise(alice, UNIT);
        _join(id, bob, UNIT);
        _break(id, bob);
        vm.expectRevert(IHeliosWalls.AlreadyJoined.selector);
        _join(id, bob, UNIT);
    }

    function test_join_needsAllowance() public {
        uint256 id = _raise(alice, UNIT);
        vm.prank(bob);
        IERC20(stock).approve(address(helios), 0);
        vm.expectRevert();
        _join(id, bob, UNIT);
        assertEq(helios.getWall(id).holdingCount, 1);
    }

    // ------------------------------------------------------------------ breaking ranks

    function test_break_feeIsSharedProRata() public {
        uint256 id = _raise(alice, 30 * UNIT);
        _join(id, bob, 10 * UNIT);
        _join(id, carol, 20 * UNIT);

        vm.expectEmit(address(helios));
        emit IHeliosWalls.RanksBroken(id, carol, 18 * UNIT, 2 * UNIT, 2 * UNIT);
        assertEq(_break(id, carol), 18 * UNIT);

        // 2 shares of fee split 3:1.
        assertEq(helios.getPosition(id, alice).spoils, 15 * UNIT / 10);
        assertEq(helios.getPosition(id, bob).spoils, 5 * UNIT / 10);
        assertEq(_bal(carol), 998 * UNIT);

        IHeliosWalls.MemberView memory gone = helios.getPosition(id, carol);
        assertEq(uint8(gone.standing), uint8(IHeliosWalls.Standing.Broke));
        assertEq(gone.payout, 18 * UNIT);
        assertEq(gone.spoils, 0);
    }

    function test_break_forfeitsAccruedSpoils() public {
        uint256 id = _raise(alice, 10 * UNIT);
        _join(id, bob, 10 * UNIT);
        _join(id, carol, 10 * UNIT);

        _break(id, carol); // 1 share fee: alice 0.5, bob 0.5
        (uint256 payout, uint256 fee, uint256 lost) = helios.previewBreak(id, bob);
        assertEq(payout, 9 * UNIT);
        assertEq(fee, UNIT);
        assertEq(lost, UNIT / 2);

        assertEq(_break(id, bob), 9 * UNIT);
        // Alice is owed her own 0.5, bob's forfeited 0.5 and bob's 1.0 fee.
        assertEq(helios.getPosition(id, alice).spoils, 2 * UNIT);

        _mature(id);
        assertEq(_withdraw(id, alice), 12 * UNIT);
        assertEq(_bal(address(helios)), 0);
    }

    function test_break_lateJoinerGetsNoEarlierFees() public {
        uint256 id = _raise(alice, 10 * UNIT);
        _join(id, bob, 10 * UNIT);
        _break(id, bob);
        _join(id, carol, 10 * UNIT);

        assertEq(helios.getPosition(id, carol).spoils, 0);
        assertEq(helios.getPosition(id, alice).spoils, UNIT);
    }

    function test_break_lastHolderLeavesWholeAndFree() public {
        uint256 id = _raise(alice, 10 * UNIT);
        _join(id, bob, 10 * UNIT);
        _break(id, bob);

        (uint256 preview, uint256 fee, uint256 lost) = helios.previewBreak(id, alice);
        assertEq(preview, 11 * UNIT);
        assertEq(fee + lost, 0);
        assertEq(_break(id, alice), 11 * UNIT);

        IHeliosWalls.Wall memory w = helios.getWall(id);
        assertEq(w.holdingCount, 0);
        assertEq(w.balance, 0);
        assertEq(w.totalStaked, 0);
    }

    function test_break_emptiedWallCanStillRecruitAndStartsClean() public {
        uint256 id = _raise(alice, 10 * UNIT);
        _break(id, alice);
        _join(id, bob, 4 * UNIT);
        _join(id, carol, 4 * UNIT);
        assertEq(helios.getPosition(id, bob).spoils, 0);
        _mature(id);
        assertEq(_withdraw(id, bob), 4 * UNIT);
        assertEq(_withdraw(id, carol), 4 * UNIT);
    }

    function test_break_allowedWhileSealed() public {
        uint256 id = _raise(alice, 10 * UNIT);
        _join(id, bob, 10 * UNIT);
        vm.warp(helios.getWall(id).endsAt - 1);
        assertEq(_break(id, bob), 9 * UNIT);
    }

    function test_break_closedOnceMatured() public {
        uint256 id = _raise(alice, 10 * UNIT);
        _mature(id);
        vm.expectRevert(IHeliosWalls.WallMatured.selector);
        _break(id, alice);
    }

    function test_break_requiresHolding() public {
        uint256 id = _raise(alice, 10 * UNIT);
        vm.expectRevert(IHeliosWalls.NotHolding.selector);
        _break(id, attacker);

        _break(id, alice);
        vm.expectRevert(IHeliosWalls.NotHolding.selector);
        _break(id, alice);
    }

    function test_break_slippageGuardStopsASurpriseFee() public {
        uint256 id = _raise(alice, 10 * UNIT);
        // Alice signs expecting the free last-holder exit; bob slips in first.
        _join(id, bob, MIN_STAKE);
        vm.expectRevert(abi.encodeWithSelector(IHeliosWalls.PayoutBelowMinimum.selector, 9 * UNIT, 10 * UNIT));
        vm.prank(alice);
        helios.breakRanks(id, 10 * UNIT);
    }

    function test_break_dustStakeStillPaysAFee() public {
        IHeliosWalls.RaiseParams memory p = _params(1);
        p.minStake = 1;
        vm.prank(alice);
        uint256 id = helios.raiseWall(p);
        _join(id, bob, 1);
        assertEq(_break(id, bob), 0);
        assertEq(helios.getPosition(id, alice).spoils, 1);
    }

    function test_break_splittingWalletsDoesNotRecaptureOwnFee() public {
        // One person holding through two wallets, exiting both, loses the same fee as a single wallet.
        uint256 id = _raise(alice, 10 * UNIT);
        _join(id, bob, 5 * UNIT);
        _join(id, carol, 5 * UNIT);
        _break(id, bob);
        _break(id, carol);
        assertEq(1_000 * UNIT - _bal(bob) + (1_000 * UNIT - _bal(carol)), UNIT);
        // The quoted figure rounds down by a wei; the wall itself holds the exact amount for the last holder.
        assertApproxEqAbs(helios.getPosition(id, alice).spoils, UNIT, 1);
        _mature(id);
        assertEq(_withdraw(id, alice), 11 * UNIT);
    }

    function test_previewBreak_zeroWhenNotPossible() public {
        uint256 id = _raise(alice, 10 * UNIT);
        (uint256 a, uint256 b, uint256 c) = helios.previewBreak(id, attacker);
        assertEq(a + b + c, 0);
        _mature(id);
        (a, b, c) = helios.previewBreak(id, alice);
        assertEq(a + b + c, 0);
    }

    // ------------------------------------------------------------------ withdrawing

    function test_withdraw_notBeforeMaturity() public {
        uint256 id = _raise(alice, 10 * UNIT);
        vm.warp(helios.getWall(id).endsAt - 1);
        vm.expectRevert(IHeliosWalls.WallNotMatured.selector);
        _withdraw(id, alice);
    }

    function test_withdraw_paysStakePlusSpoils() public {
        uint256 id = _raise(alice, 30 * UNIT);
        _join(id, bob, 10 * UNIT);
        _join(id, carol, 20 * UNIT);
        _break(id, carol);
        _mature(id);

        vm.expectEmit(address(helios));
        emit IHeliosWalls.Survived(id, alice, 315 * UNIT / 10);
        assertEq(_withdraw(id, alice), 315 * UNIT / 10);
        assertEq(_withdraw(id, bob), 105 * UNIT / 10);

        assertEq(helios.getWall(id).balance, 0);
        assertEq(uint8(helios.getPosition(id, bob).standing), uint8(IHeliosWalls.Standing.Survived));
    }

    function test_withdraw_onlyOnce() public {
        uint256 id = _raise(alice, 10 * UNIT);
        _join(id, bob, 10 * UNIT);
        _mature(id);
        _withdraw(id, alice);
        vm.expectRevert(IHeliosWalls.NotHolding.selector);
        _withdraw(id, alice);
    }

    function test_withdraw_brokenMemberGetsNothingMore() public {
        uint256 id = _raise(alice, 10 * UNIT);
        _join(id, bob, 10 * UNIT);
        _break(id, bob);
        _mature(id);
        vm.expectRevert(IHeliosWalls.NotHolding.selector);
        _withdraw(id, bob);
    }

    function test_withdraw_lastOutSweepsRoundingDust() public {
        uint256 id = _raise(alice, 3 * UNIT);
        _join(id, bob, 3 * UNIT);
        _join(id, carol, 3 * UNIT);
        _join(id, dave, 100_000_001); // fee does not divide evenly
        _break(id, dave);
        _mature(id);
        uint256 total = _withdraw(id, alice) + _withdraw(id, bob) + _withdraw(id, carol);
        assertEq(total, 9 * UNIT + 10_000_001);
        assertEq(_bal(address(helios)), 0);
    }

    function test_withdraw_wallsAreIsolated() public {
        uint256 first = _raise(alice, 10 * UNIT);
        _join(first, bob, 10 * UNIT);
        uint256 second = _raise(carol, 50 * UNIT);
        _break(first, bob);
        assertEq(helios.getPosition(second, carol).spoils, 0);
        _mature(second);
        assertEq(_withdraw(second, carol), 50 * UNIT);
        assertEq(helios.getWall(first).balance, 11 * UNIT);
    }

    // ------------------------------------------------------------------ roster

    function test_roster_pagesInJoinOrder() public {
        uint256 id = _raise(alice, UNIT);
        _join(id, bob, 2 * UNIT);
        _join(id, carol, 3 * UNIT);

        IHeliosWalls.MemberView[] memory page = helios.getRoster(id, 1, 10);
        assertEq(page.length, 2);
        assertEq(page[0].member, bob);
        assertEq(page[1].member, carol);
        assertEq(page[1].stake, 3 * UNIT);
        assertEq(helios.getRoster(id, 0, 1).length, 1);
        assertEq(helios.getRoster(id, 3, 10).length, 0);
        assertEq(helios.getRoster(id, 0, type(uint256).max).length, 3);
    }

    function test_views_revertOnUnknownWall() public {
        vm.expectRevert(abi.encodeWithSelector(IHeliosWalls.UnknownWall.selector, 0));
        helios.getWall(0);
        vm.expectRevert(abi.encodeWithSelector(IHeliosWalls.UnknownWall.selector, 1));
        helios.getRoster(1, 0, 1);
    }

    function test_constructor_setsOwner() public {
        assertEq(new HeliosWalls(carol).owner(), carol);
    }
}
