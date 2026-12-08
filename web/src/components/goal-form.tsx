"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { parseEther, parseEventLogs } from "viem";
import { useAccount, useBalance, useReadContract } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { goalpostAbi } from "@/lib/abis";
import { goalpost } from "@/lib/coins";
import { short } from "@/lib/format";
import { useMounted, useNow } from "@/lib/hooks";
import { DAY, hype, same, spanText, textBytes, useGrace, useWalletInput } from "@/lib/goals";
import { Note, chip, dateText, useSend } from "./send";

const G = SITE.goal;

export const parseHype = (v: string) => {
  try {
    return v ? parseEther(v) : 0n;
  } catch {
    return 0n;
  }
};

/** A wallet field that takes 0x… or name.ely and says what it found. */
export function WalletField({ label, hint, value, set, aria }: { label: string; hint: string; value: string; set: (v: string) => void; aria: string }) {
  const w = useWalletInput(value);
  return (
    <div>
      <span className="label block">{label}</span>
      <input
        value={value}
        onChange={(e) => set(e.target.value.trim())}
        placeholder="0x… or name.ely"
        aria-label={aria}
        spellCheck={false}
        className="num mt-1.5 h-10 w-full border border-line bg-panel-2 px-3 text-[12.5px] outline-none focus:border-gold/60"
      />
      <p className="mt-1 text-[12px] text-muted">
        {w.looking ? "Looking up…" : w.address && !value.startsWith("0x") ? `${value} is ${short(w.address)}. ` : w.unknown ? "That isn't a wallet or a known name.ely. " : ""}
        {hint}
      </p>
    </div>
  );
}

