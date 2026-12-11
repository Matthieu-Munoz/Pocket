// A coming month row opens that month's plan, line by line: Home's
// future-month view (ahead.md § Interactions). Home keeps its month as its
// own state (it isn't the month Activity and Plan share), so the row leaves
// a one-time request that Home takes when it sees it (`useRequestedMonth`).
import type { MonthKey } from "@pocket/shared";
import { router } from "expo-router";
import { useEffect } from "react";
import { sessionStore, useSessionStore } from "../session-store";

/** The month a coming month row asked Home to show; null once taken. */
export const requestedMonth = sessionStore<MonthKey | null>(null);

export function openComingMonth(month: MonthKey): void {
  requestedMonth.set(month);
  router.navigate("/");
}

/**
 * _Voir la projection_ on a pot or loan detail: Plan's _À venir_ list, where
 * the pot's or loan's milestones are chips (ahead.md § Entry points).
 */
export function openProjection(): void {
  router.navigate({ pathname: "/plan", params: { view: "ahead" } });
}

/** Hands the pending request to `onOpen` once, then clears it. */
export function takeRequestedMonth(onOpen: (month: MonthKey) => void): void {
  const month = requestedMonth.get();
  if (month === null) return;
  requestedMonth.set(null);
  onOpen(month);
}

/** Home: shows the month a coming month row asked for. */
export function useRequestedMonth(onOpen: (month: MonthKey) => void): void {
  const [month] = useSessionStore(requestedMonth);
  useEffect(() => {
    if (month !== null) takeRequestedMonth(onOpen);
  }, [month, onOpen]);
}
