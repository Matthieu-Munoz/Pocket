import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Gallery } from "./gallery";

export const metadata: Metadata = { title: "Kit" };

/** Dev-only gallery of the web UI kit in its states. */
export default function KitPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Gallery />;
}
