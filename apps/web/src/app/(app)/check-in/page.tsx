import { CHECKIN_COPY } from "@pocket/shared";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CheckInLoading } from "@/ui/checkin/checkin-loading";
import { CheckInScreen } from "@/ui/checkin/checkin-screen";
import { loadCheckIn } from "@/ui/checkin/load-checkin";

export const metadata: Metadata = { title: CHECKIN_COPY.shortTitle };

/**
 * _Le point de la semaine_ (weekly-check-in.md), `/check-in`: the week the
 * shared rule picks (last week until the end of Monday if it isn't done,
 * else this week so far), or `?week=2026-12-07`'s. Before setup: Home.
 */
export default function CheckInRoute({ searchParams }: PageProps<"/check-in">) {
  return (
    <Suspense fallback={<CheckInLoading />}>
      <CheckInContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CheckInContent({
  searchParams,
}: {
  searchParams: PageProps<"/check-in">["searchParams"];
}) {
  const data = await loadCheckIn((await searchParams).week);
  if (data.kind === "setup") redirect("/");
  return <CheckInScreen data={data} />;
}
