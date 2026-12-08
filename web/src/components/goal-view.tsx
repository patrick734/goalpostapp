"use client";

import Link from "next/link";
import { useState } from "react";
import type { Address } from "viem";
import { useAccount, useBalance, useReadContract } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { goalpost, useNames } from "@/lib/coins";
import { short } from "@/lib/format";
import { useNow } from "@/lib/hooks";
import { PHASE, hype, phaseOf, pot, safeLink, same, spanText, textBytes, toGoal, useGrace, type Goal, type Phase } from "@/lib/goals";
import { parseHype } from "./goal-form";
import { Note, chip, dateText, useSend } from "./send";

const net = (g: Goal, v: bigint) => v - (v * BigInt(g.feeBps)) / 10_000n;

/** One goal: what it is, the countdown, who's who, and what each of them can do now. */
export function GoalView({ id }: { id: bigint }) {
  const { address } = useAccount();
  const now = useNow();
  const grace = useGrace();
  const q = useReadContract({ ...goalpost, functionName: "getGoal", args: [id], query: { enabled: IS_LIVE, refetchInterval: 15_000 } });
  const raw = q.data as Parameters<typeof toGoal>[0] | undefined;
  const g = raw ? toGoal(raw) : undefined;
  const names = useNames(g ? [g.owner, g.referee, g.forfeitTo, ...g.backers.map((b) => b.wallet)] : []);
  if (!IS_LIVE) return <p className="panel p-5 text-[14px] text-soft">Goals appear here once Goalpost is live.</p>;
  if (q.isLoading) return <p className="panel p-5 text-[14px] text-muted">Loading goal #{id.toString()}…</p>;
  if (!g) return <p className="panel p-5 text-[14px] text-soft">There&apos;s no goal #{id.toString()}.</p>;
  const phase = phaseOf(g, now, grace);
  const who = (w: Address) => names(w) ?? short(w);
  const me = (w: Address) => (same(address, w) ? " (you)" : "");
  const proof = safeLink(g.proof);

  return (
    <div className="space-y-4">
      <div className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="label">Goal #{g.id.toString()}</span>
            <h1 className="mt-1 break-words text-[24px] font-semibold tracking-tight sm:text-[32px]">{g.text}</h1>
            <p className="num mt-1 text-[12px] text-muted">
              by{" "}
              <Link href={`/wallet/${g.owner}`} className="text-soft hover:text-sea">
                {who(g.owner)}
              </Link>
              <span className="text-gold">{me(g.owner)}</span> · set {dateText(g.createdAt)}
            </p>
          </div>
          <span className={`chip ${PHASE[phase].cls}`}>
            <span className="dot !h-1.5 !w-1.5" />
            {PHASE[phase].label}
          </span>
        </div>
        <Countdown g={g} phase={phase} now={now} grace={grace} />
        <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-4 sm:grid-cols-4">
          <Fact label="On the line" value={`${hype(pot(g))} HYPE`} accent />
          <Fact label="Their stake" value={`${hype(g.stake)} HYPE`} />
          <Fact label={`Backed by ${g.backers.length}`} value={`${hype(g.backed)} HYPE`} />
          <Fact label="Fee" value={`${g.feeBps / 100}% of payouts`} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-4">
          <div className="panel space-y-3 p-4 sm:p-5">
            <span className="label block">Who&apos;s who</span>
            <Person label="Referee" note="Only they can confirm it. They can't take the HYPE." wallet={g.referee} name={who(g.referee) + me(g.referee)} />
            <Person label="If missed, it goes to" note="Gets the whole pot if nobody confirms in time." wallet={g.forfeitTo} name={who(g.forfeitTo) + me(g.forfeitTo)} />
            <div className="border-t border-line pt-3">
              <span className="label block">Proof</span>
              {proof ? (
                <a href={proof} target="_blank" rel="noreferrer nofollow" className="num mt-1 block break-all text-[12.5px] text-sea hover:underline">
                  {proof} ↗
                </a>
              ) : (
                <p className="mt-1 text-[13px] text-muted">None posted yet. The owner can post a link for the referee: a photo, a post, a commit.</p>
              )}
            </div>
          </div>
          <Backers g={g} who={who} />
        </div>
        <div className="space-y-4">
          {same(address, g.referee) && <RefereeBox g={g} phase={phase} />}
          {same(address, g.owner) && <OwnerBox g={g} phase={phase} />}
          {!same(address, g.owner) && <BackBox g={g} phase={phase} />}
          <SettleBox g={g} phase={phase} who={who} />
        </div>
      </div>
    </div>
  );
}

