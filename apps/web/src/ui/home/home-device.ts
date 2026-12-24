"use client";
// What only this browser knows of Home's slips (home.md § What waits): the
// tips seen, for good; _Plus tard_, until the browser's tab is opened again,
// the restart's for good.
import { type MonthKey, TIPS, type Tip } from "@pocket/shared";
import { useMemo, useSyncExternalStore } from "react";
import { useSyncStatus } from "@/ui/pocket/sync-status";

const KEYS = {
  tips: "pocket.home.tips",
  later: "pocket.home.later",
  // The first month _Plus tard_ was said for: the key the old offer used, so
  // who put it off before keeps it off.
  restart: "pocket.home.restartOffer",
} as const;
type Kept = keyof typeof KEYS;
const CHANGED = "pocket:home-device";
const MOUSE = "(hover: hover) and (pointer: fine)";

const storageOf = (kept: Kept): Storage =>
  kept === "later" ? window.sessionStorage : window.localStorage;

function read(kept: Kept): string {
  try {
    return storageOf(kept).getItem(KEYS[kept]) ?? "";
  } catch {
    return "";
  }
}

function write(kept: Kept, value: string) {
  try {
    storageOf(kept).setItem(KEYS[kept], value);
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(listener: () => void) {
  const mouse = window.matchMedia(MOUSE);
  window.addEventListener("storage", listener);
  window.addEventListener(CHANGED, listener);
  mouse.addEventListener("change", listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(CHANGED, listener);
    mouse.removeEventListener("change", listener);
  };
}

/** A kept list: its ids, one by one, with no duplicate. */
export const listOf = (kept: string): string[] => [
  ...new Set(kept.split(" ").filter(Boolean)),
];

const add = (kept: "tips" | "later", id: string) =>
  write(kept, listOf(`${read(kept)} ${id}`).join(" "));

const remove = (kept: "later", id: string) =>
  write(
    kept,
    listOf(read(kept))
      .filter((other) => other !== id)
      .join(" "),
  );

const nothing = () => "";

/** What `slipsView` takes from the device, and how to change it. */
export function useHomeDevice(month: MonthKey) {
  const tips = useSyncExternalStore(subscribe, () => read("tips"), nothing);
  const later = useSyncExternalStore(subscribe, () => read("later"), nothing);
  const restart = useSyncExternalStore(
    subscribe,
    () => read("restart"),
    nothing,
  );
  const mouse = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(MOUSE).matches,
    () => false,
  );
  // What a sync couldn't send, as the phone says it (TD-10).
  const status = useSyncStatus();
  const unsent = status.state === "failed" ? status.unsent : 0;
  const device = useMemo(() => {
    const seen = listOf(tips);
    return {
      // The web signs in again on its own page and keeps no 12 words here.
      sync: { words: false, unsent, expired: false },
      tipsSeen: TIPS.filter((tip) => seen.includes(tip)),
      mouse,
      later: [...listOf(later), ...(restart === month ? ["restart"] : [])],
    };
  }, [tips, later, restart, mouse, month, unsent]);
  return {
    device,
    tipSeen: (tip: Tip) => add("tips", tip),
    /** _Plus tard_; answers its _Annuler_. */
    putOff: (id: string, forGood: boolean): (() => void) => {
      if (forGood) {
        write("restart", month);
        return () => write("restart", "");
      }
      add("later", id);
      return () => remove("later", id);
    },
  };
}
