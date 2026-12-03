// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";
import {EnumerableSet} from "@openzeppelin/contracts/utils/structs/EnumerableSet.sol";

import {IHeliosWalls} from "./interfaces/IHeliosWalls.sol";

// Timestamps only gate day- and minute-scale phases. The permit paths call the token before writing state,
// but every state-changing entry point is `nonReentrant`.
// slither-disable-start timestamp,reentrancy-no-eth,reentrancy-benign
/// @title HeliosWalls
/// @author Dev Dee
/// @notice Holders of a tokenized stock lock it together in a "wall". Anyone who breaks ranks before the
///         wall's term ends pays a break fee, shared pro rata by those still holding.
///
/// Lifecycle of a wall:
///   1. Recruiting  (now < sealsAt)            anyone may join once.
///   2. Sealed      (sealsAt <= now < endsAt)  nobody new may join.
///   3. Matured     (now >= endsAt)            holders withdraw stake plus spoils, no fee.
/// A holder may break ranks at any time before `endsAt`, in either of the first two phases.
///
/// Rules that follow from the accounting:
///   - A breaker loses the break fee AND any spoils accrued so far. Spoils belong to those who stay.
///     This also means splitting a stake across wallets cannot be used to recapture one's own fee on exit.
///   - The last holder standing has nobody to pay, so leaves with the wall's whole balance and no fee.
///   - A member who broke ranks cannot rejoin the same wall.
///
/// Trust model:
///   - The owner can only choose which tokens NEW walls may use. It cannot move funds, change a wall's
///     terms, pause, or block withdrawals. There is no upgrade path.
///   - No price oracle is read. All accounting is in raw token units, so corporate-action multiplier
///     changes (ERC-8056 style) stay with whoever holds the token.
///   - Token issuers keep their own powers (transfer policies, pause, seizure). If an issuer pauses a
///     token or blocks an account, the affected transfers revert here too.
contract HeliosWalls is IHeliosWalls, Ownable2Step, ReentrancyGuardTransient {
    using SafeERC20 for IERC20;
    using SafeCast for uint256;
    using EnumerableSet for EnumerableSet.AddressSet;

    // ------------------------------------------------------------------ constants

    /// @notice Shortest recruiting window.
    uint40 public constant MIN_RECRUIT = 5 minutes;
    /// @notice Longest recruiting window.
    uint40 public constant MAX_RECRUIT = 3 days;
    /// @notice Shortest holding term after sealing.
    uint40 public constant MIN_HOLD = 10 minutes;
    /// @notice Longest holding term after sealing.
    uint40 public constant MAX_HOLD = 90 days;
    /// @notice Smallest break fee, in basis points.
    uint16 public constant MIN_BREAK_FEE_BPS = 100;
    /// @notice Largest break fee, in basis points.
    uint16 public constant MAX_BREAK_FEE_BPS = 5000;
    /// @notice Longest wall name, in bytes.
    uint256 public constant MAX_NAME_BYTES = 32;

    uint256 private constant BPS = 10_000;
    uint256 private constant PRECISION = 1e27;

    // ------------------------------------------------------------------ storage

    /// @notice Number of walls ever raised. Wall ids run from 1 to `wallCount`.
    uint256 public wallCount;

    EnumerableSet.AddressSet private _listed;
    mapping(uint256 wallId => Wall) private _walls;
    mapping(uint256 wallId => mapping(address member => Position)) private _positions;
    mapping(uint256 wallId => address[]) private _roster;

    // ------------------------------------------------------------------ constructor

    /// @notice Deploy with the account that will curate listed tokens.
    /// @param owner_ Account that curates which tokens new walls may use.
    constructor(address owner_) Ownable(owner_) {}

    // ------------------------------------------------------------------ curation

    /// @notice Allow or disallow a token for new walls. Existing walls are never affected.
    /// @param token The token.
    /// @param listed Whether new walls may use it.
    function setListed(address token, bool listed) external onlyOwner {
        if (token == address(0)) revert ZeroAddress();
        bool changed = listed ? _listed.add(token) : _listed.remove(token);
        if (changed) emit TokenListed(token, listed);
    }

    // ------------------------------------------------------------------ raise & join

    /// @inheritdoc IHeliosWalls
    function raiseWall(RaiseParams calldata params) external nonReentrant returns (uint256 wallId) {
        wallId = _raise(params);
    }

    /// @inheritdoc IHeliosWalls
    function raiseWallWithPermit(RaiseParams calldata params, Permit calldata permit)
        external
        nonReentrant
        returns (uint256 wallId)
    {
        _tryPermit(params.token, params.stake, permit);
        wallId = _raise(params);
    }

    /// @inheritdoc IHeliosWalls
    function joinWall(uint256 wallId, uint128 amount) external nonReentrant {
        _join(wallId, amount);
    }

    /// @inheritdoc IHeliosWalls
    function joinWallWithPermit(uint256 wallId, uint128 amount, Permit calldata permit) external nonReentrant {
        _tryPermit(_existing(wallId).token, amount, permit);
        _join(wallId, amount);
    }

    // ------------------------------------------------------------------ leave

    /// @inheritdoc IHeliosWalls
    function breakRanks(uint256 wallId, uint256 minPayout) external nonReentrant returns (uint256 payout) {
        Wall storage wall = _existing(wallId);
        Position storage position = _holding(wallId, msg.sender);
        if (block.timestamp >= wall.endsAt) revert WallMatured();

        uint256 stake = position.stake;
        uint256 fee = 0;
        uint256 forfeited = 0;
        if (wall.holdingCount == 1) {
            payout = wall.balance;
        } else {
            fee = _breakFee(stake, wall.breakFeeBps);
            payout = stake - fee;
            forfeited = fee + _pending(wall, position);
        }
        if (payout < minPayout) revert PayoutBelowMinimum(payout, minPayout);

        position.standing = Standing.Broke;
        position.payout = payout;
        wall.totalStaked -= position.stake;
        --wall.holdingCount;
        wall.balance -= payout;
        // `forfeited` is non-zero only when someone else is still holding, so `totalStaked` is non-zero.
        if (forfeited != 0) wall.accSpoilsPerShare += Math.mulDiv(forfeited, PRECISION, wall.totalStaked);

        emit RanksBroken(wallId, msg.sender, payout, fee, forfeited);
        IERC20(wall.token).safeTransfer(msg.sender, payout);
    }

    /// @inheritdoc IHeliosWalls
    function withdraw(uint256 wallId) external nonReentrant returns (uint256 payout) {
        Wall storage wall = _existing(wallId);
        Position storage position = _holding(wallId, msg.sender);
        if (block.timestamp < wall.endsAt) revert WallNotMatured();

        // The final withdrawal also sweeps rounding dust, leaving the wall exactly empty.
        payout = wall.holdingCount == 1 ? wall.balance : position.stake + _pending(wall, position);

        position.standing = Standing.Survived;
        position.payout = payout;
        wall.totalStaked -= position.stake;
        --wall.holdingCount;
        wall.balance -= payout;

        emit Survived(wallId, msg.sender, payout);
        IERC20(wall.token).safeTransfer(msg.sender, payout);
    }

    // ------------------------------------------------------------------ views

    /// @notice Terms and live totals of a wall.
    /// @param wallId Wall id.
    /// @return The wall.
    function getWall(uint256 wallId) external view returns (Wall memory) {
        return _existing(wallId);
    }

    /// @notice One member of a wall.
    /// @param wallId Wall id.
    /// @param member Address to look up.
    /// @return The member view; `standing` is `None` for strangers.
    function getPosition(uint256 wallId, address member) public view returns (MemberView memory) {
        Wall storage wall = _existing(wallId);
        Position storage position = _positions[wallId][member];
        return MemberView({
            member: member,
            standing: position.standing,
            stake: position.stake,
            spoils: position.standing == Standing.Holding ? _pending(wall, position) : 0,
            payout: position.payout
        });
    }

    /// @notice Page through everyone who ever joined a wall, in join order.
    /// @param wallId Wall id.
    /// @param offset Index to start from.
    /// @param limit Largest page size.
    /// @return page Members in join order.
    function getRoster(uint256 wallId, uint256 offset, uint256 limit) external view returns (MemberView[] memory page) {
        _existing(wallId);
        address[] storage roster = _roster[wallId];
        uint256 length = roster.length;
        if (offset >= length) return new MemberView[](0);
        uint256 size = Math.min(limit, length - offset);
        page = new MemberView[](size);
        for (uint256 i = 0; i < size; ++i) {
            page[i] = getPosition(wallId, roster[offset + i]);
        }
    }

    /// @notice What `breakRanks` would do right now. Returns zeros if the member cannot break ranks.
    /// @param wallId Wall id.
    /// @param member Address to quote.
    /// @return payout Amount that would be returned.
    /// @return fee Break fee that would be charged.
    /// @return spoilsLost Accrued spoils that would be forfeited.
    function previewBreak(uint256 wallId, address member)
        external
        view
        returns (uint256 payout, uint256 fee, uint256 spoilsLost)
    {
        Wall storage wall = _existing(wallId);
        Position storage position = _positions[wallId][member];
        if (position.standing != Standing.Holding || block.timestamp >= wall.endsAt) return (0, 0, 0);
        if (wall.holdingCount == 1) return (wall.balance, 0, 0);
        fee = _breakFee(position.stake, wall.breakFeeBps);
        payout = position.stake - fee;
        spoilsLost = _pending(wall, position);
    }

    /// @notice Every token new walls may use.
    /// @return The token addresses.
    function listedTokens() external view returns (address[] memory) {
        return _listed.values();
    }

    /// @notice Whether new walls may use a token.
    /// @param token The token.
    /// @return True if listed.
    function isListed(address token) public view returns (bool) {
        return _listed.contains(token);
    }

    // ------------------------------------------------------------------ internals

    function _raise(RaiseParams calldata params) private returns (uint256 wallId) {
        if (!isListed(params.token)) revert TokenNotListed(params.token);
        uint256 nameLength = bytes(params.name).length;
        if (nameLength == 0 || nameLength > MAX_NAME_BYTES) revert InvalidName();
        if (params.recruitDuration < MIN_RECRUIT || params.recruitDuration > MAX_RECRUIT) revert InvalidDuration();
        if (params.holdDuration < MIN_HOLD || params.holdDuration > MAX_HOLD) revert InvalidDuration();
        if (params.breakFeeBps < MIN_BREAK_FEE_BPS || params.breakFeeBps > MAX_BREAK_FEE_BPS) {
            revert InvalidBreakFee();
        }
        if (params.minStake == 0) revert InvalidStake();

        wallId = ++wallCount;
        uint40 sealsAt = block.timestamp.toUint40() + params.recruitDuration;
        uint40 endsAt = sealsAt + params.holdDuration;

        Wall storage wall = _walls[wallId];
        wall.token = params.token;
        wall.sealsAt = sealsAt;
        wall.endsAt = endsAt;
        wall.breakFeeBps = params.breakFeeBps;
        wall.captain = msg.sender;
        wall.emblem = params.emblem;
        wall.minStake = params.minStake;
        wall.name = params.name;

        emit WallRaised(
            wallId,
            msg.sender,
            params.token,
            sealsAt,
            endsAt,
            params.breakFeeBps,
            params.minStake,
            params.emblem,
            params.name
        );
        _join(wallId, params.stake);
    }

    function _join(uint256 wallId, uint128 amount) private {
        Wall storage wall = _existing(wallId);
        if (block.timestamp >= wall.sealsAt) revert WallSealed();
        if (amount < wall.minStake) revert InvalidStake();
        Position storage position = _positions[wallId][msg.sender];
        if (position.standing != Standing.None) revert AlreadyJoined();

        position.stake = amount;
        position.standing = Standing.Holding;
        // Rounded up so a member's spoils can never include a wei distributed before they joined.
        position.spoilsDebt = Math.mulDiv(amount, wall.accSpoilsPerShare, PRECISION, Math.Rounding.Ceil);
        wall.totalStaked += amount;
        ++wall.holdingCount;
        ++wall.memberCount;
        wall.balance += amount;
        _roster[wallId].push(msg.sender);

        emit Joined(wallId, msg.sender, amount);

        IERC20 token = IERC20(wall.token);
        uint256 balanceBefore = token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender, address(this), amount);
        if (token.balanceOf(address(this)) - balanceBefore != amount) revert UnsupportedToken();
    }

    /// @dev A permit can be submitted by anyone who sees it, which would make a second submission revert.
    ///      Ignoring that failure keeps the join working; `safeTransferFrom` still enforces the allowance.
    // solhint-disable no-empty-blocks
    function _tryPermit(address token, uint256 amount, Permit calldata permit) private {
        try IERC20Permit(token)
            .permit(msg.sender, address(this), amount, permit.deadline, permit.v, permit.r, permit.s) {}
            catch {}
    }
    // solhint-enable no-empty-blocks

    function _existing(uint256 wallId) private view returns (Wall storage wall) {
        wall = _walls[wallId];
        if (wall.captain == address(0)) revert UnknownWall(wallId);
    }

    function _holding(uint256 wallId, address member) private view returns (Position storage position) {
        position = _positions[wallId][member];
        if (position.standing != Standing.Holding) revert NotHolding();
    }

    /// @dev Rounded down, and `spoilsDebt` is rounded up, so the sum over holders never exceeds what the
    ///      wall actually holds.
    function _pending(Wall storage wall, Position storage position) private view returns (uint256) {
        uint256 accrued = Math.mulDiv(position.stake, wall.accSpoilsPerShare, PRECISION);
        return Math.saturatingSub(accrued, position.spoilsDebt);
    }

    /// @dev Rounded up so that dust-sized stakes cannot leave for free.
    function _breakFee(uint256 stake, uint256 feeBps) private pure returns (uint256) {
        return Math.mulDiv(stake, feeBps, BPS, Math.Rounding.Ceil);
    }
}
// slither-disable-end timestamp,reentrancy-no-eth,reentrancy-benign
