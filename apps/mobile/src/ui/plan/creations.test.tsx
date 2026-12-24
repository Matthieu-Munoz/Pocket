// A group made from a form's picker comes back chosen (PL-31, PL-44, PL-46).
import type { IsoDate } from "@pocket/shared";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { type WorldStore, worldStore } from "../home/test-store";

const at = vi.hoisted(() => ({
  world: null as WorldStore | null,
  focused: true,
  went: [] as unknown[],
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({
  router: { push: (to: unknown) => at.went.push(to) },
  useIsFocused: () => at.focused,
}));
vi.mock("@/data/local-store/device", () => ({
  localController: () => at.world?.controller,
}));
const { useCreations } = await import("./creations");
const { localApi } = await import("./pocket-store");

let creations: ReturnType<typeof useCreations>;
function Host() {
  creations = useCreations();
  return null;
}
const settled = () => live(() => new Promise((done) => setTimeout(done, 0)));

it("chooses what was made in the editor it opened, and nothing when it was cancelled", async () => {
  at.world = await worldStore("2026-12-10" as IsoDate);
  const root = await mount(<Host />);
  const chosen: string[] = [];
  const visit = async (make: () => Promise<unknown>) => {
    await live(() => creations.group((id) => chosen.push(id)));
    await settled();
    at.focused = false;
    await root.rerender(<Host />);
    await live(async () => {
      await make();
    });
    at.focused = true;
    await root.rerender(<Host />);
    await settled();
  };
  await visit(async () => {});
  expect(at.went).toEqual([
    { pathname: "/plan/group/[id]", params: { id: "new" } },
  ]);
  expect(chosen).toEqual([]);
  let made = "";
  await visit(async () => {
    const group = await localApi.groupsCreate({
      body: { name: "Vacances", icon: "flight", color: "ciel" },
    });
    made = group.id;
  });
  expect(chosen).toEqual([made]);
  // Asked once: the next return chooses nothing.
  at.focused = false;
  await root.rerender(<Host />);
  at.focused = true;
  await root.rerender(<Host />);
  await settled();
  expect(chosen).toHaveLength(1);
  await root.unmount();
});
