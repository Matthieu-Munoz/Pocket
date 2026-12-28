"use client";
// What this browser remembers of the tour and the discovery slips
// (onboarding design § Data): one record beside Home's tips, never synced.
// Where storage refuses, it lasts as long as the page.
import {
  DISCOVERY_EMPTY,
  DISCOVERY_STORAGE_KEY,
  type DiscoveryRecord,
  parseDiscovery,
} from "@pocket/shared";
import { useSyncExternalStore } from "react";

const CHANGED = "pocket:discovery";
/** _Plus tard_ at the end of the tour: the gate stays quiet until the tab closes. */
const LATER = "pocket.tour.later";

/** What storage refused to take: it stands for the record until it does. */
let refused: string | null = null;
let last: { text: string | null; record: DiscoveryRecord } = {
  text: null,
  record: DISCOVERY_EMPTY,
};

/** The record as it is now: the same object until it changes. */
export function readDiscovery(): DiscoveryRecord {
  let text = refused;
  if (text === null)
    try {
      text = window.localStorage.getItem(DISCOVERY_STORAGE_KEY);
    } catch {}
  if (text !== last.text) last = { text, record: parseDiscovery(text) };
  return last.record;
}

/** `step`: one of the shared `discovery…` functions; nothing is written when it changes nothing. */
export function changeDiscovery(
  step: (record: DiscoveryRecord) => DiscoveryRecord,
): void {
  const now = readDiscovery();
  const next = step(now);
  if (next === now) return;
  const text = JSON.stringify(next);
  try {
    window.localStorage.setItem(DISCOVERY_STORAGE_KEY, text);
    refused = null;
  } catch {
    refused = text;
  }
  window.dispatchEvent(new Event(CHANGED));
}

export function subscribeDiscovery(listener: () => void): () => void {
  const other = ({ key }: StorageEvent) => {
    // null: the whole storage was cleared.
    if (key === DISCOVERY_STORAGE_KEY || key === null) listener();
  };
  window.addEventListener(CHANGED, listener);
  window.addEventListener("storage", other);
  return () => {
    window.removeEventListener(CHANGED, listener);
    window.removeEventListener("storage", other);
  };
}

/** The record, followed. */
export const useDiscovery = (): DiscoveryRecord =>
  useSyncExternalStore(
    subscribeDiscovery,
    readDiscovery,
    () => DISCOVERY_EMPTY,
  );

let later = false;

/** Whether _Plus tard_ was said in this browser session. */
export function isTourLater(): boolean {
  if (later) return true;
  try {
    return window.sessionStorage.getItem(LATER) !== null;
  } catch {
    return false;
  }
}

export function tourLater(): void {
  later = true;
  try {
    window.sessionStorage.setItem(LATER, "1");
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

export const useTourLater = (): boolean =>
  useSyncExternalStore(subscribeDiscovery, isTourLater, () => false);
