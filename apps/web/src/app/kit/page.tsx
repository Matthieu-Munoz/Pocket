import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmojiReady } from "@/ui/emoji/emoji-ready";
import { Gallery } from "./gallery";

export const metadata: Metadata = { title: "Kit" };

/**
 * Dev-only gallery of the web UI kit in its states. The E2E suite's
 * production build (POCKET_E2E=1, scripts/e2e.ts) keeps it: press.spec.ts and
 * shots.spec.ts check the kit.
 */
export default async function KitPage() {
  if (process.env.NODE_ENV !== "production" || process.env.POCKET_KIT === "1") {
    const { objectsData } = await import("./objects-data");
    return (
      <>
        <EmojiReady />
        <Gallery objects={objectsData()} />
      </>
    );
  }
  notFound();
}
