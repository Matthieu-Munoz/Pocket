import type { Metadata } from "next";
import { Suspense } from "react";
import { HomeBeforeSetup, HomeScreen } from "@/ui/home/home-screen";
import { loadHome } from "@/ui/home/load-home";

export const metadata: Metadata = { title: "Accueil" };

/**
 * Home (home.md): the landing page. `?month=YYYY-MM` shows another month;
 * the current month has no parameter.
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
  const params = await searchParams;
  const data = await loadHome(params.month);
  if (data.kind === "setup") {
    return <HomeBeforeSetup resume={data.resume} href={data.href} />;
  }
  return <HomeScreen data={data} />;
}

/** Loading (home.md § States): the hero card's shape and rows as blocks. */
function HomeSkeleton() {
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:px-8">
      <div
        aria-hidden
        data-skeleton=""
        className="flex flex-col gap-8 pt-6 medium:pt-10"
      >
        <div className="h-10 w-56 rounded-small bg-surface-container-high" />
        <div className="h-56 rounded-large bg-surface-container-high" />
        <div className="flex flex-col gap-4">
          <div className="h-6 w-48 rounded-small bg-surface-container-high" />
          {[0, 1, 2].map((l) => (
            <div key={l} className="flex items-center gap-4">
              <div className="size-avatar rounded-full bg-surface-container-high" />
              <div className="h-4 flex-1 rounded-small bg-surface-container-high" />
            </div>
          ))}
        </div>
      </div>
      <p className="sr-only" role="status">
        Chargement…
      </p>
    </div>
  );
}
