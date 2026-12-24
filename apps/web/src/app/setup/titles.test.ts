// Each step's page has its question for a title (SY-70), read from the page.
import { expect, it, vi } from "vitest";
import { SETUP_PHASE_STEPS, STEP_TITLES } from "./setup-steps";

vi.mock("./setup-step", () => ({ SetupStepPage: () => null }));

it.each(SETUP_PHASE_STEPS)("%s is titled by its own question", async (step) => {
  const page = (await import(`./${step}/page.tsx`)) as {
    metadata: { title: string };
  };
  expect(page.metadata.title).toBe(STEP_TITLES[step]);
});
