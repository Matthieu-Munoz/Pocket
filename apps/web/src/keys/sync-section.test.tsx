// Réglages › Synchronisation checks this browser's words against the
// Pocket's envelope while it shows (Y5): words changed on another device
// stop showing _Notés_. The section mounts the keys logic's check.
import type { Id } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const POCKET = "0193a5b2-7c00-7000-8000-0000000000aa" as Id;
const checked = vi.hoisted(() => [] as (string | null)[]);

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {} }),
}));
vi.mock("./words-check", () => ({
  useWordsCheck: (pocketId: string | null) => checked.push(pocketId),
}));
vi.mock("./gate", () => ({
  envelopeDeps: () => ({}),
  useKeysDevice: () => ({ pocketId: POCKET, deviceId: "d" }),
}));
const noted = vi.hoisted(() => ({
  value: true,
  doubted: false,
  waits: undefined as undefined | "unchanged" | "unsure",
}));
vi.mock("./use-phrase", () => ({
  usePhrase: () => ({
    words: ["abeille"],
    noted: noted.value,
    doubted: noted.doubted,
    waits: noted.waits,
  }),
}));
const store = vi.hoisted(() => ({
  sync: null as null | { doubtedDate: string },
}));
vi.mock("@/local", () => ({
  useStoreSelect: (pick: (s: unknown) => unknown) => pick(store),
  useStoreActions: () => ({ confirmDate: async () => {} }),
}));
vi.mock("@/sync-mode", () => ({
  SyncSwitch: ({ meta }: { meta: string }) => meta,
}));
const older = vi.hoisted(() => ({ is: false }));
vi.mock(import("./key-errors"), async (original) => ({
  ...(await original()),
  noteOlderServerKey: (now: boolean) => {
    older.is = now;
  },
  useOlderServerKey: () => older.is,
}));
const net = vi.hoisted(() => ({ online: true }));
vi.mock(import("@/ui/pocket/use-online"), async (original) => ({
  ...(await original()),
  useOnline: () => net.online,
}));
vi.mock("@/ui/system/snackbar", () => ({
  useSnackbar: () => ({ show: () => {} }),
}));

const { noteOlderServerKey } = await import("./key-errors");
const { SyncSection } = await import("./sync-section");

describe("SyncSection (Y5)", () => {
  it("checks the kept words against the Pocket's envelope while it shows", () => {
    renderToStaticMarkup(<SyncSection />);
    expect(checked).toEqual([POCKET]);
  });
});

describe("the 12-words row (G-15)", () => {
  it.each([
    [true, "Notés"],
    [false, "Pas encore notés"],
  ])(
    "noted %s: opens /phrase and shows it, a chevron at its end",
    (value, status) => {
      noted.value = value;
      const html = renderToStaticMarkup(<SyncSection />);
      const row =
        /<a[^>]*href="\/phrase"[^>]*>(.*?)<\/a>/.exec(html)?.[1] ?? "";
      expect(row).toContain("Mots de récupération");
      expect(row).toMatch(
        new RegExp(`${status}.*aria-hidden="true"[^>]*>chevron_right</span>`),
      );
    },
  );
});

describe("what needs a look", () => {
  it("words that may no longer open the budget are to check, never _Notés_", () => {
    noted.value = true;
    noted.doubted = true;
    const html = renderToStaticMarkup(<SyncSection />);
    noted.doubted = false;
    expect(html).toContain("À vérifier");
    expect(html).not.toContain("Notés");
  });

  it.each(["unchanged", "unsure"] as const)(
    "new words noted but not surely in place (%s) wait, never _Notés_",
    (waits) => {
      noted.waits = waits;
      const html = renderToStaticMarkup(<SyncSection />);
      noted.waits = undefined;
      expect(html).toContain("En attente");
      expect(html).not.toContain("Notés");
    },
  );

  it("the server at an older key: the switch's line says paused too, never up to date", () => {
    expect(renderToStaticMarkup(<SyncSection />)).toContain("à jour");
    noteOlderServerKey(true);
    const html = renderToStaticMarkup(<SyncSection />);
    noteOlderServerKey(false);
    expect(html).toContain("La synchronisation est en pause");
    expect(html).toContain("Chiffrée de bout en bout · en pause");
    expect(html).not.toContain("à jour");
  });

  it("the server's date in doubt: said with its day, and the way to use it", () => {
    store.sync = { doubtedDate: "2026-12-24T09:00:00.000Z" };
    const html = renderToStaticMarkup(<SyncSection />);
    store.sync = null;
    expect(html).toContain("Le serveur est au 24 décembre 2026");
    expect(html).toContain("Utiliser cette date");
    expect(renderToStaticMarkup(<SyncSection />)).not.toContain("Le serveur");
  });
});

describe("Changer mes mots offline (SY-18)", () => {
  it("is off and says it needs a connection", () => {
    net.online = false;
    const html = renderToStaticMarkup(<SyncSection />);
    net.online = true;
    const button = /<button[^>]*aria-describedby="[^"]+"[^>]*>/.exec(html)?.[0];
    expect(button).toContain("disabled");
    const id = /aria-describedby="([^"]+)"/.exec(button ?? "")?.[1];
    expect(id).toBeTruthy();
    expect(html).toMatch(new RegExp(`id="${id}"[^>]*>Disponible en ligne<`));
    expect(renderToStaticMarkup(<SyncSection />)).not.toContain(
      "Disponible en ligne",
    );
  });
});
