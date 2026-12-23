// Step 4's boxes on the web (setup.md § Step 4; audit S10, SY-36): a group
// that holds lines can't be unticked and says why.
import {
  ApiError,
  type CommandInput,
  type CommandType,
  type IsoDate,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { commandResult } from "@/ui/plan/local-data";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { GroupsStep } from "./groups-step";

const step = vi.hoisted(() => ({
  push: vi.fn(),
  run: null as unknown,
  state: null as unknown,
  onContinue: () => {},
  onRetry: () => {},
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: step.push, replace() {}, refresh() {} }),
}));
vi.mock("@/ui/plan/local-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/ui/plan/local-data")>()),
  useRun: () => step.run,
  useStoreWriter: () => ({ run: step.run, state: step.state }),
}));
vi.mock("@/ui/system/form-feedback", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/ui/system/form-feedback")>()),
  FormError: (p: { onRetry?: () => void }) => {
    if (p.onRetry) step.onRetry = p.onRetry;
    return null;
  },
}));
vi.mock("./step-frame", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./step-frame")>()),
  StepButtons: (p: { onContinue: () => void }) => {
    step.onContinue = p.onContinue;
    return null;
  },
}));

const loyer = exampleWorld.lines.find((l) => l.id === exampleIds.lines.loyer);
if (!loyer) throw new Error("no Loyer");
const html = renderToStaticMarkup(
  <WithLocalStore>
    <GroupsStep
      today={"2026-12-10" as never}
      current={"2026-12" as never}
      rules={exampleWorld.rules}
      accounts={[]}
      pots={[]}
      groups={exampleWorld.groups}
      lines={[loyer, { ...loyer, id: "l2" as never }]}
      overrides={[]}
      defaultAccountId={null}
    />
  </WithLocalStore>,
);
const rows = html.split(`<li data-row="">`).slice(1);

describe("setup step 4's boxes", () => {
  it("the group with two lines is locked and says so; the others say nothing", () => {
    const locked = rows.filter((r) => /<input[^>]*disabled=""/.test(r));
    expect(locked).toHaveLength(1);
    expect(locked[0]).toContain("Logement");
    // Shown under the name, and read with the box.
    expect(locked[0]?.split("Utilisé par 2 lignes")).toHaveLength(3);
    for (const row of rows.filter((r) => !locked.includes(r)))
      expect(row).not.toContain("Utilisé par");
  });
});

// The groups are written, then the step's own `setup.patch` fails: Réessayer
// still holds the first press's save, with the groups from before it.
describe("setup step 4, the groups saved but not the step", () => {
  it("Réessayer goes on without creating the groups again", async () => {
    const local = new TestStore(null, "2026-12-08" as IsoDate);
    let down = true;
    step.state = () => local.state;
    step.run = async (
      command: Extract<CommandInput, { type: CommandType }>,
    ) => {
      if (command.type === "setup.patch" && down)
        throw new ApiError(0, "network", "down");
      return commandResult(local.run(command));
    };
    step.push.mockClear();
    renderToStaticMarkup(
      <WithLocalStore>
        <GroupsStep
          today={"2026-12-08" as never}
          current={"2026-12" as never}
          rules={exampleWorld.rules}
          accounts={[]}
          pots={[]}
          groups={[]}
          lines={[]}
          overrides={[]}
          defaultAccountId={null}
        />
      </WithLocalStore>,
    );
    const settled = () => new Promise((done) => setTimeout(done, 0));

    step.onContinue();
    await settled();
    const saved = local.all("group");
    expect(saved).toHaveLength(10);
    expect(step.push).not.toHaveBeenCalled();

    down = false;
    step.onRetry();
    await settled();
    expect(step.push).toHaveBeenCalledExactlyOnceWith("/setup/lines");
    expect(local.all("group").map((g) => g.id)).toEqual(saved.map((g) => g.id));
  });
});
