// Step 4's boxes (setup.md § Step 4; audit S10): a group that already holds
// lines can't be unchecked and says why; every other box is enabled.
import type { Group } from "@pocket/shared";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture } from "@/data/test-fixtures";
import { applyQueue } from "@/data/view";
import { render } from "@/test/native-host";
import type { SetupContextValue } from "../frame";
import { SETUP_PHASE_STEPS } from "../steps";

const setup = vi.hoisted(() => ({
  data: null as unknown,
  store: null as object | null,
  buttons: null as Record<string, unknown> | null,
  api: {} as Record<string, unknown>,
  retry: () => {},
  replace: vi.fn(),
}));

vi.mock("@/data/local-store", () => ({ useLocalStore: () => setup.store }));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({ router: { replace: setup.replace } }));
vi.mock("../../plan/pocket-store", () => ({ localApi: setup.api }));
vi.mock("../../plan/useOnline", () => ({ writeErrorMessage: () => "Erreur" }));
vi.mock("../../system/BottomBar", () => ({ BottomBar: () => null }));
vi.mock("../../system/FormError", () => ({
  FormError: (p: { onRetry?: () => void }) => {
    if (p.onRetry) setup.retry = p.onRetry;
    return null;
  },
}));
vi.mock("../../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../../system/Screen", () => ({ ScreenScrollView: () => null }));
vi.mock("../../theme", () => ({ useTheme: () => ({}) }));
vi.mock("../SetupProgress", () => ({ SetupProgress: () => null }));
vi.mock("../../pocket/GroupAvatar", () => ({ GroupAvatar: () => null }));
vi.mock("../../plan/GroupEditorSheet", () => ({
  GroupEditorSheet: () => null,
}));
vi.mock("../../system/Button", () => ({ Button: () => null }));
vi.mock("../../system/IconButton", () => ({ IconButton: () => null }));
vi.mock("../../system/Checkbox", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Checkbox: (p: Record<string, unknown>) => (
      <View testID="box" {...p} trailing={undefined} />
    ),
  };
});
vi.mock("../frame", async (importOriginal) => {
  const { View } = await import("@/test/native-host");
  const frame = await importOriginal<typeof import("../frame")>();
  return {
    // The real one: Continuer and Réessayer run the step's save through it.
    useSetupNav: frame.useSetupNav,
    SetupProvider: frame.SetupProvider,
    useSetup: frame.useSetup,
    StepLayout: (p: {
      children: ReactNode;
      bottom: ReactNode;
      errorBox: ReactNode;
    }) => (
      <View>
        {p.errorBox}
        {p.children}
        {p.bottom}
      </View>
    ),
    StepButtons: (p: Record<string, unknown>) => {
      setup.buttons = p;
      return null;
    },
  };
});

const { GroupsStep: Step } = await import("./GroupsStep");
const { SetupProvider } = await import("../frame");

const GroupsStep = () => (
  <SetupProvider
    value={
      {
        data: setup.data,
        step: "groups",
        steps: SETUP_PHASE_STEPS,
      } as unknown as SetupContextValue
    }
  >
    <Step />
  </SetupProvider>
);

describe("setup step 4's boxes (S10)", () => {
  it("a group with lines is locked and says so; one without is enabled", () => {
    const data = applyQueue(bootstrapFixture(), emptyQueue());
    const [used] = data.groups;
    if (!used) throw new Error("no group");
    const lines = data.lines
      .slice(0, 2)
      .map((l) => ({ ...l, groupId: used.id }));
    setup.data = { ...data, lines };
    const boxes = render(<GroupsStep />).nodes.filter(
      (n) => n.props.testID === "box",
    );
    const locked = boxes.filter((b) => b.props.disabled);
    expect(locked.map((b) => b.props.label)).toEqual([used.name]);
    expect(locked[0]?.props.supportingText).toBe("Utilisé par 2 lignes");
    const free = boxes.filter((b) => !b.props.disabled);
    expect(free.length).toBeGreaterThan(0);
    for (const b of free) expect(b.props.supportingText).toBeUndefined();
  });
});

// SY-39: what is changed here waits for Continuer; Back doesn't lose it.
describe("setup step 4 left before Continuer", () => {
  const boxes = () =>
    render(<GroupsStep />).nodes.filter((n) => n.props.testID === "box");
  const press = (label: string, on: boolean) => {
    const box = boxes().find((n) => n.props.label === label);
    if (!box) throw new Error(`no ${label}`);
    (box.props.onChange as (on: boolean) => void)(on);
  };

  it("keeps the ticks for this store only", () => {
    const data = applyQueue(bootstrapFixture(), emptyQueue());
    setup.data = { ...data, lines: [] };
    setup.store = {};
    const name = data.groups[0]?.name ?? "";
    const shown = () => boxes().find((n) => n.props.label === name)?.props;
    expect(shown()?.checked).toBe(true);
    press(name, false);
    // Another visit of the step.
    expect(shown()?.checked).toBe(false);
    setup.store = {};
    expect(shown()?.checked).toBe(true);
  });

  it("with nothing ticked, Continuer says what is missing (SY-38)", () => {
    const data = applyQueue(bootstrapFixture(), emptyQueue());
    setup.data = { ...data, lines: [] };
    setup.store = {};
    boxes();
    expect(setup.buttons?.missing).toBeNull();
    for (const g of boxes().filter((n) => n.props.checked))
      press(g.props.label as string, false);
    boxes();
    expect(setup.buttons?.missing).toBe("Coche ceux qui te servent.");
  });
});

// The groups are written, then the step's own `setup.patch` fails: Réessayer
// still holds the first press's save, with the groups from before it.
describe("setup step 4, the groups saved but not the step", () => {
  it("Réessayer goes on without creating the groups again", async () => {
    const groups: Group[] = [];
    let down = true;
    Object.assign(setup.api, {
      groupsList: async () => ({ groups: [...groups] }),
      groupsCreate: async ({ body }: { body: Group }) => {
        groups.push(body);
        return body;
      },
      setupPatch: async () => {
        if (down) throw new Error("down");
      },
    });
    const data = applyQueue(bootstrapFixture(), emptyQueue());
    setup.data = { ...data, groups: [], lines: [] };
    setup.store = {};
    const boxes = () =>
      render(<GroupsStep />).nodes.filter((n) => n.props.testID === "box");
    const settled = () => new Promise((done) => setTimeout(done, 0));
    boxes();

    const { onContinue } = setup.buttons as { onContinue: () => void };
    onContinue();
    await settled();
    const saved = groups.map((g) => g.id);
    expect(saved).toHaveLength(10);
    expect(setup.replace).not.toHaveBeenCalled();

    down = false;
    setup.retry();
    await settled();
    expect(setup.replace).toHaveBeenCalledExactlyOnceWith("/setup/lines");
    expect(groups.map((g) => g.id)).toEqual(saved);

    // Gone on: nothing is waiting any more, the step shows what is stored.
    setup.data = { ...data, groups: groups.slice(0, 1), lines: [] };
    const ticked = boxes().filter((b) => b.props.checked);
    expect(ticked.map((b) => b.props.label)).toEqual([groups[0]?.name]);
  });
});