/** Make a goal: what, by when, who referees, where the HYPE goes if it's missed, and how much. */
export function GoalForm() {
  const router = useRouter();
  const now = useNow();
  const mounted = useMounted();
  const grace = useGrace();
  const { address } = useAccount();
  const bal = useBalance({ address, chainId: ELYSIUM.id, query: { enabled: !!address } }).data?.value;
  const feeBps = Number((useReadContract({ ...goalpost, functionName: "feeBps", query: { enabled: IS_LIVE } }).data as number | undefined) ?? 0);
  const [text, setText] = useState("");
  const [days, setDays] = useState(String(G.defaultDays));
  const [ref, setRef] = useState("");
  const [to, setTo] = useState("");
  const [stake, setStake] = useState("");
  const { busy, msg, run } = useSend();
  const referee = useWalletInput(ref).address;
  const forfeitTo = useWalletInput(to).address;
  const n = Number(days);
  const daysOk = Number.isInteger(n) && n >= G.minDays && n <= G.maxDays;
  // A few minutes' margin at either end, so the deadline is still in the contract's range when the transaction lands.
  const deadline = Math.min(Math.max(now + n * DAY, now + G.minDays * DAY + 600), now + G.maxDays * DAY - 600);
  const wei = parseHype(stake);
  const back = wei - (wei * BigInt(feeBps)) / 10_000n;

  const problem = !IS_LIVE
    ? "Goalpost isn't live yet."
    : !text.trim()
      ? "Write down your goal."
      : textBytes(text.trim()) > G.maxText
        ? `Keep the goal to ${G.maxText} characters.`
        : !daysOk
          ? `Pick a deadline ${G.minDays} to ${G.maxDays} days away.`
          : !referee
            ? "Name a referee: a friend's wallet."
            : same(referee, address)
              ? "You can't referee your own goal."
              : !forfeitTo
                ? "Pick the wallet that gets the HYPE if you miss."
                : same(forfeitTo, address)
                  ? "The HYPE can't go back to you if you miss: pick a friend or a cause."
                  : same(forfeitTo, referee)
                    ? "The referee can't also be the wallet that gains if you miss."
                    : !wei
                      ? "Put some HYPE on it."
                      : bal != null && wei > bal
                        ? "That's more HYPE than your wallet has."
                        : null;

  const make = () =>
    run(
      (w) => w({ ...goalpost, functionName: "create", args: [referee!, forfeitTo!, deadline, text.trim()], value: wei }),
      "Your goal is set. Opening it…",
    ).then((r) => {
      if (!r) return;
      const ev = parseEventLogs({ abi: goalpostAbi, logs: r.logs, eventName: "GoalCreated" })[0];
      if (ev) router.push(`/goal/${ev.args.id}`);
    });

  return (
    <div className="space-y-4">
      <div>
        <span className="label block">Your goal</span>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Run 100 km this month · Ship the beta · Post every day"
          aria-label="goal"
          className="mt-1.5 h-10 w-full border border-line bg-panel-2 px-3 text-[13.5px] outline-none focus:border-gold/60"
        />
        <p className="mt-1 text-[12px] text-muted">Be specific, so your referee knows exactly what counts. Everyone can see it.</p>
      </div>
      <div className="space-y-1.5">
        <span className="label block">Deadline</span>
        <div className="flex flex-wrap items-center gap-2">
          {G.durations.map((d) => (
            <button key={d} type="button" onClick={() => setDays(String(d))} className={chip(n === d)}>
              {d === 7 ? "1 week" : `${d} days`}
            </button>
          ))}
          <span className="flex h-6 items-center border border-line-2 focus-within:border-gold/60">
            <input
              value={days}
              onChange={(e) => setDays(e.target.value.replace(/\D/g, "").slice(0, 3))}
              inputMode="numeric"
              aria-label="days"
              className="num h-full w-12 bg-transparent px-1.5 text-right text-[11.5px] outline-none"
            />
            <span className="num pr-2 text-[10.5px] uppercase tracking-[0.1em] text-muted">days</span>
          </span>
        </div>
        <p className="num text-[12px] text-muted">{!daysOk ? `Pick ${G.minDays} to ${G.maxDays} days.` : mounted ? `Due ${dateText(deadline)}` : "\u00a0"}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <WalletField label="Referee" hint="Only they can confirm you made it. They can't take the HYPE." value={ref} set={setRef} aria="referee" />
        <WalletField label="If you miss, the HYPE goes to" hint="A friend, a rival, a cause. Not you, and not the referee." value={to} set={setTo} aria="forfeit wallet" />
      </div>
      <div>
        <span className="label block">Stake</span>
        <div className="mt-1.5 flex h-10 items-center border border-line bg-panel-2 focus-within:border-gold/60">
          <input
            value={stake}
            onChange={(e) => setStake(e.target.value.replace(/[^0-9.]/g, ""))}
            inputMode="decimal"
            placeholder="0"
            aria-label="stake"
            className="num h-full min-w-0 flex-1 bg-transparent px-3 text-[13.5px] outline-none"
          />
          <span className="num px-3 text-[12px] text-muted">HYPE</span>
        </div>
        {bal != null && <p className="num mt-1 text-[11.5px] text-muted">Wallet: {hype(bal)} HYPE</p>}
      </div>
      {!problem && (
        <div className="space-y-1 border border-line bg-panel-2 px-3 py-2.5 text-[13px] leading-relaxed text-soft">
          <p>
            <span className="text-gold">Make it:</span> once {short(referee!)} confirms (by the deadline, or up to {spanText(grace)} after), {hype(back)} HYPE comes back to you.
          </p>
          <p>
            <span className="text-red">Miss it:</span> if nobody confirms in time, {hype(back)} HYPE goes to {short(forfeitTo!)}.
          </p>
          <p className="text-[12px] text-muted">
            You can&apos;t cancel or take it out early: that&apos;s the point. You can add more. The {feeBps / 100}% fee is the same either way.
          </p>
        </div>
      )}
      <button type="button" onClick={() => void make()} disabled={!!problem || !!busy} className="btn btn-gold h-11 w-full">
        {busy ?? (wei ? `Lock ${hype(wei)} HYPE on it` : "Lock it in")}
      </button>
      {problem && !busy && <p className="text-[12px] text-muted">{problem}</p>}
      <Note msg={msg} />
    </div>
  );
}
