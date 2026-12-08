"use client";

import Link from "next/link";
import type { Address } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { IS_LIVE, SITE } from "@/config/site";
import { goalpost, lastIds, useNames } from "@/lib/coins";
import { short } from "@/lib/format";
import { useNow } from "@/lib/hooks";
import { PHASE, hype, phaseOf, pot, spanText, useGoals, useGrace, useWalletIds } from "@/lib/goals";
import { Section, Stat } from "./ui";

/** Goals as rows: what, whose, how much, and where each stands. */
function GoalRows({ ids, empty, filter }: { ids: readonly bigint[]; empty: string; filter?: (p: string) => boolean }) {
  const now = useNow();
  const grace = useGrace();
  const { list, loading } = useGoals(ids);
  const names = useNames(list.map((g) => g.owner));
  const rows = list.map((g) => ({ g, phase: phaseOf(g, now, grace) })).filter((r) => !filter || filter(r.phase));
  if (loading) return <p className="text-[13px] text-muted">Loading…</p>;
  if (!rows.length) return <p className="text-[13px] text-muted">{empty}</p>;
  return (
    <div className="divide-y divide-line border border-line">
      {rows.map(({ g, phase }) => (
        <Link key={g.id.toString()} href={`/goal/${g.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-3.5 py-3 hover:bg-panel-2">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] text-text">
              <span className="num text-[12px] text-dim">#{g.id.toString()} </span>
              {g.text}
            </span>
            <span className="num block text-[11.5px] text-muted">
              by {names(g.owner) ?? short(g.owner)} · {hype(pot(g))} HYPE on the line
              {phase === "running" ? ` · ${spanText(g.deadline - now)} left` : ""}
            </span>
          </span>
          <span className={`chip ${PHASE[phase].cls}`}>{PHASE[phase].label}</span>
        </Link>
      ))}
    </div>
  );
}

/** The newest goals anyone set. */
export function Newest({ index }: { index: string }) {
  const count = useReadContract({ ...goalpost, functionName: "goalCount", query: { enabled: IS_LIVE, refetchInterval: 30_000 } }).data as bigint | undefined;
  const ids = lastIds(count, SITE.goalsShown);
  return (
    <Section id="goals" index={index} title="Newest goals">
      {!IS_LIVE ? <p className="text-[13px] text-muted">Goals appear here once Goalpost is live.</p> : <GoalRows ids={ids} empty="No goals yet. Set the first one." />}
    </Section>
  );
}

/** The connected wallet's goals, the ones it referees, and the ones it backs or would receive. */
export function Mine({ index }: { index: [string, string] }) {
  const { address } = useAccount();
  const w = useWalletIds(address);
  const off = !IS_LIVE ? "This fills in once Goalpost is live." : !address ? "Connect your wallet to see them." : null;
  const others = [...new Set([...w.backing, ...w.forfeits].map(String))].map(BigInt).sort((a, b) => (a > b ? -1 : 1));
  return (
    <>
      <Section id="mine" index={index[0]} title="Your goals" right={address && IS_LIVE ? <Record done={w.done} missed={w.missed} /> : undefined}>
        {off ? <p className="text-[13px] text-muted">{off}</p> : <GoalRows ids={w.own} empty="You haven't set a goal yet." />}
      </Section>
      <Section id="referee" index={index[1]} title="Goals you referee">
        {off ? (
          <p className="text-[13px] text-muted">{off}</p>
        ) : (
          <div className="space-y-4">
            <GoalRows ids={w.refereeing} empty="Nobody has named you as their referee yet." />
            {others.length > 0 && (
              <div>
                <span className="label mb-2 block">Goals you back, or would receive if missed</span>
                <GoalRows ids={others} empty="None." />
              </div>
            )}
          </div>
        )}
      </Section>
    </>
  );
}

function Record({ done, missed }: { done: number; missed: number }) {
  return (
    <span className="num text-[12px] text-muted">
      <span className="text-gold">{done} made</span> · <span className="text-red">{missed} missed</span>
    </span>
  );
}

/** Any wallet's record and goals. */
export function WalletGoals({ wallet }: { wallet: Address }) {
  const w = useWalletIds(wallet);
  if (!IS_LIVE) return <p className="panel p-5 text-[14px] text-soft">Goals appear here once Goalpost is live.</p>;
  if (w.loading) return <p className="panel p-5 text-[14px] text-muted">Loading…</p>;
  const settled = w.done + w.missed;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Goals set" value={String(w.own.length)} />
        <Stat label="Made" value={String(w.done)} accent="gold" />
        <Stat label="Missed" value={String(w.missed)} />
        <Stat label="Hit rate" value={settled ? `${Math.round((w.done / settled) * 100)}%` : "—"} sub={settled ? `of ${settled} settled` : "none settled yet"} accent="sea" />
      </div>
      <Section id="own" index="01" title="Its goals">
        <GoalRows ids={w.own} empty="None." />
      </Section>
      <Section id="refs" index="02" title="Goals it referees">
        <GoalRows ids={w.refereeing} empty="None." />
      </Section>
      <Section id="backs" index="03" title="Goals it backs">
        <GoalRows ids={w.backing} empty="None." />
      </Section>
    </div>
  );
}
