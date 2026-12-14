import { CHECKIN_COPY } from "@pocket/shared";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckInLoading } from "@/ui/checkin/checkin-loading";
import { CheckInRoute } from "@/ui/checkin/checkin-screen";

export const metadata: Metadata = { title: CHECKIN_COPY.shortTitle };

/**
 * _Le point de la semaine_ (weekly-check-in.md), `/check-in`: the week the
 * shared rule picks (last week until the end of Monday if it isn't done,
 * else this week so far), or `?week=2026-12-07`'s, from the browser's
 * store. Before setup: Home.
 */
export default function CheckInPage({ searchParams }: PageProps<"/check-in">) {
  return (
    <Suspense fallback={<CheckInLoading />}>
      <CheckInWeek searchParams={searchParams} />
    </Suspense>
  );
}

async function CheckInWeek({
  searchParams,
}: {
  searchParams: PageProps<"/check-in">["searchParams"];
}) {
  const { week } = await searchParams;
  return <CheckInRoute week={Array.isArray(week) ? week[0] : week} />;
}
