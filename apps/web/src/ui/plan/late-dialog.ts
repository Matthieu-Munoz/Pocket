"use client";
import { useEffect, useRef, useState } from "react";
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
 * fetched: the ask is dropped and said with _Réessayer_, which asks `again`.
 * Leaving `where` it was asked (the line, the screen) drops it too, so it
 * never opens by itself over something else.
 */
export function useLate<T, A extends object>(
  dialog: Late<T>,
  {
    ask,
    setAsk,
    where,
    again,
  }: {
    ask: A | null;
    setAsk: (change: (now: A | null) => A | null) => void;
    where: string;
    again: (ask: A) => void;
  },
): T | null {
  const snackbar = useSnackbar();
  const [, draw] = useState(0);
  const latest = useRef(again);
  /** Where the screen is now; null once it is left. */
  const here = useRef<string | null>(null);
  useEffect(() => {
    latest.current = again;
  });
  useEffect(() => {
    here.current = where;
    return () => {
      here.current = null;
    };
  }, [where]);
  useEffect(() => {
    if (!ask || dialog.now) return;
    let open = false;
    let live = true;
    const drop = () => setAsk((now) => (now === ask ? null : now));
    dialog.fetch().then(
      () => {
        if (!live) return;
        open = true;
        draw((n) => n + 1);
      },
      () => {
        if (!live) return;
        drop();
        snackbar.show("Impossible de charger cette partie.", {
          label: "Réessayer",
          onAction: () => {
            if (here.current === where) latest.current(ask);
          },
        });
      },
    );
    return () => {
      live = false;
      if (!open) drop();
    };
  }, [ask, setAsk, where, dialog, snackbar]);
  return dialog.now;
}
