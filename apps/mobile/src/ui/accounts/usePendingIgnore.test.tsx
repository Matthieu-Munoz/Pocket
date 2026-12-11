// _Ignorer_ on a pending row (owner round 2, item 9) is the detail's
// _Supprimer_: the same online delete, its snackbar saying what the dismiss
// leaves for each kind, and _Annuler_ the same restore. Offline it writes
// nothing and says _Disponible en ligne_ (the delete is online only).
import type { Id } from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";
import type { PendingItem } from "./comptes-model";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
const calls = vi.hoisted(() => ({
  online: true,
  deleted: [] as string[],
  restored: [] as string[],
  fail: null as Error | null,
  shown: [] as {
    message: string;
    action?: { label: string; onPress: () => void };
  }[],
}));
vi.mock("@/data/mutations", () => ({
  deletePendingOnline: async (id: string) => {
    calls.deleted.push(id);
    if (calls.fail) throw calls.fail;
    return {};
  },
  restorePendingOnline: async (id: string) => {
    calls.restored.push(id);
    return {};
  },
}));
vi.mock("../plan/useOnline", () => ({
  useOnline: () => calls.online,
  writeErrorMessage: (e: unknown) => (e as Error).message,
}));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({
    show: (s: (typeof calls.shown)[number]) => calls.shown.push(s),
  }),
}));
vi.mock("../settle", async (original) => {
  const real = await original<typeof import("../settle")>();
  return {
    ...real,
    settle: (p: Promise<unknown>, h: object) => real.settle(p, h, () => {}),
  };
});

const { usePendingIgnore } = await import("./usePendingIgnore");

const item = (kind: string, ignoredMessage: string) =>
  ({
    id: `pt-${kind}` as Id,
    pending: { kind },
    view: { ignoredMessage },
  }) as unknown as PendingItem;

let got: ReturnType<typeof usePendingIgnore> | null = null;
function Probe() {
  got = usePendingIgnore();
  return null;
}

/** The hook as a screen gets it. */
function hook() {
  got = null;
  render(<Probe />);
  if (!got) throw new Error("not rendered");
  return got as ReturnType<typeof usePendingIgnore>;
}

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  calls.online = true;
  calls.deleted = [];
  calls.restored = [];
  calls.fail = null;
  calls.shown = [];
});

describe("usePendingIgnore", () => {
  it.each([
    ["potRepay", "Virement ignoré. Restaurant compte dans novembre."],
    [
      "leftoverToPot",
      "Virement ignoré. Les 126,40 € restent sur le compte courant.",
    ],
    ["coverFromPot", "Virement ignoré. La poche Voyage garde ses 50 €."],
  ])(
    "%s: deletes it, says what it leaves, Annuler restores it",
    async (kind, message) => {
      const { ignore } = hook();
      ignore(item(kind, message));
      await flush();
      expect(calls.deleted).toEqual([`pt-${kind}`]);
      expect(calls.shown).toHaveLength(1);
      expect(calls.shown[0]?.message).toBe(message);
      expect(calls.shown[0]?.action?.label).toBe("Annuler");
      calls.shown[0]?.action?.onPress();
      await flush();
      expect(calls.restored).toEqual([`pt-${kind}`]);
    },
  );

  it("offline: nothing written, _Disponible en ligne_", async () => {
    calls.online = false;
    const { ignore, online } = hook();
    expect(online).toBe(false);
    ignore(item("potRepay", "Virement ignoré."));
    await flush();
    expect(calls.deleted).toEqual([]);
    expect(calls.shown.map((s) => s.message)).toEqual(["Disponible en ligne"]);
  });

  it("a refused delete: the server's words, no undo", async () => {
    calls.fail = new Error("Le serveur ne répond pas.");
    const { ignore } = hook();
    ignore(item("potRepay", "Virement ignoré."));
    await flush();
    expect(calls.shown).toEqual([{ message: "Le serveur ne répond pas." }]);
  });
});
