// A group's menu (plan.md § Groups): archiving says so with _Annuler_ when no
// dialog asked first (PL-60); a group with lines says why it stays (PL-62).
import type { Group, Line } from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

const api = vi.hoisted(() => ({
  groupsArchive: vi.fn(async () => {}),
  groupsUnarchive: vi.fn(async () => {}),
  groupsDelete: vi.fn(async () => {}),
}));
const show = vi.hoisted(() => vi.fn());
const haptic = vi.hoisted(() => vi.fn());
const dialog = vi.hoisted(() => ({ confirm: null as null | (() => void) }));
vi.mock("../system/haptics", () => ({ haptic }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("./pocket-store", () => ({ localApi: api }));
vi.mock("./useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show }) }));
vi.mock("../system/ConfirmDialog", () => ({
  ConfirmDialog: (p: { onConfirm: () => void }) => {
    dialog.confirm = p.onConfirm;
    return null;
  },
}));

const { useGroupActions } = await import("./GroupActions");
const group = { id: "g", name: "Sorties" } as unknown as Group;
const line = { id: "l", groupId: "g", archivedAt: null } as unknown as Line;

let menu: ReturnType<ReturnType<typeof useGroupActions>["groupMenu"]> = [];
function Host({ lines }: { lines: Line[] }) {
  const actions = useGroupActions(lines);
  menu = actions.groupMenu(group);
  return actions.dialog;
}

function press(lines: Line[], label: string) {
  render(<Host lines={lines} />);
  menu
    .flat()
    .find((i) => i.label === label)
    ?.onPress();
}

describe("useGroupActions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("an empty group is archived at once, with Annuler", async () => {
    press([], "Archiver le groupe");
    await vi.waitFor(() => expect(show).toHaveBeenCalled());
    const said = show.mock.calls[0]?.[0];
    expect(said).toMatchObject({
      message: "Groupe archivé",
      action: { label: "Annuler" },
    });
    said.action.onPress();
    expect(api.groupsUnarchive).toHaveBeenCalledWith({ params: { id: "g" } });
  });

  it("a group with lines asks first, and offers no undo", () => {
    press([line], "Archiver le groupe");
    expect(api.groupsArchive).not.toHaveBeenCalled();
    expect(show).not.toHaveBeenCalled();
  });

  it("Supprimer says why a group with lines stays", async () => {
    press([line], "Supprimer");
    expect(show).toHaveBeenCalledWith({
      message: "Déplace ou supprime ses lignes d’abord.",
    });
    expect(api.groupsDelete).not.toHaveBeenCalled();
    press([], "Supprimer");
    expect(api.groupsDelete).toHaveBeenCalledOnce();
  });

  // A dialog's confirming action is felt when it is done, a refusal once.
  it("only an archive its dialog confirmed is felt", async () => {
    press([], "Archiver le groupe");
    await vi.waitFor(() => expect(show).toHaveBeenCalled());
    expect(haptic).not.toHaveBeenCalled();

    const { mount, live } = await import("@/test/live-render");
    const root = await mount(<Host lines={[line]} />);
    await live(() =>
      menu
        .flat()
        .find((i) => i.label === "Archiver le groupe")
        ?.onPress(),
    );
    expect(haptic).not.toHaveBeenCalled();
    await live(() => dialog.confirm?.());
    expect(haptic.mock.calls).toEqual([["confirm"]]);
    await root.unmount();
  });

  it("what is refused rejects, once: the write, its undo, a group with lines", async () => {
    api.groupsArchive.mockRejectedValueOnce(new Error("no"));
    press([], "Archiver le groupe");
    await vi.waitFor(() => expect(show).toHaveBeenCalled());
    expect(haptic.mock.calls).toEqual([["reject"]]);

    vi.clearAllMocks();
    press([], "Archiver le groupe");
    await vi.waitFor(() => expect(show).toHaveBeenCalled());
    api.groupsUnarchive.mockRejectedValueOnce(new Error("no"));
    show.mock.calls[0]?.[0].action.onPress();
    await vi.waitFor(() => expect(show).toHaveBeenCalledTimes(2));
    expect(haptic.mock.calls).toEqual([["reject"]]);

    vi.clearAllMocks();
    press([line], "Supprimer");
    expect(haptic.mock.calls).toEqual([["reject"]]);
  });
});
