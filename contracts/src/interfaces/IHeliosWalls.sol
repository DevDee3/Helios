// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// @title IHeliosWalls
/// @author Dev Dee
/// @notice Types, events and errors of the Helios walls contract.
interface IHeliosWalls {
    /// @notice Where an address stands in a wall.
    enum Standing {
        None,
        Holding,
        Broke,
        Survived
    }

    /// @notice A wall's terms and live totals.
    struct Wall {
        address token;
        uint40 sealsAt;
        uint40 endsAt;
        uint16 breakFeeBps;
        address captain;
        uint32 memberCount; // everyone who ever joined
        uint32 holdingCount; // members still holding
        uint8 emblem; // cosmetic, interpreted by front-ends
        uint128 minStake;
        uint128 totalStaked; // principal of current holders
        uint256 balance; // tokens held for this wall: principal plus undistributed spoils
        uint256 accSpoilsPerShare;
        string name;
    }

    /// @notice Stored per member per wall.
    struct Position {
        uint128 stake;
        Standing standing;
        uint256 spoilsDebt;
        uint256 payout; // amount received on exit
    }

    /// @notice A member as reported to front-ends.
    struct MemberView {
        address member;
        Standing standing;
        uint256 stake;
        uint256 spoils; // spoils currently accrued, only while holding
        uint256 payout;
    }

    /// @notice Terms chosen by a captain.
    struct RaiseParams {
        address token;
        string name;
        uint8 emblem;
        uint40 recruitDuration;
        uint40 holdDuration;
        uint16 breakFeeBps;
        uint128 minStake;
        uint128 stake; // the captain's own stake
    }

    /// @notice An ERC-2612 signature. The signed value is the stake being deposited.
    struct Permit {
        uint256 deadline;
        uint8 v;
        bytes32 r;
        bytes32 s;
    }

    /// @notice A token was allowed or disallowed for new walls.
    /// @param token The token.
    /// @param listed Whether new walls may use it.
    event TokenListed(address indexed token, bool listed);

    /// @notice A new wall was raised.
    /// @param wallId Wall id.
    /// @param captain Who raised it.
    /// @param token Token locked in it.
    /// @param sealsAt When recruiting closes.
    /// @param endsAt When the term ends.
    /// @param breakFeeBps Break fee in basis points.
    /// @param minStake Smallest stake accepted.
    /// @param emblem Cosmetic emblem index.
    /// @param name Display name.
    event WallRaised(
        uint256 indexed wallId,
        address indexed captain,
        address indexed token,
        uint40 sealsAt,
        uint40 endsAt,
        uint16 breakFeeBps,
        uint128 minStake,
        uint8 emblem,
        string name
    );

    /// @notice A member joined a wall.
    /// @param wallId Wall id.
    /// @param member New member.
    /// @param stake Amount locked.
    event Joined(uint256 indexed wallId, address indexed member, uint256 stake);

    /// @notice A member left before the term ended.
    /// @param wallId Wall id.
    /// @param member Who left.
    /// @param payout Amount returned to them.
    /// @param fee Break fee charged.
    /// @param forfeited Fee plus lost spoils, shared by those still holding.
    event RanksBroken(uint256 indexed wallId, address indexed member, uint256 payout, uint256 fee, uint256 forfeited);

    /// @notice A member held to the end and withdrew.
    /// @param wallId Wall id.
    /// @param member Survivor.
    /// @param payout Stake plus spoils.
    event Survived(uint256 indexed wallId, address indexed member, uint256 payout);

    /// @notice A required address was zero.
    error ZeroAddress();

    /// @notice The token is not allowed for new walls.
    /// @param token The token.
    error TokenNotListed(address token);

    /// @notice The name is empty or too long.
    error InvalidName();

    /// @notice A duration is outside its bounds.
    error InvalidDuration();

    /// @notice The break fee is outside its bounds.
    error InvalidBreakFee();

    /// @notice The stake or minimum stake is too small.
    error InvalidStake();

    /// @notice No wall has this id.
    /// @param wallId Requested id.
    error UnknownWall(uint256 wallId);

    /// @notice Recruiting has closed.
    error WallSealed();

    /// @notice The term has ended; use withdraw.
    error WallMatured();

    /// @notice The term has not ended yet.
    error WallNotMatured();

    /// @notice This address already joined the wall.
    error AlreadyJoined();

    /// @notice This address is not currently holding in the wall.
    error NotHolding();

    /// @notice The exit would pay less than the caller required.
    /// @param payout What would be paid.
    /// @param minPayout What was required.
    error PayoutBelowMinimum(uint256 payout, uint256 minPayout);

    /// @notice The token delivered a different amount from the one requested.
    error UnsupportedToken();

    /// @notice Raise a wall and join it as captain. Requires prior approval of `params.stake`.
    /// @param params Wall terms and the captain stake.
    /// @return wallId Id of the new wall.
    function raiseWall(RaiseParams calldata params) external returns (uint256 wallId);

    /// @notice `raiseWall` with an ERC-2612 signature in place of a separate approval.
    /// @param params Wall terms and the captain stake.
    /// @param permit Signature over `params.stake`.
    /// @return wallId Id of the new wall.
    function raiseWallWithPermit(RaiseParams calldata params, Permit calldata permit) external returns (uint256 wallId);

    /// @notice Join a wall that is still recruiting. Requires prior approval of `amount`.
    /// @param wallId Wall to join.
    /// @param amount Tokens to lock.
    function joinWall(uint256 wallId, uint128 amount) external;

    /// @notice `joinWall` with an ERC-2612 signature in place of a separate approval.
    /// @param wallId Wall to join.
    /// @param amount Tokens to lock.
    /// @param permit Signature over `amount`.
    function joinWallWithPermit(uint256 wallId, uint128 amount, Permit calldata permit) external;

    /// @notice Leave before the term ends, paying the break fee and giving up accrued spoils.
    /// @param wallId The wall to leave.
    /// @param minPayout Revert if you would receive less than this. Protects against the wall changing between
    ///     signing and execution.
    /// @return payout Amount returned.
    function breakRanks(uint256 wallId, uint256 minPayout) external returns (uint256 payout);

    /// @notice After the term ends, take back your stake plus your share of the spoils.
    /// @param wallId The wall to leave.
    /// @return payout Amount returned.
    function withdraw(uint256 wallId) external returns (uint256 payout);
}
