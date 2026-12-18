import type { Metadata } from "next";
import { Suspense } from "react";
import { AddSkeleton } from "@/ui/add/add-skeleton";
import { AddRoute } from "./add-route";

export const metadata: Metadata = { title: "Ajouter" };

/**
 * `/add` loaded directly (a link opened in a new tab, a reload): Add as a
 * page. A soft navigation shows it as a dialog over the current page
 * instead (`@modal/(.)add`).
 */
export default function AddPage({ searchParams }: PageProps<"/add">) {
  return (
    <Suspense fallback={<AddSkeleton />}>
      <AddRoute searchParams={searchParams} container="page" />
    </Suspense>
  );
}