function Countdown({ g, phase, now, grace }: { g: Goal; phase: Phase; now: number; grace: number }) {
  const line =
    phase === "running"
      ? [`${spanText(g.deadline - now)} left`, `Due ${dateText(g.deadline)}. The referee can confirm any time until ${spanText(grace)} after.`]
      : phase === "grace"
        ? [`Referee: ${spanText(g.deadline + grace - now)} left to confirm`, `The deadline was ${dateText(g.deadline)}. After ${dateText(g.deadline + grace)} it counts as missed.`]
        : phase === "due"
          ? ["Nobody confirmed in time", `Anyone can now send the pot to the forfeit wallet.`]
          : phase === "done"
            ? ["Confirmed", `The referee confirmed it on ${dateText(g.settledAt)}.`]
            : ["Missed", `Sent to the forfeit wallet on ${dateText(g.settledAt)}.`];
  return (
    <div className="mt-4 border border-line bg-panel-2 px-3.5 py-3">
      <p className={`text-[18px] font-semibold sm:text-[22px] ${PHASE[phase].cls.split(" ").pop()}`}>{line[0]}</p>
      <p className="num mt-1 text-[12px] text-muted">{line[1]}</p>
    </div>
  );
}

function Fact({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="min-w-0 border border-line bg-panel-2 px-3 py-2.5">
      <span className="label block truncate">{label}</span>
      <span className={`num mt-1 block truncate text-[14px] ${accent ? "text-gold" : "text-soft"}`}>{value}</span>
    </div>
  );
}

function Person({ label, note, wallet, name }: { label: string; note: string; wallet: Address; name: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <span className="min-w-0">
        <span className="block text-[13.5px] text-text">{label}</span>
        <span className="block text-[12px] text-muted">{note}</span>
      </span>
      <Link href={`/wallet/${wallet}`} className="num text-[12.5px] text-sea hover:underline">
        {name}
      </Link>
    </div>
  );
}

