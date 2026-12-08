import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Footer } from "@/components/footer";
import { GoalView } from "@/components/goal-view";
import { Header } from "@/components/header";
import { SITE } from "@/config/site";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `Goal #${id} · ${SITE.brand.name}` };
}

export default async function GoalPage({ params }: Props) {
  const { id } = await params;
  if (!/^\d{1,12}$/.test(id)) notFound();
  return (
    <div>
      <Header />
      <main className="mx-auto max-w-[1240px] px-4 py-6 pb-16 sm:px-6">
        <GoalView id={BigInt(id)} />
      </main>
      <Footer />
    </div>
  );
}
