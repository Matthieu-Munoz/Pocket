"use client";
import { useEffect, useState } from "react";
import { useSnackbar } from "@/ui/system/snackbar";

/** A module kept once fetched; a failed fetch is tried again by the next. */
export type Late<T> = { readonly now: T | null; fetch: () => Promise<T> };

export function late<T>(load: () => Promise<T>): Late<T> {
  let now: T | null = null;
  let loading: Promise<T> | null = null;
  return {
    get now() {
      return now;
    },
    fetch() {
      loading ??= load().then(
        (module) => {
          now = module;
          return module;
        },
        (error) => {
          loading = null;
          throw error;
        },
      );
      return loading;
    },
  };
}

/** What a dialog opened by a press needs; not with Plan's first paint. */
export const moveSheet = late(() => import("./move-sheet"));
export const placeDialog = late(() => import("./place-dialog"));

/** Ahead of the press: a menu or a form that leads to one is open. */
export const warmDialogs = () => {
  for (const dialog of [moveSheet, placeDialog])
    void dialog.fetch().catch(() => {});
};

/**
 * The dialog's module once `ask` wants it, null until then. It couldn't be
 * fetched: said with _Réessayer_, and the next ask tries again too.
 */
export function useLate<T>(dialog: Late<T>, ask: unknown): T | null {
  const snackbar = useSnackbar();
  const [, draw] = useState(0);
  useEffect(() => {
    if (!ask || dialog.now) return;
    let live = true;
    const fetch = (): void =>
      void dialog.fetch().then(
        () => live && draw((n) => n + 1),
        () =>
          live &&
          snackbar.show("Impossible de charger cette partie.", {
            label: "Réessayer",
            onAction: fetch,
          }),
      );
    fetch();
    return () => {
      live = false;
    };
  }, [ask, dialog, snackbar]);
  return dialog.now;
}
