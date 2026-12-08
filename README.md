# Goalpost ($GOAL)

Goals with HYPE on the line, on **Elysium mainnet** (chain 99901). You write down a goal and a deadline, lock HYPE on it,
name a referee (a friend's wallet) and pick the wallet that gets the HYPE if you miss. If the referee confirms, your HYPE
comes back. If nobody confirms in time, it goes to that wallet. You can't cancel or take it out early, which is the point.
Friends can back your goal to raise the stakes.

| Folder | What's in it |
|---|---|
| `contracts/` | Foundry: `Goalpost`, `GoalpostFeeVault`, tests (incl. a fuzz test and a fork test), deploy and verify scripts |
| `web/` | Next.js site: set a goal, newest goals, each goal's page (countdown, referee's confirm, add to the stake, proof link, backing, settling a missed goal), your goals, the goals you referee or back, any wallet's record, docs |
| `brand/` | Token image, X profile picture and banner |

## The contract

- **Goals.** `create(referee, forfeitTo, deadline, text)` (payable: the stake). The deadline is 1 day to 1 year away; the
  text is up to 140 bytes. The owner can't be the referee or the forfeit wallet, and the referee can't be the forfeit
  wallet (they'd gain from not confirming).
- **Before the deadline.** The owner can `addStake(id)` and `setProof(id, link)` (a link for the referee, up to 200
  bytes). Anyone else can `back(id)` with HYPE (up to 50 backers per goal).
- **Made.** `confirm(id)`: only the referee, until `GRACE` (3 days) after the deadline. The owner's stake is sent back at
  once; backers get theirs back with `payout(id, wallet)`, which anyone can call.
- **Missed.** `forfeit(id)`: anyone, once the grace period is over with no confirmation. The whole pot (stake and
  backing) goes to the forfeit wallet.
- **Nothing gets stuck.** If a wallet refuses HYPE, the goal still settles and its payment can be retried with `payout`.
- **Fees.** `feeBps` (1% at launch, capped at 3%) is fixed per goal when it's made and taken from every payout, the same
  whether the goal is made or missed. It goes to the fee vault. Setting, adding to and backing goals are free.
- **Reading.** `getGoal(s)` (with backers, who has been paid, `canConfirm`, `canForfeit`), `due`, `goalsOf`, `refereeing`,
  `forfeitsTo`, `backedBy`, `doneCount`, `failedCount`, `goalCount`; events `GoalCreated`, `Staked`, `ProofSet`,
  `Confirmed`, `Forfeited`, `Paid`.
- **Owner:** can change only the fee for goals made later. It can't touch the HYPE on any goal.

Goalpost can't check that a goal was done; that's the referee's job. It also can't stop someone naming a second wallet of
their own as referee, which the docs say plainly.

## Tests

```bash
cd contracts && npm install && forge test        # 8 tests incl. a fuzz test: any stakes, backers, fees and outcomes add up
ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract GoalpostFork -vv
cd ../web && npm install && npm run typecheck && npm run build
```

On the fork, one 5 HYPE goal was confirmed (4.95 HYPE back) and another 5 HYPE goal with 2 HYPE of backing was missed
(6.93 HYPE to the forfeit wallet); the vault got 0.12 HYPE and the contract was left empty.

The site was also tested end to end on a fork with browser wallets:
- the form refused a goal refereed by its owner, and one whose referee was also the forfeit wallet;
- the owner set two goals: 5 HYPE over 30 days and 3 HYPE over 7 days, added 1 HYPE to the first and posted a proof link;
- a friend backed them with 1 and 0.5 HYPE;
- the referee saw both under Goals you referee and confirmed the first: the owner got 5.94 HYPE back at once, and the
  backer took back 0.99;
- 11 days later the second was past its deadline and grace period; the referee's page said so, and another wallet sent
  the 3.5 HYPE pot to the forfeit wallet (3.465 after the fee), leaving the contract empty;
- the owner's wallet page showed 1 made, 1 missed, a 50% hit rate;
- no page errors, and no horizontal overflow on a phone.

## Launch runbook

1. **Deploy** from a fresh wallet: `forge script script/Deploy.s.sol --rpc-url https://rpc.elysium.kinetiq.xyz --broadcast --account <keystore>`.
   Optional env: `OWNER`, `TREASURY`, `FEE_BPS`.
2. **Verify**: `OWNER=0x… ./script/verify.sh <vault> <goalpost>`.
3. **Fill in `web/src/config/site.ts`** (`goalpost`, `feeVault`, `deployBlock`) and put the site on Vercel (root `web`).
4. **Before launching $GOAL**: `python3 tools/launch-check.py bots` from the Flip repo; afterwards its `report` command.
5. **After $GOAL launches**: set `addresses.token`.
