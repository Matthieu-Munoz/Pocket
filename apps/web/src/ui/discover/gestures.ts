"use client";
// What was done here, kept in this browser's record the moment it happens
// (onboarding design § One slip, on its own screen): a gesture made before
// its slip was ever shown keeps that slip away. Fetched by `tried.ts`.
import {
  type DiscoveryKey,
  discoveryPlanVisit,
  discoveryTried,
  type TriedKey,
} from "@pocket/shared";
import { landOwnChange } from "@/ui/pocket/own-change";
import { changeDiscovery, readDiscovery } from "./device-record";

/** The slips a gesture puts away: the pocket glides up for them. */
const SLIPS: readonly (TriedKey & DiscoveryKey)[] = [
  "colour",
  "month",
  "day",
  "project",
  "compare",
];

export function keepTried(...keys: readonly TriedKey[]): void {
  const now = readDiscovery();
  const next = discoveryTried(now, ...keys);
  if (next === now) return;
  if (SLIPS.some((key) => keys.includes(key))) landOwnChange();
  changeDiscovery(() => next);
}

/** The same for what is still under the finger: the pocket moves once it lifts. */
export function keepTriedAfterPress(...keys: readonly TriedKey[]): void {
  if (!document.querySelector(":active")) {
    keepTried(...keys);
    return;
  }
  window.addEventListener("pointerup", () => keepTried(...keys), {
    once: true,
  });
}

/** Plan came on the screen, setup done. */
export const keepPlanVisit = (): void => changeDiscovery(discoveryPlanVisit);
