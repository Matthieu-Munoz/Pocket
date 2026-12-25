import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

const kept = vi.hoisted(() => ({
  value: undefined as { words: string[] } | null | undefined,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {}, replace() {} }),
}));
vi.mock("@/lib/latest-store", () => ({ useLatestStore: () => () => null }));
vi.mock("@/local", () => ({
  useStoreActions: () => ({ dataKey: async () => null }),
}));
vi.mock("@/ui/system/snackbar", () => ({
  useSnackbar: () => ({ show() {} }),
}));
vi.mock("./gate", () => ({ useKeysDevice: () => null }));
vi.mock("./use-phrase", () => ({ phraseChanged() {} }));
vi.mock("./shown-phrase", () => ({ usePhraseOrLeave: () => kept.value }));
const { PhraseScreen } = await import("./phrase");

it("keeps the words' room while it has none to show: the warning never moves", () => {
  const cells = (value: typeof kept.value) => {
    kept.value = value;
    const html = renderToStaticMarkup(<PhraseScreen />);
    return html
      .slice(0, html.indexOf("Sans ces mots"))
      .split("bg-surface-container-low").length;
  };
  const words = Array.from({ length: 12 }, (_, i) => `mot${i}`);
  expect(cells(undefined)).toBe(13);
  expect(cells({ words })).toBe(13);
  // None here: the page is about to give way to Réglages.
  expect(cells(null)).toBe(13);
  expect(renderToStaticMarkup(<PhraseScreen />)).not.toContain("mot1");
});
