"use client";
// Where this browser keeps its discovery record, and what the first-run gate
// asks of it. The gate is on every page, so this stays small: what changes
// the record, and the shared features and slips, are in device-record.ts.
import { useSyncExternalStore } from "react";

/** The shared `DISCOVERY_STORAGE_KEY` (device-record.test holds them equal). */
export const RECORD_KEY = "pocket.discovery";
/** _Plus tard_ at the end of the tour: the gate stays quiet until the tab closes. */
export const LATER_KEY = "pocket.tour.later";
export const CHANGED = "pocket:discovery";

/** What storage refused to take, for as long as the page: it stands for it. */
export const refused: Record<string, string> = {};

const read = (storage: "localStorage" | "sessionStorage", key: string) => {
  try {
    return refused[key] ?? window[storage].getItem(key);
  } catch {
    return null;
  }
};

export const readText = () => read("localStorage", RECORD_KEY);

export function subscribeDiscovery(listener: () => void): () => void {
  const events = [CHANGED, "storage"];
  for (const name of events) window.addEventListener(name, listener);
  return () => {
    for (const name of events) window.removeEventListener(name, listener);
  };
}

/** Whether the tour was seen here, read as `parseDiscovery` reads it. */
export function isTourSeen(): boolean {
  try {
    return JSON.parse(readText() ?? "null")?.tour === true;
  } catch {
    return false;
  }
}

/** Whether _Plus tard_ was said in this browser session. */
export const isTourLater = () => read("sessionStorage", LATER_KEY) !== null;

const no = () => false;
const useKept = (now: () => boolean) =>
  useSyncExternalStore(subscribeDiscovery, now, no);

/** What the gate asks of this browser. */
export const useTourDevice = () => ({
  tour: useKept(isTourSeen),
  later: useKept(isTourLater),
});
