import type { Metadata } from "next";
import { Suspense } from "react";
import { HomeRoute } from "@/ui/home/home-route";
import { HomeSkeleton } from "@/ui/home/home-skeleton";

export const metadata: Metadata = { title: "Accueil" };

/**
 * Home (home.md): the landing page. `?month=YYYY-MM` shows another month;
 * the current month has no parameter. It reads the browser's local store.
 */
export default function HomePage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeContent searchParams={searchParams} />
    </Suspense>
  );
}

async function HomeContent({
  searchParams,
}: {
  searchParams: PageProps<"/">["searchParams"];
}) {
  const { month } = await searchParams;
  return <HomeRoute month={month} />;
}
