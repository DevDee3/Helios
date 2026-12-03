// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IB20} from "base-std/interfaces/IB20.sol";
import {B20Constants} from "base-std/lib/B20Constants.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

import {HeliosBase} from "./HeliosBase.t.sol";
import {HeliosFaucet} from "../src/testnet/HeliosFaucet.sol";

contract HeliosFaucetTest is HeliosBase {
    HeliosFaucet private faucet;
    address private claimer = makeAddr("claimer");

    function setUp() public override {
        super.setUp();
        faucet = new HeliosFaucet(admin);
        vm.prank(admin);
        IB20(stock).grantRole(B20Constants.MINT_ROLE, address(faucet));
    }

    function _register() private {
        vm.prank(admin);
        faucet.setDrip(stock, 100 * UNIT);
    }

    function test_faucet_dripsRegisteredStocks() public {
        _register();
        vm.expectEmit(address(faucet));
        emit HeliosFaucet.Claimed(claimer);
        vm.prank(claimer);
        faucet.claim();
        assertEq(_bal(claimer), 100 * UNIT);
    }

    function test_faucet_enforcesCooldown() public {
        _register();
        vm.startPrank(claimer);
        faucet.claim();
        uint256 next = faucet.nextClaimAt(claimer);
        vm.warp(next - 1);
        vm.expectRevert(abi.encodeWithSelector(HeliosFaucet.TooSoon.selector, next));
        faucet.claim();
        vm.warp(next);
        faucet.claim();
        vm.stopPrank();
        assertEq(_bal(claimer), 200 * UNIT);
    }

    function test_faucet_emptyReverts() public {
        vm.expectRevert(HeliosFaucet.NothingToClaim.selector);
        faucet.claim();
    }

    function test_faucet_onlyOwnerRegisters() public {
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, attacker));
        vm.prank(attacker);
        faucet.setDrip(stock, 1);
    }

    function test_faucet_rejectsBadDrips() public {
        vm.startPrank(admin);
        vm.expectRevert(HeliosFaucet.InvalidDrip.selector);
        faucet.setDrip(address(0), 1);
        vm.expectRevert(HeliosFaucet.InvalidDrip.selector);
        faucet.setDrip(stock, 0);
        vm.stopPrank();
    }

    function test_faucet_updatesAmountWithoutDuplicating() public {
        _register();
        vm.prank(admin);
        faucet.setDrip(stock, 7);
        (address[] memory tokens, uint256[] memory amounts) = faucet.drips();
        assertEq(tokens.length, 1);
        assertEq(amounts[0], 7);
    }

    function test_faucet_capsTokenCount() public {
        vm.startPrank(admin);
        for (uint160 i = 1; i <= 10; ++i) {
            faucet.setDrip(address(i), 1);
        }
        vm.expectRevert(HeliosFaucet.InvalidDrip.selector);
        faucet.setDrip(address(11), 1);
        faucet.setDrip(address(10), 2); // existing entries stay editable
        vm.stopPrank();
    }
}
