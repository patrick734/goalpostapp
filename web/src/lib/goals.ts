"use client";

import { formatEther, type Address } from "viem";
import { useReadContract, useReadContracts } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { elyResolverAbi } from "./abis";
import { goalpost, ZERO } from "./coins";

export const DAY = 86_400;

export type Goal = {
  id: bigint;
  owner: Address;
  referee: Address;
  forfeitTo: Address;
  createdAt: number;
  deadline: number;
  settledAt: number;
  status: number; // 0 open, 1 done, 2 failed
  feeBps: number;
  stake: bigint;
  backed: bigint;
  text: string;
  proof: string;
  backers: { wallet: Address; amount: bigint; paid: boolean }[];
  ownerPaid: boolean;
  forfeitPaid: boolean;
};

type RawView = {
  id: bigint;
  goal: {
    owner: Address;
    referee: Address;
    forfeitTo: Address;
    createdAt: number;
    deadline: number;
    settledAt: number;
    status: number;
    feeBps: number;
    stake: bigint;
    backed: bigint;
    text: string;
    proof: string;
  };
  backers: readonly Address[];
  amounts: readonly bigint[];
  backerPaid: readonly boolean[];
  ownerPaid: boolean;
  forfeitPaid: boolean;
};

export const toGoal = (r: RawView): Goal => ({
  ...r.goal,
  id: r.id,
  createdAt: Number(r.goal.createdAt),
  deadline: Number(r.goal.deadline),
  settledAt: Number(r.goal.settledAt),
  status: Number(r.goal.status),
  feeBps: Number(r.goal.feeBps),
  backers: r.backers.map((wallet, i) => ({ wallet, amount: r.amounts[i], paid: r.backerPaid[i] })),
  ownerPaid: r.ownerPaid,
  forfeitPaid: r.forfeitPaid,
});

/**
 * Where a goal stands: running (before the deadline), grace (past it, the referee can still confirm), due (nobody
 * confirmed in time: anyone can send it to the forfeit wallet), done or missed.
 */
export type Phase = "running" | "grace" | "due" | "done" | "missed";
export function phaseOf(g: Goal, now: number, grace: number): Phase {
  if (g.status === 1) return "done";
  if (g.status === 2) return "missed";
  if (now < g.deadline) return "running";
  return now <= g.deadline + grace ? "grace" : "due";
}

export const PHASE: Record<Phase, { label: string; cls: string }> = {
  running: { label: "Running", cls: "border-sea/50 text-sea" },
  grace: { label: "Waiting on the referee", cls: "border-amber/50 text-amber" },
  due: { label: "Missed: ready to send", cls: "border-red/50 text-red" },
  done: { label: "Made it", cls: "border-gold/60 text-gold" },
  missed: { label: "Missed", cls: "border-red/50 text-red" },
};

export const pot = (g: Goal) => g.stake + g.backed;

export const hype = (v: bigint) => {
  const x = Number(formatEther(v));
  return x.toLocaleString("en-US", { maximumFractionDigits: x >= 100 ? 2 : x >= 1 ? 4 : 6 });
};

/** "3 months", "12 days", "5 hours": a span in plain words. */
export function spanText(seconds: number) {
  const s = Math.max(0, seconds);
  if (s >= 365 * DAY) return `${(s / (365 * DAY)).toLocaleString("en-US", { maximumFractionDigits: 1 })} years`;
  if (s >= 60 * DAY) return `${(s / (30 * DAY)).toLocaleString("en-US", { maximumFractionDigits: 1 })} months`;
  if (s >= 2 * DAY) return `${Math.floor(s / DAY)} days`;
  if (s >= 2 * 3600) return `${Math.floor(s / 3600)} hours`;
  return `${Math.max(1, Math.floor(s / 60))} minutes`;
}

/** The referee's window after the deadline, from the contract (3 days). */
export function useGrace() {
  const q = useReadContract({ ...goalpost, functionName: "GRACE", query: { enabled: IS_LIVE, staleTime: Infinity } });
  return Number((q.data as bigint | undefined) ?? BigInt(3 * DAY));
}

export function useGoals(ids: readonly bigint[]) {
  const q = useReadContract({ ...goalpost, functionName: "getGoals", args: [ids], query: { enabled: IS_LIVE && ids.length > 0, refetchInterval: 15_000 } });
  const list = ((q.data as readonly RawView[] | undefined) ?? []).map(toGoal);
  return { list, loading: q.isLoading && ids.length > 0 };
}

/** A wallet's goals, the goals it referees, the ones that would pay it if missed, and the ones it backs (newest first). */
export function useWalletIds(wallet?: Address) {
  const fns = ["goalsOf", "refereeing", "forfeitsTo", "backedBy"] as const;
  const q = useReadContracts({
    contracts: [
      ...fns.map((functionName) => ({ ...goalpost, functionName, args: [wallet ?? ZERO] as const })),
      { ...goalpost, functionName: "doneCount", args: [wallet ?? ZERO] },
      { ...goalpost, functionName: "failedCount", args: [wallet ?? ZERO] },
    ],
    query: { enabled: IS_LIVE && !!wallet, refetchInterval: 15_000 },
  });
  const ids = (i: number) => ((q.data?.[i]?.result as readonly bigint[] | undefined) ?? []).slice().reverse();
  return {
    own: ids(0),
    refereeing: ids(1),
    forfeits: ids(2),
    backing: ids(3),
    done: Number((q.data?.[4]?.result as bigint | undefined) ?? 0n),
    missed: Number((q.data?.[5]?.result as bigint | undefined) ?? 0n),
    loading: q.isLoading,
  };
}

/** A wallet typed as 0x… or as name.ely (looked up on ElyNames). */
export function useWalletInput(text: string): { address?: Address; looking: boolean; unknown: boolean } {
  const t = text.trim();
  const hex = /^0x[0-9a-fA-F]{40}$/.test(t) ? (t as Address) : undefined;
  const label = !hex && /^[a-z0-9-]+\.ely$/i.test(t) ? t.slice(0, -4).toLowerCase() : undefined;
  const q = useReadContract({
    address: SITE.elyNames.resolver,
    abi: elyResolverAbi,
    functionName: "resolve",
    args: [label ?? ""],
    chainId: ELYSIUM.id,
    query: { enabled: !!label, staleTime: 60_000 },
  });
  const resolved = q.data as Address | undefined;
  if (hex) return { address: hex, looking: false, unknown: false };
  if (!label) return { looking: false, unknown: !!t };
  if (q.isLoading) return { looking: true, unknown: false };
  return resolved && resolved !== ZERO ? { address: resolved, looking: false, unknown: false } : { looking: false, unknown: true };
}

export const textBytes = (s: string) => new TextEncoder().encode(s).length;

/** A link that's safe to open: http(s) only. */
export const safeLink = (u: string) => (/^https?:\/\/[^\s"'<>]+$/i.test(u.trim()) ? u.trim() : null);

export const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
