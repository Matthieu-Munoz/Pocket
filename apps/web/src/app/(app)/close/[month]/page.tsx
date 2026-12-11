import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { closeTitle } from "@/ui/close/close-copy";
import { CloseLoading } from "@/ui/close/close-loading";
import {
  CloseBlocked,
  ClosedSummary,
  CloseScreen,
  closeFirstProps,
} from "@/ui/close/close-screen";
import { loadClose } from "@/ui/close/load-close";

export const metadata: Metadata = { title: "Clôture" };

// The month is request data, and the shell above reads the path (its
// navigation): the page renders per request (no static shell).
export const instant = false;

/**
 * The month close (month-close.md), `/close/2026-11`: the steps of a past
 * month not closed, or the read-only summary of a closed one. Today's
 * month (or a later one) says when it ends; a month before the first is a
 * 404.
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
  const data = await loadClose((await params).month);
  switch (data.kind) {
    case "notFound":
      notFound();
      break;
    case "notOver":
      return <CloseBlocked title={closeTitle(data.month)} text={data.text} />;
    case "closeFirst":
      return <CloseBlocked {...closeFirstProps(data.month, data.first)} />;
    case "open":
      return <CloseScreen data={data} />;
    case "closed":
      return <ClosedSummary data={data} />;
  }
}
