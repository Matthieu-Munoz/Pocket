import type { Metadata } from "next";
import { Suspense } from "react";
import { HomeQuery } from "@/ui/home/home-route";
import { HomeSkeleton } from "@/ui/home/home-skeleton";

export const metadata: Metadata = { title: "Accueil" };

/**
 * Home (home.md): the landing page. `?month=YYYY-MM` shows another month;
 * the current month has no parameter. It reads the browser's local store.
 */
export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeQuery />
    </Suspense>
  );
}
