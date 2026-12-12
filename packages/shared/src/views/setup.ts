// Setup's data from the local state: setup's pages read Plan's stored world
// (`loadPlanData`) and where setup stands. Pure.
import type { IsoDate } from "../domain/primitives";
import type { SetupStep } from "../domain/settings";
import type { LocalState } from "../local/types";
import { type PlanData, planData } from "./plan";

export type SetupBundle = PlanData & {
  /** The step to resume, and whether setup is done. */
  setup: { step: SetupStep | null; done: boolean };
};

export function setupBundle(
  state: LocalState,
  { today }: { today: IsoDate },
): SetupBundle {
  const data = planData(state, today);
  return {
    ...data,
    setup: {
      step: data.settings.setupStep,
      done: data.settings.setupDoneAt !== null,
    },
  };
}
