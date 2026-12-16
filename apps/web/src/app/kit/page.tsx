import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Gallery } from "./gallery";
import { objectsData } from "./objects-data";

export const metadata: Metadata = { title: "Kit" };

/**
 * Dev-only gallery of the web UI kit in its states. The E2E suite's
 * production build (POCKET_E2E=1, scripts/e2e.ts) keeps it: press.spec.ts and
 * shots.spec.ts check the kit.
 */
export default function KitPage() {
  if (process.env.NODE_ENV === "production" && process.env.POCKET_E2E !== "1")
    notFound();
  return <Gallery objects={objectsData()} />;
}
