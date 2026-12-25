// Back on _J’ai mes 12 mots_ with words typed (ledger MK-P1): Pocket asks
// before dropping them (_Abandonner les modifications ?_), as every form
// does; with nothing typed, back just goes.
import { createElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

type Props = Record<string, unknown>;
const seen = vi.hoisted(() => ({
  fields: [] as Props[],
  dialog: null as Props | null,
  prevent: false,
  onPrevent: null as
    | null
    | ((o: { data: { action: unknown }; repeat: () => void }) => void),
  repeated: 0,
}));

vi.mock("@/safety/BackupParts", () => ({ saveBackupNow: async () => {} }));
vi.mock("@/ui/system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("@/safety/secure-device", () => ({
  secureWindow: { hold: () => ({ ready: Promise.resolve(), release() {} }) },
}));
vi.mock("expo-router", () => ({
  router: { back() {}, replace() {} },
  useLocalSearchParams: () => ({}),
  usePreventRemove: (
    prevent: boolean,
    fn: (o: { data: { action: unknown }; repeat: () => void }) => void,
  ) => {
    seen.prevent = prevent;
    seen.onPrevent = fn;
    return () => {};
  },
}));
vi.mock("@/data/local-store", () => ({
  useRelaySync: () => ({ state: "idle", outbox: 0, quarantine: 0 }),
}));
vi.mock("@/ui/system/Button", () => ({ Button: () => null }));
vi.mock("@/ui/system/TextField", () => ({
  TextField: (p: Props) => {
    seen.fields.push(p);
    return null;
  },
}));
vi.mock("@/ui/system/ConfirmDialog", () => ({
  DiscardDialog: (p: Props) => {
    seen.dialog = p;
    return null;
  },
}));
vi.mock("../parts", () => ({
  Page: ({ children }: { children: unknown }) => children,
  Para: () => null,
  FirstSyncProgress: () => null,
  Appear: () => null,
  Note: () => null,
}));
vi.mock("../services", () => ({ unlockWithWords: async () => {} }));

const { WordsEntryScreen } = await import("./WordsEntryScreen");

beforeEach(() => {
  seen.fields = [];
  seen.dialog = null;
  seen.prevent = false;
  seen.onPrevent = null;
  seen.repeated = 0;
});

const type = (i: number, text: string) =>
  live(() => {
    const field = seen.fields[seen.fields.length - 12 + i];
    if (!field) throw new Error("no field");
    (field.onChangeText as (t: string) => void)(text);
  });

describe("back on /pair/words (MK-P1)", () => {
  it("nothing typed: back goes, no question", async () => {
    const root = await mount(createElement(WordsEntryScreen));
    expect(seen.prevent).toBe(false);
    await root.unmount();
  });

  it("a word typed: back asks first, Continuer l’édition keeps the words", async () => {
    const root = await mount(createElement(WordsEntryScreen));
    await type(0, "abri");
    expect(seen.prevent).toBe(true);
    expect(seen.dialog).toBeNull();
    await live(() =>
      seen.onPrevent?.({
        data: { action: {} },
        repeat: () => seen.repeated++,
      }),
    );
    expect(seen.dialog).not.toBeNull();
    const keep = seen.dialog?.onKeep as () => void;
    seen.dialog = null;
    await live(() => keep());
    // Closed: no dialog rendered again.
    expect(seen.dialog).toBeNull();
    expect(seen.repeated).toBe(0);
    expect(seen.fields[seen.fields.length - 12]?.value).toBe("abri");
    await root.unmount();
  });

  it("Abandonner: back goes on, the words dropped", async () => {
    const root = await mount(createElement(WordsEntryScreen));
    await type(3, "zinc");
    await live(() =>
      seen.onPrevent?.({
        data: { action: {} },
        repeat: () => seen.repeated++,
      }),
    );
    const discard = (seen.dialog as Props | null)?.onDiscard as () => void;
    seen.dialog = null;
    await live(() => discard());
    expect(seen.repeated).toBe(1);
    expect(seen.prevent).toBe(false);
    await root.unmount();
  });
});
