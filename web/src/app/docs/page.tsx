import type { Metadata } from "next";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";

export const metadata: Metadata = { title: `Docs · ${SITE.brand.name}` };

function A({ address }: { address?: string }) {
  if (!address) return <span className="num text-[12px] text-dim">at launch</span>;
  return (
    <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="num break-all text-[12px] text-sea hover:underline">
      {address} ↗
    </a>
  );
}

export default function Docs() {
  const t = SITE.brand.ticker;
  const sections: DocSection[] = [
    {
      id: "what",
      title: "What Goalpost does",
      body: (
        <p>
          Goalpost puts HYPE behind a goal on Elysium (chain {ELYSIUM.id}). You write down what you&apos;ll do and by when, lock HYPE on it, name a referee, and pick the
          wallet that gets the HYPE if you don&apos;t make it. If the referee confirms, your HYPE comes back. If nobody confirms in time, it goes to that wallet. Friends can
          back your goal to raise the stakes.
        </p>
      ),
    },
    {
      id: "owners",
      title: "Setting a goal",
      body: (
        <Bullets
          items={[
            <>Write the goal so there&apos;s no doubt what counts (140 characters). Everyone can see it.</>,
            <>Pick a deadline 1 day to 1 year away. Your referee can confirm any time before it, and for 3 days after, in case you finish right at the end.</>,
            <>Name a referee: a friend&apos;s wallet, or their name.ely. Only they can confirm. Choose someone who&apos;ll be honest with you and who&apos;ll be around.</>,
            <>Pick where the HYPE goes if you miss: a friend, a rival, a cause you&apos;d rather not fund. It can&apos;t be you, and it can&apos;t be the referee.</>,
            <>You can&apos;t cancel or take the HYPE out early: that&apos;s what makes it count. You can add more before the deadline, and post a proof link for your referee.</>,
          ]}
        />
      ),
    },
    {
      id: "referees",
      title: "For referees",
      body: (
        <Bullets
          items={[
            <>The goal shows up under Goals you referee once you connect your wallet. Check the proof, then press They made it.</>,
            <>Confirming sends the owner&apos;s HYPE straight back to them; backers can then take theirs back. You can&apos;t take any of it, and you can&apos;t un-confirm.</>,
            <>If you do nothing, the goal counts as missed 3 days after its deadline. Not confirming is how you say it wasn&apos;t done.</>,
          ]}
        />
      ),
    },
    {
      id: "backers",
      title: "Backing a goal",
      body: (
        <Bullets
          items={[
            <>Anyone except the owner can back a goal with HYPE before its deadline, to show they believe in it and raise the stakes.</>,
            <>If it&apos;s made, you get your HYPE back (less the fee) from the goal&apos;s page. If it&apos;s missed, it goes to the forfeit wallet along with the owner&apos;s.</>,
            <>So back only goals you&apos;re happy to lose that HYPE on, to that wallet.</>,
          ]}
        />
      ),
    },
    {
      id: "trust",
      title: "What it can and can't do",
      body: (
        <Bullets
          items={[
            <>Goalpost can&apos;t check that a goal was done. That&apos;s the referee&apos;s job, and it&apos;s only as good as the referee you pick.</>,
            <>It can&apos;t stop someone naming a second wallet of their own as referee. A goal refereed by a stranger&apos;s wallet tells you less than one refereed by someone you know.</>,
            <>Once the grace period is over with no confirmation, anyone can press Send it to the forfeit wallet; nobody can send it anywhere else.</>,
          ]}
        />
      ),
    },
    {
      id: "token",
      title: `Fees and $${t}`,
      body: (
        <p>
          The fee is taken from every payout, the same whether a goal is made or missed, so the site never gains from anyone failing: 1% at launch, never above 3%, and fixed
          for each goal when it&apos;s made. It goes to the fee vault, which sends it only to the treasury. The owner of the contracts can change the fee for goals made later,
          and nothing else. ${t} is Goalpost&apos;s token on Montra.
        </p>
      ),
    },
    {
      id: "contracts",
      title: "Contracts & addresses",
      body: (
        <div className="space-y-2">
          {[
            ["Goalpost", SITE.addresses.goalpost],
            ["Fee vault", SITE.addresses.feeVault],
            [`$${t} token`, SITE.addresses.token],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <span className="text-text">{k}</span>
              <A address={v || undefined} />
            </div>
          ))}
        </div>
      ),
    },
    {
      id: "devs",
      title: "For developers",
      body: (
        <p>
          <span className="num">create(referee, forfeitTo, deadline, text)</span> (payable), <span className="num">addStake(id)</span>, <span className="num">setProof(id, link)</span>,{" "}
          <span className="num">back(id)</span>, <span className="num">confirm(id)</span>, <span className="num">forfeit(id)</span>, <span className="num">payout(id, wallet)</span>.
          Reads: <span className="num">getGoal(s)</span>, <span className="num">due</span>, <span className="num">goalsOf</span>, <span className="num">refereeing</span>,{" "}
          <span className="num">forfeitsTo</span>, <span className="num">backedBy</span>, <span className="num">doneCount</span>, <span className="num">failedCount</span>,{" "}
          <span className="num">goalCount</span>. Events: <span className="num">GoalCreated</span>, <span className="num">Staked</span>, <span className="num">ProofSet</span>,{" "}
          <span className="num">Confirmed</span>, <span className="num">Forfeited</span>, <span className="num">Paid</span>.
        </p>
      ),
    },
  ];
  return (
    <DocLayout
      label="Docs"
      title={`How ${SITE.brand.name} works`}
      summary={<p>HYPE on your goal: a friend referees, and it comes back if you make it or goes to the wallet you picked if you don&apos;t.</p>}
      sections={sections}
    />
  );
}
