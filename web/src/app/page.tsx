import { Contracts } from "@/components/contracts";
import { Footer } from "@/components/footer";
import { GoalForm } from "@/components/goal-form";
import { Mine, Newest } from "@/components/goal-list";
import { Header } from "@/components/header";
import { Lookup } from "@/components/lookup";
import { Section } from "@/components/ui";

const STEPS = [
  ["Set a goal", "What you'll do and by when. Lock HYPE on it. You can't cancel or take it out early, so it counts."],
  ["Name a referee", "A friend's wallet. Only they can confirm you did it, and they can never take the HYPE."],
  ["Make it or miss it", "Confirmed: your HYPE comes back. Not confirmed in time: it goes to the wallet you picked at the start, a friend or a cause."],
] as const;

export default function Home() {
  return (
    <div id="top">
      <Header />
      <main className="mx-auto max-w-[1240px] space-y-4 px-4 pb-16 sm:px-6">
        <div className="py-8 sm:py-12">
          <span className="label !text-sea">Goals on Elysium mainnet</span>
          <h1 className="mt-3 max-w-[900px] text-[32px] font-semibold leading-[1.08] tracking-tight sm:text-[48px]">
            Put HYPE on your goal. <span className="text-gold">Make it and it comes back.</span>
          </h1>
          <p className="mt-4 max-w-[720px] text-[15px] leading-relaxed text-soft">
            Ship the app, run the miles, post every day. Lock HYPE on it, name a friend as referee, and choose who gets it if you don&apos;t follow through. Friends can
            back you to raise the stakes. Everything is on-chain, and nobody but your referee can decide it.
          </p>
        </div>
        <Section id="make" index="01" title="Set a goal">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
            <GoalForm />
            <ol className="space-y-4 self-start border border-line bg-panel-2 p-4">
              {STEPS.map(([t, d], i) => (
                <li key={t} className="flex gap-3">
                  <span className="num text-[12px] text-sea">{String(i + 1).padStart(2, "0")}</span>
                  <span>
                    <span className="block text-[14px] font-semibold text-text">{t}</span>
                    <span className="mt-1 block text-[13px] leading-relaxed text-soft">{d}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </Section>
        <Newest index="02" />
        <Mine index={["03", "04"]} />
        <Lookup index="05" />
        <Contracts index="06" />
      </main>
      <Footer />
    </div>
  );
}
