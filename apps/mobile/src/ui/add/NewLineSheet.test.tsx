// The line made over an operation (LG-17, LG-60): the plan's fields filled
// from the operation, one `line.create` whatever is pressed, and the line
// handed back once the sheet is gone.
import {
  type Cents,
  type MonthKey,
  type NewLineStart,
  UNDATED_COPY,
} from "@pocket/shared";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bootstrapFixture, ids } from "@/data/test-fixtures";
import type { LocalData } from "@/data/view";
import { live, mount } from "@/test/live-render";

type Props = Record<string, unknown>;
const seen = vi.hoisted(() => ({
  sheet: {} as Record<string, unknown>,
  fields: {} as Record<string, unknown>,
  button: {} as Record<string, unknown>,
  error: null as unknown,
  runs: [] as { type: string; body: Record<string, unknown> }[],
  fails: false,
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("../home/writes", () => ({
  writes: {
    run: async (c: (typeof seen.runs)[number]) => {
      seen.runs.push(c);
      if (seen.fails) throw new Error("no");
      return {};
    },
  },
}));
vi.mock("../plan/useOnline", () => ({ writeErrorMessage: () => "refusé" }));
vi.mock("../plan/LineFields", () => ({
  LineFields: (p: Props) => {
    seen.fields = p;
    return null;
  },
}));
vi.mock("../system/haptics", () => ({ haptic() {} }));
vi.mock("../system/FormError", () => ({
  FormError: (p: { message: unknown }) => {
    seen.error = p.message;
    return null;
  },
}));
vi.mock("../system/FormSheet", () => ({
  FormSheet: (p: {
    onClose: () => void;
    action: (close: () => void) => ReactNode;
    children: ReactNode;
  }) => {
    seen.sheet = p;
    return (
      <>
        {p.children}
        {p.action(p.onClose)}
      </>
    );
  },
  SheetButton: (p: Props) => {
    seen.button = p;
    return null;
  },
}));

const { NewLineSheet } = await import("./NewLineSheet");
const data = bootstrapFixture() as LocalData;
const start: NewLineStart = {
  name: "Pressing",
  kind: "spending",
  groupId: data.lines.find((l) => l.id === ids.lines.courses)?.groupId ?? null,
  startMonth: "2026-12" as MonthKey,
  dueDay: null,
};
const press = () => live(() => (seen.button.onPress as () => void)());

async function open(from: Parameters<typeof NewLineSheet>[0]["start"] = start) {
  const order: unknown[] = [];
  const root = await mount(
    <NewLineSheet
      start={from}
      data={data}
      current={"2026-12" as MonthKey}
      onMade={(id) => order.push(id)}
      onClose={() => order.push("closed")}
    />,
  );
  return { root, order };
}

describe("NewLineSheet", () => {
  beforeEach(() => {
    seen.runs = [];
    seen.fails = false;
  });

  it("asks for the amount, then makes one line and hands it back", async () => {
    const { root, order } = await open();
    expect(seen.sheet.dirty).toBe(false);
    expect(seen.fields.form).toMatchObject({ name: "Pressing" });
    await press();
    expect(seen.runs).toEqual([]);
    expect((seen.fields.errors as Props).amount).toBe("Indique un montant");
    await live(() =>
      (seen.fields.update as (p: Props) => void)({ amount: 3000 }),
    );
    expect(seen.sheet.dirty).toBe(true);
    await live(() => {
      (seen.button.onPress as () => void)();
      (seen.button.onPress as () => void)();
    });
    expect(seen.runs).toHaveLength(1);
    const [run] = seen.runs;
    expect(run).toMatchObject({
      type: "line.create",
      body: { name: "Pressing", amount: 3000, startMonth: "2026-12" },
    });
    expect(order).toEqual(["closed", run?.body.id]);
    await root.unmount();
  });

  it("refused, it stays with the reason; tried again, it is the same line", async () => {
    const { root, order } = await open();
    await live(() =>
      (seen.fields.update as (p: Props) => void)({ amount: 3000 }),
    );
    seen.fails = true;
    await press();
    expect(order).toEqual([]);
    expect(seen.error).toBe("refusé");
    seen.fails = false;
    await press();
    expect(seen.runs[0]?.body.id).toBe(seen.runs[1]?.body.id);
    expect(order[0]).toBe("closed");
    await root.unmount();
  });

  it("a purchase planned from Add: once, with no date, all it knew filled in", async () => {
    const { root } = await open({
      ...start,
      name: "Coiffeur",
      startMonth: "2027-01" as MonthKey,
      undated: true,
      amount: 2500 as Cents,
      accountId: ids.accounts.especes,
    });
    expect(seen.sheet).toMatchObject({
      dirty: false,
      title: UNDATED_COPY.newTitle,
    });
    await press();
    expect(seen.runs[0]).toMatchObject({
      type: "line.create",
      body: {
        name: "Coiffeur",
        amount: 2500,
        frequency: "once",
        undated: true,
        startMonth: "2027-01",
        groupId: start.groupId,
        defaultAccountId: ids.accounts.especes,
      },
    });
    await root.unmount();
  });

  it("closed without saving, no line comes back", async () => {
    const { root, order } = await open();
    await live(seen.sheet.onClose as () => void);
    expect(order).toEqual(["closed"]);
    await root.unmount();
  });
});
