// _Noté deux fois ?_ as the lock has it (activite `index.html:514`, audit
// RA-06): each entry's name over _à 09:40, sur le téléphone_ (Pocket's own
// time, Paris), its amount at the end, then two buttons: _Supprimer le
// deuxième_ (primary) and _Garder les deux_. No _Supprimer le premier_.
import {
  type ActivityDuplicate,
  duplicateMeta,
  formatMoney,
  ACTIVITY_COPY as SHARED,
  type Transaction,
} from "@pocket/shared";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { bootstrapFixture } from "@/data/test-fixtures";
import { render } from "@/test/native-host";

type ButtonProps = { label: string; variant: string; onPress: () => void };
const seen = vi.hoisted(() => ({
  buttons: [] as ButtonProps[],
  title: "",
  closed: 0,
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/Button", () => ({
  Button: (p: ButtonProps) => {
    seen.buttons.push(p);
    return null;
  },
}));
const opened = vi.hoisted(() => [] as string[]);
vi.mock("./routes", () => ({
  openTransaction: (id: string) => opened.push(id),
}));
vi.mock("../system/InfoSheet", () => ({
  InfoSheet: (p: {
    title: string;
    children: (close: (then?: () => void) => void) => ReactNode;
  }) => {
    seen.title = p.title;
    return (
      <>
        {p.children((then) => {
          seen.closed++;
          then?.();
        })}
      </>
    );
  },
}));

const { DuplicateSheet } = await import("./DuplicateSheet");
const { searchContext } = await import("./filters");

const data = bootstrapFixture();
const first = data.transactions.find(
  (t) => t.type === "expense" && t.description,
) as Transaction;
const second = {
  ...first,
  id: `${first.id.slice(0, -1)}f`,
  createdAt: "2026-12-08T08:40:00.000Z",
} as Transaction;
const pair: ActivityDuplicate = {
  key: "k",
  first,
  second,
  firstDevice: "le téléphone",
  secondDevice: "l’ordinateur",
} as ActivityDuplicate;
const ctx = searchContext(
  { ...data, delivery: {} } as never,
  "2026-12-10" as never,
);

describe("DuplicateSheet", () => {
  it("lists both as the lock does and offers two buttons, the second deleted", () => {
    seen.buttons = [];
    const removed: Transaction[] = [];
    const kept: string[] = [];
    const tree = render(
      <DuplicateSheet
        pair={pair}
        ctx={ctx}
        onClose={() => {}}
        onRemove={(t) => removed.push(t)}
        onKeep={(key) => kept.push(key)}
      />,
    );
    expect(seen.title).toBe(SHARED.duplicate.title);
    expect(
      tree.text(duplicateMeta(second.createdAt, "l’ordinateur")),
    ).toBeTruthy();
    expect(
      tree.text(duplicateMeta(first.createdAt, "le téléphone")),
    ).toBeTruthy();
    expect(
      tree.nodes.filter(
        (n) =>
          n.type === "Text" &&
          n.text === formatMoney(first.amount, { centsMode: "always" }),
      ),
    ).toHaveLength(2);
    expect(seen.buttons.map((b) => [b.label, b.variant])).toEqual([
      [SHARED.duplicate.removeSecond, "primary"],
      [SHARED.duplicate.keepBoth, "text"],
    ]);
    // Each opens its operation (LG-56).
    for (const n of tree.nodes)
      if (n.props.accessibilityRole === "button")
        (n.props.onPress as () => void)();
    expect(opened).toEqual([first.id, second.id]);
    seen.buttons[0]?.onPress();
    expect(removed).toEqual([second]);
    seen.buttons[1]?.onPress();
    expect(kept).toEqual(["k"]);
  });
});
