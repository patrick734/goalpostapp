// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {GoalpostFeeVault} from "../src/GoalpostFeeVault.sol";
import {Goalpost} from "../src/Goalpost.sol";

contract Rejects {
    receive() external payable {
        revert("no");
    }
}

contract GoalpostTest is Test {
    GoalpostFeeVault vault;
    Goalpost gp;
    address me = makeAddr("me");
    address ref = makeAddr("referee");
    address cause = makeAddr("cause");
    address bob = makeAddr("bob");
    address carol = makeAddr("carol");
    uint40 deadline;

    function setUp() public {
        vault = new GoalpostFeeVault(address(this), makeAddr("treasury"));
        gp = new Goalpost(address(this), payable(address(vault)), 100);
        vm.deal(me, 1000 ether);
        vm.deal(bob, 1000 ether);
        vm.deal(carol, 1000 ether);
        deadline = uint40(block.timestamp + 30 days);
    }

    function _goal(uint256 stake) internal returns (uint256 id) {
        vm.prank(me);
        id = gp.create{value: stake}(ref, cause, deadline, "Run 100 km this month");
    }

    function test_doneFlow() public {
        uint256 id = _goal(10 ether);
        vm.prank(bob);
        gp.back{value: 2 ether}(id);
        vm.prank(carol);
        gp.back{value: 1 ether}(id);
        vm.prank(bob);
        gp.back{value: 1 ether}(id); // backs again: still one backer entry
        vm.prank(me);
        gp.setProof(id, "https://strava.com/example");

        Goalpost.GoalView memory v = gp.getGoal(id);
        assertEq(v.backers.length, 2);
        assertEq(v.amounts[0], 3 ether);
        assertEq(v.goal.backed, 4 ether);
        assertEq(v.goal.proof, "https://strava.com/example");
        assertTrue(v.canConfirm);
        assertFalse(v.canForfeit);

        uint256 before = me.balance;
        vm.warp(deadline - 1 days);
        vm.prank(ref);
        gp.confirm(id);
        assertEq(me.balance - before, 9.9 ether); // the stake back, less 1%, at once
        assertEq(gp.doneCount(me), 1);
        assertEq(gp.due(id, cause), 0);
        assertEq(gp.due(id, bob), 3 ether);

        uint256 b0 = bob.balance;
        gp.payout(id, bob); // anyone can trigger it
        assertEq(bob.balance - b0, 2.97 ether);
        vm.prank(carol);
        assertEq(gp.payout(id, carol), 0.99 ether);
        vm.expectRevert(Goalpost.NothingDue.selector);
        gp.payout(id, carol);
        vm.expectRevert(Goalpost.NothingDue.selector);
        gp.payout(id, cause);

        assertEq(address(vault).balance, 0.14 ether);
        assertEq(address(gp).balance, 0);
        v = gp.getGoal(id);
        assertTrue(v.ownerPaid && v.backerPaid[0] && v.backerPaid[1]);
        assertFalse(v.canConfirm || v.canForfeit);
    }

    function test_failFlow() public {
        uint256 id = _goal(10 ether);
        vm.prank(bob);
        gp.back{value: 3 ether}(id);

        // The referee can still confirm during the grace period, so it can't be forfeited yet.
        vm.warp(uint256(deadline) + gp.GRACE());
        vm.expectRevert(Goalpost.TooEarly.selector);
        gp.forfeit(id);
        assertTrue(gp.getGoal(id).canConfirm);

        vm.warp(uint256(deadline) + gp.GRACE() + 1);
        assertTrue(gp.getGoal(id).canForfeit);
        vm.prank(ref);
        vm.expectRevert(Goalpost.TooLate.selector);
        gp.confirm(id);

        gp.forfeit(id); // anyone
        assertEq(cause.balance, 12.87 ether);
        assertEq(address(vault).balance, 0.13 ether);
        assertEq(address(gp).balance, 0);
        assertEq(gp.failedCount(me), 1);
        assertEq(gp.due(id, me), 0);
        assertEq(gp.due(id, bob), 0);
        vm.expectRevert(Goalpost.NotOpen.selector);
        gp.forfeit(id);
        vm.expectRevert(Goalpost.NothingDue.selector);
        gp.payout(id, bob);
    }

    function test_confirmInGrace() public {
        uint256 id = _goal(1 ether);
        vm.warp(uint256(deadline) + 2 days);
        vm.prank(ref);
        gp.confirm(id);
        assertEq(uint8(gp.getGoal(id).goal.status), uint8(Goalpost.Status.Done));
        vm.expectRevert(Goalpost.NotOpen.selector);
        gp.forfeit(id);
        vm.prank(ref);
        vm.expectRevert(Goalpost.NotOpen.selector);
        gp.confirm(id);
    }

    function test_rules() public {
        vm.startPrank(me);
        vm.expectRevert(Goalpost.BadAmount.selector);
        gp.create(ref, cause, deadline, "x");
        vm.expectRevert(Goalpost.BadWallet.selector);
        gp.create{value: 1}(me, cause, deadline, "x"); // own referee
        vm.expectRevert(Goalpost.BadWallet.selector);
        gp.create{value: 1}(ref, me, deadline, "x"); // own forfeit wallet
        vm.expectRevert(Goalpost.BadWallet.selector);
        gp.create{value: 1}(ref, ref, deadline, "x"); // the referee would profit from not confirming
        vm.expectRevert(Goalpost.BadWallet.selector);
        gp.create{value: 1}(address(0), cause, deadline, "x");
        vm.expectRevert(Goalpost.BadDeadline.selector);
        gp.create{value: 1}(ref, cause, uint40(block.timestamp + 1 days - 1), "x");
        vm.expectRevert(Goalpost.BadDeadline.selector);
        gp.create{value: 1}(ref, cause, uint40(block.timestamp + 365 days + 1), "x");
        vm.expectRevert(Goalpost.BadText.selector);
        gp.create{value: 1}(ref, cause, deadline, "");
        vm.expectRevert(Goalpost.BadText.selector);
        gp.create{value: 1}(ref, cause, deadline, string(new bytes(141)));
        vm.stopPrank();

        uint256 id = _goal(1 ether);
        vm.expectRevert(Goalpost.BadGoal.selector);
        gp.getGoal(id + 1);

        // Only the referee confirms; nobody else can touch the stake.
        vm.prank(me);
        vm.expectRevert(Goalpost.NotReferee.selector);
        gp.confirm(id);
        vm.prank(cause);
        vm.expectRevert(Goalpost.NotReferee.selector);
        gp.confirm(id);
        vm.expectRevert(Goalpost.NothingDue.selector);
        gp.payout(id, me);

        // The owner adds with addStake, not back; others can't addStake.
        vm.prank(me);
        vm.expectRevert(Goalpost.BadWallet.selector);
        gp.back{value: 1}(id);
        vm.prank(bob);
        vm.expectRevert(Goalpost.NotOwner.selector);
        gp.addStake{value: 1}(id);
        vm.prank(me);
        gp.addStake{value: 1 ether}(id);
        assertEq(gp.getGoal(id).goal.stake, 2 ether);
        vm.prank(bob);
        vm.expectRevert(Goalpost.NotOwner.selector);
        gp.setProof(id, "x");
        vm.prank(me);
        vm.expectRevert(Goalpost.BadText.selector);
        gp.setProof(id, string(new bytes(201)));

        // Nothing goes in after the deadline.
        vm.warp(deadline);
        vm.prank(me);
        vm.expectRevert(Goalpost.TooLate.selector);
        gp.addStake{value: 1}(id);
        vm.prank(bob);
        vm.expectRevert(Goalpost.TooLate.selector);
        gp.back{value: 1}(id);

        // Lists.
        assertEq(gp.goalsOf(me).length, 1);
        assertEq(gp.refereeing(ref)[0], id);
        assertEq(gp.forfeitsTo(cause)[0], id);
        assertEq(gp.goalCount(), 1);
    }

    function test_walletThatRejectsDoesNotBlock() public {
        Rejects r = new Rejects();
        vm.prank(me);
        uint256 id = gp.create{value: 5 ether}(ref, address(r), deadline, "Ship the app");
        vm.warp(uint256(deadline) + gp.GRACE() + 1);
        gp.forfeit(id); // settles even though the forfeit wallet rejects HYPE
        assertEq(uint8(gp.getGoal(id).goal.status), uint8(Goalpost.Status.Failed));
        assertFalse(gp.getGoal(id).forfeitPaid);
        assertEq(gp.due(id, address(r)), 5 ether);
        vm.expectRevert(Goalpost.TransferFailed.selector);
        gp.payout(id, address(r));
        assertEq(address(gp).balance, 5 ether);
    }

    function test_backersCap() public {
        uint256 id = _goal(1 ether);
        for (uint256 i; i < gp.MAX_BACKERS(); ++i) {
            address b = address(uint160(0x1000 + i));
            vm.deal(b, 1 ether);
            vm.prank(b);
            gp.back{value: 1}(id);
        }
        vm.prank(bob);
        vm.expectRevert(Goalpost.TooManyBackers.selector);
        gp.back{value: 1}(id);
        vm.prank(address(0x1000));
        gp.back{value: 1}(id); // an existing backer can still add
        assertEq(gp.backedBy(address(0x1000)).length, 1);
    }

    function test_feeIsFixedPerGoal() public {
        uint256 a = _goal(10 ether);
        gp.setFee(300);
        uint256 b = _goal(10 ether);
        vm.expectRevert(Goalpost.InvalidConfig.selector);
        gp.setFee(301);
        vm.prank(me);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, me));
        gp.setFee(0);

        vm.startPrank(ref);
        gp.confirm(a);
        gp.confirm(b);
        vm.stopPrank();
        assertEq(address(vault).balance, 0.1 ether + 0.3 ether);

        vault.withdraw();
        assertEq(makeAddr("treasury").balance, 0.4 ether);
    }

    function testFuzz_everythingAddsUp(uint96 stake, uint96 b1, uint96 b2, uint16 fee, bool done, uint32 when) public {
        stake = uint96(bound(stake, 1, type(uint96).max));
        vm.deal(me, uint256(stake) + 1);
        fee = uint16(bound(fee, 0, 300));
        gp.setFee(fee);
        uint256 id = _goal(stake);
        vm.deal(bob, uint256(b1) + 1);
        vm.deal(carol, uint256(b2) + 1);
        if (b1 > 0) {
            vm.prank(bob);
            gp.back{value: b1}(id);
        }
        if (b2 > 0) {
            vm.prank(carol);
            gp.back{value: b2}(id);
        }
        uint256 total = uint256(stake) + b1 + b2;
        uint256 got;
        if (done) {
            vm.warp(block.timestamp + bound(when, 0, uint256(deadline) + gp.GRACE() - block.timestamp));
            uint256 m0 = me.balance;
            vm.prank(ref);
            gp.confirm(id);
            got = me.balance - m0;
            if (b1 > 0) got += gp.payout(id, bob);
            if (b2 > 0) got += gp.payout(id, carol);
        } else {
            vm.warp(uint256(deadline) + gp.GRACE() + 1 + bound(when, 0, 365 days));
            gp.forfeit(id);
            got = cause.balance;
        }
        assertEq(got + address(vault).balance, total);
        assertEq(address(gp).balance, 0);
        assertLe(address(vault).balance, (total * fee) / 10_000);
    }
}
