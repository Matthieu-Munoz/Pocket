import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Gallery } from "./gallery";

export const metadata: Metadata = { title: "Kit" };

/**
 * Dev-only gallery of the web UI kit in its states. The E2E suite's
 * production build (POCKET_E2E=1, scripts/e2e.ts) keeps it: press.spec.ts and
 * shots.spec.ts check the kit. `KIT` is written in by next.config.ts, so the
 * example world stays out of a real production build.
 */
export default async function KitPage() {
  if (process.env.KIT === "1") {
    const { objectsData } = await import("./objects-data");
    return <Gallery objects={objectsData()} />;
  }
  notFound();
}
