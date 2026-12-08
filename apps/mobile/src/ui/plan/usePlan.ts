// Loads the stored plan for the Plan tab, and again each time the tab comes
// back into focus (the web may have changed it). A refresh keeps the plan on
// screen; only the first load shows the skeleton. _Réessayer_ keeps the error
// on screen with its button loading; a second failure shows the same message
// (patterns § Errors).
import {
  ApiError,
  ERROR_MESSAGES,
  type IsoDate,
  POCKET_TIME_ZONE,
  todayIn,
} from "@pocket/shared";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { api } from "@/data/api";
import { loadPlanSource, type PlanSource } from "./plan-data";

export type PlanState =
  | { status: "loading" }
  | { status: "error"; message: string; retrying: boolean }
  /** `today` is read when the plan arrives (Europe/Paris), for the current month. */
  | { status: "ready"; source: PlanSource; today: IsoDate };

export function usePlan(): { state: PlanState; retry: () => void } {
  const [state, setState] = useState<PlanState>({ status: "loading" });
  const request = useRef(0);

  const load = useCallback((retrying: boolean) => {
    const id = ++request.current;
    if (retrying)
      setState((current) =>
        current.status === "error" ? { ...current, retrying: true } : current,
      );
    loadPlanSource(api).then(
      (source) => {
        if (id !== request.current) return;
        const today = todayIn(POCKET_TIME_ZONE, new Date());
        setState({ status: "ready", source, today });
      },
      (error: unknown) => {
        if (id !== request.current) return;
        const message =
          error instanceof ApiError ? error.message : ERROR_MESSAGES.network;
        // A failed refresh keeps the plan already shown.
        setState((current) =>
          current.status === "ready"
            ? current
            : { status: "error", message, retrying: false },
        );
      },
    );
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(false);
      return () => {
        request.current++; // ignore answers that land after leaving the tab
      };
    }, [load]),
  );

  return { state, retry: useCallback(() => load(true), [load]) };
}
