// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title Goalpost
 * @notice Goals with HYPE on the line.
 *
 *         You lock HYPE on a goal with a deadline, and name a referee (a friend's wallet) and a forfeit wallet (a
 *         friend, a cause). If the referee confirms you did it, by the deadline or within `GRACE` after it, your HYPE
 *         comes back. If nobody confirms by then, anyone can send it to the forfeit wallet. You can't cancel; you can
 *         only add more. The referee can only confirm: they can never take the HYPE. The goal's owner can't be its
 *         referee or its forfeit wallet, and the referee can't be the forfeit wallet.
 *
 *         Anyone else can back a goal with HYPE too. On success each backer gets theirs back; on failure it goes to the
 *         forfeit wallet with the owner's.
 *
 *         The fee (`feeBps` when the goal was made, 1% at launch, at most 3%) is taken from every payout, the same
 *         whether the goal succeeds or fails, and goes to the fee vault. The contract owner can change only the fee
 *         for goals made afterwards.
 */
contract Goalpost is Ownable2Step, ReentrancyGuard {
    uint16 public constant BPS = 10_000;
    uint16 public constant MAX_FEE_BPS = 300;
    uint256 public constant MIN_DURATION = 1 days;
    uint256 public constant MAX_DURATION = 365 days;
    /// @notice How long after the deadline the referee can still confirm (for goals done right at the deadline).
    uint256 public constant GRACE = 3 days;
    uint256 public constant MAX_TEXT = 140;
    uint256 public constant MAX_LINK = 200;
    uint256 public constant MAX_BACKERS = 50;

    enum Status {
        Open,
        Done,
        Failed
    }

    struct Goal {
        address owner;
        address referee;
        address forfeitTo;
        uint40 createdAt;
        uint40 deadline;
        uint40 settledAt;
        Status status;
        uint16 feeBps; // fixed when the goal is made
        uint128 stake; // the owner's HYPE
        uint128 backed; // everyone else's
        string text; // what the goal is
        string proof; // a link the owner posts for the referee
    }

    /// @notice A goal with its backers and who has been paid.
    struct GoalView {
        uint256 id;
        Goal goal;
        address[] backers;
        uint256[] amounts;
        bool[] backerPaid;
        bool ownerPaid;
        bool forfeitPaid;
        bool canConfirm; // the referee can still confirm
        bool canForfeit; // the grace period is over and nobody confirmed
    }

    address payable public immutable feeVault;
    uint16 public feeBps;

    Goal[] private _goals;
    mapping(uint256 id => address[]) private _backers;
    mapping(uint256 id => mapping(address backer => uint256)) public backing;
    mapping(uint256 id => mapping(address wallet => bool)) public paid;
    mapping(address owner => uint256[]) private _ownerGoals;
    mapping(address referee => uint256[]) private _refereeGoals;
    mapping(address forfeitTo => uint256[]) private _forfeitGoals;
    mapping(address backer => uint256[]) private _backerGoals;

    /// @notice Goals each wallet has made that were confirmed / forfeited.
    mapping(address owner => uint256) public doneCount;
    mapping(address owner => uint256) public failedCount;

    event GoalCreated(
        uint256 indexed id,
        address indexed owner,
        address indexed referee,
        address forfeitTo,
        uint40 deadline,
        uint256 stake,
        uint16 feeBps,
        string text
    );
    event Staked(uint256 indexed id, address indexed from, uint256 amount, bool byOwner);
    event ProofSet(uint256 indexed id, string proof);
    event Confirmed(uint256 indexed id, address indexed referee);
    event Forfeited(uint256 indexed id, address indexed forfeitTo, address by);
    event Paid(uint256 indexed id, address indexed to, uint256 amount, uint256 fee);
    event FeeSet(uint16 feeBps);

    error InvalidConfig();
    error BadGoal();
    error BadWallet();
    error BadDeadline();
    error BadText();
    error BadAmount();
    error NotOwner();
    error NotReferee();
    error NotOpen();
    error TooLate();
    error TooEarly();
    error TooManyBackers();
    error NothingDue();
    error TransferFailed();

    constructor(address owner_, address payable feeVault_, uint16 feeBps_) Ownable(owner_) {
        if (feeVault_ == address(0)) revert InvalidConfig();
        feeVault = feeVault_;
        _setFee(feeBps_);
    }

    // ------------------------------------------------------------------- owners

    /// @notice Makes a goal with the HYPE sent as the stake.
    function create(address referee, address forfeitTo, uint40 deadline, string calldata text)
        external
        payable
        returns (uint256 id)
    {
        if (msg.value == 0 || msg.value > type(uint128).max) revert BadAmount();
        if (referee == address(0) || forfeitTo == address(0)) revert BadWallet();
        if (referee == msg.sender || forfeitTo == msg.sender || referee == forfeitTo) revert BadWallet();
        if (deadline < block.timestamp + MIN_DURATION || deadline > block.timestamp + MAX_DURATION) {
            revert BadDeadline();
        }
        uint256 n = bytes(text).length;
        if (n == 0 || n > MAX_TEXT) revert BadText();
        id = _goals.length;
        Goal storage g = _goals.push();
        g.owner = msg.sender;
        g.referee = referee;
        g.forfeitTo = forfeitTo;
        g.createdAt = uint40(block.timestamp);
        g.deadline = deadline;
        g.feeBps = feeBps;
        g.stake = uint128(msg.value);
        g.text = text;
        _ownerGoals[msg.sender].push(id);
        _refereeGoals[referee].push(id);
        _forfeitGoals[forfeitTo].push(id);
        emit GoalCreated(id, msg.sender, referee, forfeitTo, deadline, msg.value, feeBps, text);
    }

    /// @notice Adds to your own stake, before the deadline.
    function addStake(uint256 id) external payable {
        Goal storage g = _running(id);
        if (msg.sender != g.owner) revert NotOwner();
        if (msg.value == 0) revert BadAmount();
        g.stake += uint128(msg.value);
        emit Staked(id, msg.sender, msg.value, true);
    }

    /// @notice Posts a link for the referee: a photo, a post, a commit, anything that shows the goal is done.
    function setProof(uint256 id, string calldata proof) external {
        Goal storage g = _goal(id);
        if (msg.sender != g.owner) revert NotOwner();
        if (g.status != Status.Open) revert NotOpen();
        if (bytes(proof).length > MAX_LINK) revert BadText();
        g.proof = proof;
        emit ProofSet(id, proof);
    }

    // ------------------------------------------------------------------ backers

    /// @notice Backs someone else's goal with HYPE, before its deadline. Back to you if they make it; to the forfeit
    ///         wallet if they don't.
    function back(uint256 id) external payable {
        Goal storage g = _running(id);
        if (msg.sender == g.owner) revert BadWallet();
        if (msg.value == 0) revert BadAmount();
        if (backing[id][msg.sender] == 0) {
            if (_backers[id].length >= MAX_BACKERS) revert TooManyBackers();
            _backers[id].push(msg.sender);
            _backerGoals[msg.sender].push(id);
        }
        backing[id][msg.sender] += msg.value;
        g.backed += uint128(msg.value);
        emit Staked(id, msg.sender, msg.value, false);
    }

    // ------------------------------------------------------------------ referee

    /// @notice The referee confirms the goal is done (any time until `GRACE` after the deadline). The owner's stake is
    ///         sent back at once; backers' come back with `payout`.
    function confirm(uint256 id) external nonReentrant {
        Goal storage g = _goal(id);
        if (msg.sender != g.referee) revert NotReferee();
        if (g.status != Status.Open) revert NotOpen();
        if (block.timestamp > uint256(g.deadline) + GRACE) revert TooLate();
        g.status = Status.Done;
        g.settledAt = uint40(block.timestamp);
        doneCount[g.owner]++;
        emit Confirmed(id, msg.sender);
        _pay(id, g.owner, false);
    }

    // ------------------------------------------------------------------- anyone

    /// @notice Once the grace period is over with no confirmation, sends the whole pot to the forfeit wallet.
    function forfeit(uint256 id) external nonReentrant {
        Goal storage g = _goal(id);
        if (g.status != Status.Open) revert NotOpen();
        if (block.timestamp <= uint256(g.deadline) + GRACE) revert TooEarly();
        g.status = Status.Failed;
        g.settledAt = uint40(block.timestamp);
        failedCount[g.owner]++;
        emit Forfeited(id, g.forfeitTo, msg.sender);
        _pay(id, g.forfeitTo, false);
    }

    /// @notice Pays `wallet` what a settled goal owes it, less the fee (a backer's share, or a payment that didn't go
    ///         through earlier). Anyone can call it. Returns what was sent.
    function payout(uint256 id, address wallet) external nonReentrant returns (uint256) {
        return _pay(id, wallet, true);
    }

    // -------------------------------------------------------------------- reads

    function goalCount() external view returns (uint256) {
        return _goals.length;
    }

    function getGoal(uint256 id) public view returns (GoalView memory v) {
        Goal storage g = _goal(id);
        v.id = id;
        v.goal = g;
        address[] storage bs = _backers[id];
        v.backers = bs;
        v.amounts = new uint256[](bs.length);
        v.backerPaid = new bool[](bs.length);
        for (uint256 i; i < bs.length; ++i) {
            v.amounts[i] = backing[id][bs[i]];
            v.backerPaid[i] = paid[id][bs[i]];
        }
        v.ownerPaid = paid[id][g.owner];
        v.forfeitPaid = paid[id][g.forfeitTo];
        bool open = g.status == Status.Open;
        v.canConfirm = open && block.timestamp <= uint256(g.deadline) + GRACE;
        v.canForfeit = open && !v.canConfirm;
    }

    function getGoals(uint256[] calldata ids) external view returns (GoalView[] memory out) {
        out = new GoalView[](ids.length);
        for (uint256 i; i < ids.length; ++i) {
            out[i] = getGoal(ids[i]);
        }
    }

    /// @notice What a settled goal still owes `wallet` (before the fee). Zero while it's open.
    function due(uint256 id, address wallet) public view returns (uint256) {
        Goal storage g = _goal(id);
        if (paid[id][wallet]) return 0;
        if (g.status == Status.Failed) return wallet == g.forfeitTo ? uint256(g.stake) + g.backed : 0;
        if (g.status == Status.Done) return wallet == g.owner ? g.stake : backing[id][wallet];
        return 0;
    }

    function goalsOf(address owner_) external view returns (uint256[] memory) {
        return _ownerGoals[owner_];
    }

    function refereeing(address referee) external view returns (uint256[] memory) {
        return _refereeGoals[referee];
    }

    function forfeitsTo(address wallet) external view returns (uint256[] memory) {
        return _forfeitGoals[wallet];
    }

    function backedBy(address backer) external view returns (uint256[] memory) {
        return _backerGoals[backer];
    }

    // -------------------------------------------------------------------- owner

    /// @notice Changes the fee for goals made from now on. Goals already made keep theirs.
    function setFee(uint16 feeBps_) external onlyOwner {
        _setFee(feeBps_);
    }

    // ----------------------------------------------------------------- internal

    /// @dev Pays `wallet` its due, less the fee. With `strict` false a wallet that rejects HYPE is left unpaid (to
    ///      retry with `payout`) instead of blocking the settlement.
    function _pay(uint256 id, address wallet, bool strict) private returns (uint256 sent) {
        uint256 amount = due(id, wallet);
        if (amount == 0) {
            if (strict) revert NothingDue();
            return 0;
        }
        paid[id][wallet] = true;
        uint256 fee = (amount * _goals[id].feeBps) / BPS;
        (bool ok,) = wallet.call{value: amount - fee}("");
        if (!ok) {
            if (strict) revert TransferFailed();
            paid[id][wallet] = false;
            return 0;
        }
        if (fee != 0) {
            (bool okFee,) = feeVault.call{value: fee}("");
            if (!okFee) revert TransferFailed();
        }
        sent = amount - fee;
        emit Paid(id, wallet, sent, fee);
    }

    function _goal(uint256 id) private view returns (Goal storage) {
        if (id >= _goals.length) revert BadGoal();
        return _goals[id];
    }

    function _running(uint256 id) private view returns (Goal storage g) {
        g = _goal(id);
        if (g.status != Status.Open) revert NotOpen();
        if (block.timestamp >= g.deadline) revert TooLate();
    }

    function _setFee(uint16 feeBps_) private {
        if (feeBps_ > MAX_FEE_BPS) revert InvalidConfig();
        feeBps = feeBps_;
        emit FeeSet(feeBps_);
    }
}
