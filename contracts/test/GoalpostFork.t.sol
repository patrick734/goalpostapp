// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test, console2} from "forge-std/Test.sol";
import {GoalpostFeeVault} from "../src/GoalpostFeeVault.sol";
import {Goalpost} from "../src/Goalpost.sol";

/// One goal that's made and one that isn't, on a fork of Elysium. Skipped unless ELYSIUM_RPC_URL is set.
///   ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract GoalpostFork -vv
contract GoalpostForkTest is Test {
    function setUp() public {
        string memory url = vm.envOr("ELYSIUM_RPC_URL", string(""));
        if (bytes(url).length == 0) vm.skip(true);
        vm.createSelectFork(url);
    }

    function test_madeAndMissed() public {
        GoalpostFeeVault vault = new GoalpostFeeVault(address(this), makeAddr("treasury"));
        Goalpost gp = new Goalpost(address(this), payable(address(vault)), 100);
        address me = makeAddr("me");
        address ref = makeAddr("ref");
        address cause = makeAddr("cause");
        address fan = makeAddr("fan");
        vm.deal(me, 20 ether);
        vm.deal(fan, 5 ether);
        uint40 deadline = uint40(block.timestamp + 7 days);

        vm.startPrank(me);
        uint256 made = gp.create{value: 5 ether}(ref, cause, deadline, "Ship the beta");
        uint256 missed = gp.create{value: 5 ether}(ref, cause, deadline, "Run 50 km this week");
        vm.stopPrank();
        vm.prank(fan);
        gp.back{value: 2 ether}(missed);

        vm.warp(deadline - 1 hours);
        uint256 before = me.balance;
        vm.prank(ref);
        gp.confirm(made);
        assertEq(me.balance - before, 4.95 ether);

        vm.warp(uint256(deadline) + gp.GRACE() + 1);
        gp.forfeit(missed);
        assertEq(cause.balance, 6.93 ether);
        assertEq(address(vault).balance, 0.12 ether);
        assertEq(address(gp).balance, 0);
        console2.log("made: 4.95 HYPE back; missed: 6.93 HYPE to the forfeit wallet; vault 0.12 HYPE");
    }
}