function Backers({ g, who }: { g: Goal; who: (w: Address) => string }) {
  return (
    <div className="panel space-y-3 p-4 sm:p-5">
      <span className="label block">Backers</span>
      {!g.backers.length ? (
        <p className="text-[13px] text-muted">Nobody has backed this goal yet. Backers put HYPE behind it: back to them if it&apos;s made, to the forfeit wallet if it isn&apos;t.</p>
      ) : (
        <div className="divide-y divide-line border border-line">
          {g.backers.map((b) => (
            <div key={b.wallet} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5">
              <Link href={`/wallet/${b.wallet}`} className="num text-[12.5px] text-soft hover:text-sea">
                {who(b.wallet)}
              </Link>
              <span className="num text-[12.5px] text-gold">
                {hype(b.amount)} HYPE
                {g.status === 1 && <span className="text-muted">{b.paid ? " · returned" : " · to return"}</span>}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------------- actions

/** The referee's button. Two steps, since it can't be undone. */
function RefereeBox({ g, phase }: { g: Goal; phase: Phase }) {
  const { busy, msg, run } = useSend();
  const [sure, setSure] = useState(false);
  const open = phase === "running" || phase === "grace";
  return (
    <div className="panel space-y-3 border-gold/40 p-4 sm:p-5">
      <span className="label block !text-gold">You&apos;re the referee</span>
      {open ? (
        <>
          <p className="text-[13.5px] leading-relaxed text-soft">
            Confirm only once they&apos;ve done it: &ldquo;{g.text}&rdquo;. Their {hype(g.stake)} HYPE goes straight back to them, and backers get theirs back. If you don&apos;t
            confirm in time, it all goes to the forfeit wallet. You can&apos;t take any of it.
          </p>
          {!sure ? (
            <button type="button" onClick={() => setSure(true)} disabled={!!busy} className="btn btn-gold h-11 w-full">
              They made it
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void run((w) => w({ ...goalpost, functionName: "confirm", args: [g.id] }), "Confirmed. Their HYPE is on its way back.").then(() => setSure(false))}
                disabled={!!busy}
                className="btn btn-gold h-11 flex-1"
              >
                {busy ?? "Yes, confirm it"}
              </button>
              <button type="button" onClick={() => setSure(false)} disabled={!!busy} className="btn h-11">
                Back
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="text-[13.5px] text-soft">{phase === "done" ? "You confirmed this goal." : "The time to confirm has passed."}</p>
      )}
      <Note msg={msg} />
    </div>
  );
}

/** The goal's owner: add to the stake, post proof, and collect if a payment didn't go through. */
function OwnerBox({ g, phase }: { g: Goal; phase: Phase }) {
  const { address } = useAccount();
  const bal = useBalance({ address, chainId: ELYSIUM.id, query: { enabled: !!address } }).data?.value;
  const add = useSend();
  const prove = useSend();
  const collect = useSend();
  const [more, setMore] = useState("");
  const [link, setLink] = useState(g.proof);
  const wei = parseHype(more);
  const linkBad = textBytes(link.trim()) > SITE.goal.maxLink || (!!link.trim() && !safeLink(link));
  const open = phase === "running" || phase === "grace";
  return (
    <div className="panel space-y-4 p-4 sm:p-5">
      <span className="label block">Your goal</span>
      {phase === "running" && (
        <div className="space-y-2">
          <span className="text-[13px] text-soft">Raise the stakes</span>
          <div className="flex gap-2">
            <div className="flex h-10 min-w-0 flex-1 items-center border border-line bg-panel-2 focus-within:border-gold/60">
              <input
                value={more}
                onChange={(e) => setMore(e.target.value.replace(/[^0-9.]/g, ""))}
                inputMode="decimal"
                placeholder="0"
                aria-label="add stake"
                className="num h-full min-w-0 flex-1 bg-transparent px-3 text-[13.5px] outline-none"
              />
              <span className="num px-3 text-[12px] text-muted">HYPE</span>
            </div>
            <button
              type="button"
              onClick={() => void add.run((w) => w({ ...goalpost, functionName: "addStake", args: [g.id], value: wei }), "Added to your stake.").then((r) => r && setMore(""))}
              disabled={!wei || (bal != null && wei > bal) || !!add.busy}
              className="btn btn-gold h-10"
            >
              {add.busy ?? "Add"}
            </button>
          </div>
          <Note msg={add.msg} />
        </div>
      )}
      {open && (
        <div className="space-y-2">
          <span className="text-[13px] text-soft">Proof for your referee</span>
          <div className="flex gap-2">
            <input
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://… a post, a photo, a commit"
              aria-label="proof"
              spellCheck={false}
              className="num h-10 min-w-0 flex-1 border border-line bg-panel-2 px-3 text-[12.5px] outline-none focus:border-gold/60"
            />
            <button
              type="button"
              onClick={() => void prove.run((w) => w({ ...goalpost, functionName: "setProof", args: [g.id, link.trim()] }), "Proof posted.")}
              disabled={linkBad || link.trim() === g.proof || !!prove.busy}
              className="btn h-10"
            >
              {prove.busy ?? "Post"}
            </button>
          </div>
          {linkBad && <p className="text-[12px] text-amber">Use an https:// link of up to {SITE.goal.maxLink} characters.</p>}
          <p className="text-[12px] text-muted">Then tell your referee. Only they can confirm it.</p>
          <Note msg={prove.msg} />
        </div>
      )}
      {phase === "done" && (
        <p className="text-[13.5px] text-soft">
          {g.ownerPaid ? `You made it. ${hype(net(g, g.stake))} HYPE came back to you.` : `You made it. ${hype(net(g, g.stake))} HYPE is waiting for you.`}
        </p>
      )}
      {phase === "done" && !g.ownerPaid && (
        <button
          type="button"
          onClick={() => void collect.run((w) => w({ ...goalpost, functionName: "payout", args: [g.id, address!] }), "Sent to your wallet.")}
          disabled={!!collect.busy}
          className="btn btn-gold h-11 w-full"
        >
          {collect.busy ?? "Collect it"}
        </button>
      )}
      <Note msg={collect.msg} />
      {(phase === "missed" || phase === "due") && <p className="text-[13.5px] text-soft">Missed this one. The stake goes to the forfeit wallet. Set the next goal and make it.</p>}
    </div>
  );
}

/** Back someone's goal, or collect your backing once it's made. */
function BackBox({ g, phase }: { g: Goal; phase: Phase }) {
  const { address } = useAccount();
  const bal = useBalance({ address, chainId: ELYSIUM.id, query: { enabled: !!address } }).data?.value;
  const { busy, msg, run } = useSend();
  const take = useSend();
  const [pick, setPick] = useState<string | null>(SITE.goal.backPicks[0]);
  const [custom, setCustom] = useState("");
  const amount = parseHype(pick ?? custom);
  const mine = g.backers.find((b) => same(b.wallet, address));
  const problem = !amount ? "Pick an amount." : bal != null && amount > bal ? "That's more HYPE than your wallet has." : null;
  return (
    <div className="panel space-y-3 p-4 sm:p-5">
      <span className="label block">Back this goal</span>
      {mine && <p className="num text-[12.5px] text-gold">You&apos;ve backed it with {hype(mine.amount)} HYPE.</p>}
      {phase === "running" ? (
        <>
          <p className="text-[13px] leading-relaxed text-soft">
            Raise the stakes for them. If they make it, your HYPE comes back to you. If they miss, it goes to the forfeit wallet with theirs.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {SITE.goal.backPicks.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setPick(p);
                  setCustom("");
                }}
                className={chip(pick === p)}
              >
                {p} HYPE
              </button>
            ))}
            <span className="flex h-6 items-center border border-line-2 focus-within:border-gold/60">
              <input
                value={custom}
                onChange={(e) => {
                  setCustom(e.target.value.replace(/[^0-9.]/g, ""));
                  setPick(null);
                }}
                inputMode="decimal"
                placeholder="other"
                aria-label="back amount"
                className="num h-full w-16 bg-transparent px-1.5 text-right text-[11.5px] outline-none"
              />
              <span className="num pr-2 text-[10.5px] uppercase tracking-[0.1em] text-muted">HYPE</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => void run((w) => w({ ...goalpost, functionName: "back", args: [g.id], value: amount }), "You're backing it.")}
            disabled={!!problem || !!busy}
            className="btn btn-gold h-11 w-full"
          >
            {busy ?? `Back with ${hype(amount)} HYPE`}
          </button>
          {problem && !busy && <p className="text-[12px] text-muted">{problem}</p>}
        </>
      ) : (
        <p className="text-[13px] text-soft">Backing closes at the deadline.</p>
      )}
      <Note msg={msg} />
      {phase === "done" && mine && !mine.paid && (
        <button
          type="button"
          onClick={() => void take.run((w) => w({ ...goalpost, functionName: "payout", args: [g.id, address!] }), "Your backing is back in your wallet.")}
          disabled={!!take.busy}
          className="btn btn-gold h-11 w-full"
        >
          {take.busy ?? `Take back ${hype(net(g, mine.amount))} HYPE`}
        </button>
      )}
      <Note msg={take.msg} />
    </div>
  );
}

/** Anyone: send a missed goal's pot to its forfeit wallet (or retry a payment that didn't go through). */
function SettleBox({ g, phase, who }: { g: Goal; phase: Phase; who: (w: Address) => string }) {
  const { busy, msg, run } = useSend();
  const send = phase === "due";
  const retry = phase === "missed" && !g.forfeitPaid;
  if (!send && !retry && !msg) return null;
  return (
    <div className="panel space-y-3 p-4 sm:p-5">
      <span className="label block">Settle</span>
      {(send || retry) && (
        <>
          <p className="text-[13px] leading-relaxed text-soft">
            {send ? "Nobody confirmed this goal in time. " : "The forfeit wallet didn't accept the payment last time. "}
            Anyone can send the pot, {hype(net(g, pot(g)))} HYPE, to {who(g.forfeitTo)}.
          </p>
          <button
            type="button"
            onClick={() =>
              void run(
                (w) => (send ? w({ ...goalpost, functionName: "forfeit", args: [g.id] }) : w({ ...goalpost, functionName: "payout", args: [g.id, g.forfeitTo] })),
                "Sent to the forfeit wallet.",
              )
            }
            disabled={!!busy}
            className="btn h-11 w-full border-red/60 text-red"
          >
            {busy ?? "Send it to the forfeit wallet"}
          </button>
        </>
      )}
      <Note msg={msg} />
    </div>
  );
}
