// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IB20} from "base-std/interfaces/IB20.sol";
import {IB20Asset} from "base-std/interfaces/IB20Asset.sol";
import {IPolicyRegistry} from "base-std/interfaces/IPolicyRegistry.sol";
import {B20Constants} from "base-std/lib/B20Constants.sol";
import {StdPrecompiles} from "base-std/StdPrecompiles.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";

import {HeliosBase} from "./HeliosBase.t.sol";
import {FeeOnTransferToken, ReentrantToken} from "./mocks/HostileTokens.sol";
import {IHeliosWalls} from "../src/interfaces/IHeliosWalls.sol";

/// @notice Token-side behaviour: B20 issuer controls, corporate actions, permit and hostile ERC-20s.
contract HeliosTokensTest is HeliosBase {
    bytes32 private constant PERMIT_TYPEHASH =
        keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)");

    // ------------------------------------------------------------------ corporate actions

    function test_b20_multiplierChangeFollowsTheHolder() public {
        uint256 id = _raise(alice, 10 * UNIT);
        _join(id, bob, 10 * UNIT);
        vm.prank(admin);
        IB20Asset(stock).updateMultiplier(15e17); // 1.5x, e.g. a reinvested dividend

        assertEq(helios.getWall(id).balance, 20 * UNIT, "raw accounting unchanged");
        assertEq(IB20Asset(stock).scaledBalanceOf(address(helios)), 30 * UNIT);

        _mature(id);
        _withdraw(id, alice);
        assertEq(IB20Asset(stock).scaledBalanceOf(alice), 1_500 * UNIT);
    }

    // ------------------------------------------------------------------ issuer controls

    function test_b20_pauseBlocksExitsUntilLifted() public {
        uint256 id = _raise(alice, 10 * UNIT);
        IB20.PausableFeature[] memory features = new IB20.PausableFeature[](1);
        features[0] = IB20.PausableFeature.TRANSFER;
        vm.prank(admin);
        IB20(stock).pause(features);

        _mature(id);
        vm.expectRevert();
        _withdraw(id, alice);
        assertEq(helios.getWall(id).holdingCount, 1, "state rolled back");

        vm.prank(admin);
        IB20(stock).unpause(features);
        assertEq(_withdraw(id, alice), 10 * UNIT);
    }

    function test_b20_blockedMemberCannotHurtOthers() public {
        uint256 id = _raise(alice, 10 * UNIT);
        _join(id, bob, 10 * UNIT);
        _join(id, carol, 10 * UNIT);

        address[] memory blocked = new address[](1);
        blocked[0] = bob;
        vm.startPrank(admin);
        uint64 policy = StdPrecompiles.POLICY_REGISTRY
        .createPolicyWithAccounts(admin, IPolicyRegistry.PolicyType.BLOCKLIST, blocked);
        IB20(stock).updatePolicy(B20Constants.TRANSFER_RECEIVER_POLICY, policy);
        vm.stopPrank();

        vm.expectRevert();
        _break(id, bob);

        _break(id, carol);
        _mature(id);
        vm.expectRevert();
        _withdraw(id, bob);
        assertEq(_withdraw(id, alice), 105 * UNIT / 10);
        assertEq(helios.getWall(id).balance, 105 * UNIT / 10, "bob's claim stays reserved");
    }

    // ------------------------------------------------------------------ permit

    function _sign(uint256 key, address owner, uint256 amount) internal view returns (IHeliosWalls.Permit memory p) {
        p.deadline = block.timestamp + 1 hours;
        bytes32 structHash = keccak256(
            abi.encode(PERMIT_TYPEHASH, owner, address(helios), amount, IB20(stock).nonces(owner), p.deadline)
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", IB20(stock).DOMAIN_SEPARATOR(), structHash));
        (p.v, p.r, p.s) = vm.sign(key, digest);
    }

    function _signer() internal returns (address who, uint256 key) {
        (who, key) = makeAddrAndKey("signer");
        vm.prank(admin);
        IB20(stock).mint(who, 100 * UNIT);
    }

    function test_permit_raiseAndJoinInOneTransaction() public {
        (address who, uint256 key) = _signer();
        IHeliosWalls.Permit memory p = _sign(key, who, 10 * UNIT);
        IHeliosWalls.RaiseParams memory params = _params(10 * UNIT);
        vm.prank(who);
        uint256 id = helios.raiseWallWithPermit(params, p);
        assertEq(helios.getPosition(id, who).stake, 10 * UNIT);

        uint256 other = _raise(alice, UNIT);
        p = _sign(key, who, 5 * UNIT);
        vm.prank(who);
        helios.joinWallWithPermit(other, 5 * UNIT, p);
        assertEq(helios.getPosition(other, who).stake, 5 * UNIT);
    }

    function test_permit_frontRunDoesNotBreakTheJoin() public {
        (address who, uint256 key) = _signer();
        uint256 id = _raise(alice, UNIT);
        IHeliosWalls.Permit memory p = _sign(key, who, 5 * UNIT);

        vm.prank(attacker);
        IB20(stock).permit(who, address(helios), 5 * UNIT, p.deadline, p.v, p.r, p.s);

        vm.prank(who);
        helios.joinWallWithPermit(id, 5 * UNIT, p);
        assertEq(helios.getPosition(id, who).stake, 5 * UNIT);
    }

    function test_permit_badSignatureWithoutAllowanceReverts() public {
        (address who, uint256 key) = _signer();
        uint256 id = _raise(alice, UNIT);
        IHeliosWalls.Permit memory p = _sign(key, who, 4 * UNIT); // signed for less

        vm.expectRevert();
        vm.prank(who);
        helios.joinWallWithPermit(id, 5 * UNIT, p);
    }

    function test_permit_cannotSpendSomeoneElsesSignature() public {
        (address who, uint256 key) = _signer();
        uint256 id = _raise(alice, UNIT);
        IHeliosWalls.Permit memory p = _sign(key, who, 5 * UNIT);

        // The contract always uses msg.sender as the owner, so a stolen signature is useless.
        vm.prank(bob);
        IERC20(stock).approve(address(helios), 0);
        vm.expectRevert();
        vm.prank(bob);
        helios.joinWallWithPermit(id, 5 * UNIT, p);
        assertEq(IERC20(stock).balanceOf(who), 100 * UNIT);
    }

    // ------------------------------------------------------------------ hostile tokens

    function _hostileParams(address token) internal view returns (IHeliosWalls.RaiseParams memory p) {
        p = _params(UNIT);
        p.token = token;
    }

    function test_hostile_feeOnTransferIsRejected() public {
        FeeOnTransferToken token = new FeeOnTransferToken();
        vm.prank(admin);
        helios.setListed(address(token), true);
        token.mint(alice, 10 * UNIT);
        vm.startPrank(alice);
        token.approve(address(helios), type(uint256).max);
        IHeliosWalls.RaiseParams memory p = _hostileParams(address(token));
        vm.expectRevert(IHeliosWalls.UnsupportedToken.selector);
        helios.raiseWall(p);
        vm.stopPrank();
        assertEq(helios.wallCount(), 0);
    }

    function test_hostile_reentrancyIsBlocked() public {
        ReentrantToken token = new ReentrantToken();
        vm.prank(admin);
        helios.setListed(address(token), true);
        token.mint(alice, 10 * UNIT);
        vm.startPrank(alice);
        token.approve(address(helios), type(uint256).max);
        uint256 id = helios.raiseWall(_hostileParams(address(token)));

        bytes[3] memory attacks = [
            abi.encodeCall(helios.breakRanks, (id, 0)),
            abi.encodeCall(helios.withdraw, (id)),
            abi.encodeCall(helios.joinWall, (id, UNIT))
        ];
        for (uint256 i = 0; i < attacks.length; ++i) {
            token.arm(address(helios), attacks[i]);
            vm.expectRevert(ReentrancyGuardTransient.ReentrancyGuardReentrantCall.selector);
            helios.breakRanks(id, 0);
        }
        vm.stopPrank();
        assertEq(helios.getWall(id).balance, UNIT);
    }
}
