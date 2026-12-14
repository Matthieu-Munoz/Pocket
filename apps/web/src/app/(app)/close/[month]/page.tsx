import { monthKeySchema } from "@pocket/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CloseLoading } from "@/ui/close/close-loading";
import { CloseRoute } from "@/ui/close/close-screen";

export const metadata: Metadata = { title: "Clôture" };

// The month is request data, and the shell above reads the path (its
// navigation): the page renders per request (no static shell).
export const instant = false;

/**
 * The month close (month-close.md), `/close/2026-11`: the steps of a past
 * month not closed, or the read-only summary of a closed one, from the
 * browser's store. Today's month (or a later one) says when it ends; a month
 * before the first, or no month at all, is a 404.
 */
export default function ClosePageRoute({
  params,
}: PageProps<"/close/[month]">) {
  return (
    <Suspense fallback={<CloseLoading />}>
      <CloseContent params={params} />
    </Suspense>
  );
}

async function CloseContent({
  params,
}: {
  params: PageProps<"/close/[month]">["params"];
}) {
  const month = monthKeySchema.safeParse((await params).month);
  if (!month.success) notFound();
  return <CloseRoute month={month.data} />;
}
