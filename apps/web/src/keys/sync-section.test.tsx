// Réglages › Synchronisation checks this browser's words against the
// Pocket's envelope while it shows (Y5): words changed on another device
// stop showing _Vérifiés_. The section mounts the keys logic's check.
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
const noted = vi.hoisted(() => ({ value: true }));
vi.mock("./use-phrase", () => ({
  usePhrase: () => ({ words: [], noted: noted.value }),
}));
vi.mock("@/local", () => ({ useStoreSelect: () => null }));
vi.mock("@/sync-mode", () => ({ SyncSwitch: () => null }));
vi.mock("@/ui/system/snackbar", () => ({
  useSnackbar: () => ({ show: () => {} }),
}));

const { SyncSection } = await import("./sync-section");

describe("SyncSection (Y5)", () => {
  it("checks the kept words against the Pocket's envelope while it shows", () => {
    renderToStaticMarkup(<SyncSection />);
    expect(checked).toEqual([POCKET]);
  });
});

describe("the 12-words row (G-15)", () => {
  it.each([
    [true, "Vérifiés"],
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
