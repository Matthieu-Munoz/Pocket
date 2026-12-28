// A setup an older app left at _Poches_ or _Groupes_ reopens at the plan
// (onboarding design § Setup), from Home and from the old addresses.
import type { IsoDate, SetupStep } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { expect, it } from "vitest";
import { homeData } from "@/ui/home/home-data";

const at = (setupStep: SetupStep) => {
  const world = structuredClone(exampleWorld) as typeof exampleWorld & {
    settings: { setupStep: SetupStep | null; setupDoneAt: string | null };
  };
  Object.assign(world.settings, { setupStep, setupDoneAt: null });
  return homeData(stateFromWorld(world), { today: "2026-12-10" as IsoDate });
};

it.each([
  ["start-day", "/setup/start-day"],
  ["accounts", "/setup/accounts"],
  ["pots", "/setup/lines"],
  ["groups", "/setup/lines"],
  ["lines", "/setup/lines"],
  ["already", "/setup/already"],
] as const)("Home resumes a setup stored at %s on %s", (step, href) => {
  expect(at(step)).toMatchObject({ kind: "setup", href });
});

it.each(["pots", "groups"])("/setup/%s goes to the plan", async (step) => {
  const { default: Page } = (await import(`./${step}/page.tsx`)) as {
    default: () => never;
  };
  expect(Page).toThrow(
    expect.objectContaining({
      digest: expect.stringContaining("/setup/lines"),
    }),
  );
});
