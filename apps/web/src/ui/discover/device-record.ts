"use client";
// What this browser remembers of the tour and the discovery slips
// (onboarding design § Data): one record beside Home's tips, never synced.
import {
  DISCOVERY_EMPTY,
  type DiscoveryRecord,
  parseDiscovery,
} from "@pocket/shared";
import { useSyncExternalStore } from "react";
import {
  CHANGED,
  LATER_KEY,
  RECORD_KEY,
  readText,
  refused,
  subscribeDiscovery,
} from "./device-store";

function write(
  storage: "localStorage" | "sessionStorage",
  key: string,
  text: string,
) {
  try {
    window[storage].setItem(key, text);
    delete refused[key];
  } catch {
    refused[key] = text;
  }
  window.dispatchEvent(new Event(CHANGED));
}

let last: { text: string | null; record: DiscoveryRecord } = {
  text: null,
  record: DISCOVERY_EMPTY,
};

/** The record as it is now: the same object until it changes. */
export function readDiscovery(): DiscoveryRecord {
  const text = readText();
  if (text !== last.text) last = { text, record: parseDiscovery(text) };
  return last.record;
}

/** `step`: one of the shared `discovery…` functions; nothing is written when it changes nothing. */
export function changeDiscovery(
  step: (record: DiscoveryRecord) => DiscoveryRecord,
): void {
  const now = readDiscovery();
  const next = step(now);
  if (next !== now) write("localStorage", RECORD_KEY, JSON.stringify(next));
}

/** The record, followed. */
export const useDiscovery = (): DiscoveryRecord =>
  useSyncExternalStore(
    subscribeDiscovery,
    readDiscovery,
    () => DISCOVERY_EMPTY,
  );

/** _Plus tard_: the gate leaves the app open until the tab closes. */
export const tourLater = () => write("sessionStorage", LATER_KEY, "1");
