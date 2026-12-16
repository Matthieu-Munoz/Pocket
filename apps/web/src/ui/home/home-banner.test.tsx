// Home's banner as the server draws it (wave 5d): the server can't know what
// ✕ closed, so it keeps the banner's room, invisible, and the page doesn't
// jump when the browser shows it (a click aimed at the hero before then
// landed on the banner). Owner round 2, item 9: the pending transfers' banner
// is a compact disclosure; one transfer is settled on it
// (_Ignorer_, _C’est fait_), several are counted with their total and _Voir_.
import type { Id, IsoDate, MonthKey, PendingTransfer } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { pendingLook } from "@/ui/accounts/accounts-view";
import { seedAccountsData } from "@/ui/accounts/seed-data";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { HomeBanner } from "./home-banner";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh() {}, push() {} }),
  usePathname: () => "/",
}));

const pending = W.pendingTransfers.filter(
  (p) => p.deletedAt === null && p.doneAt === null,
) as PendingTransfer[];
const pots = W.pots.map((p) => ({ id: p.id, name: p.name }));
const seed = seedAccountsData();
const [repay] = pending;
if (!repay) throw new Error("no pending transfer in the example world");
const one = pendingLook(repay, seed);
const leftover: PendingTransfer = {
  ...repay,
  id: "pt-leftover" as Id,
  kind: "leftoverToPot",
  fromAccountId: repay.toAccountId,
  fromPotId: null,
  toAccountId: repay.fromAccountId,
  toPotId: repay.fromPotId,
  amount: 12640,
  sourceTransactionId: null,
};

/** What is seen: no sr-only text, no icon ligatures. */
const text = (html: string) =>
  html
    .replace(/<span class="sr-only">[^<]*<\/span>/g, " ")
    .replace(/<span class="icon[^"]*"[^>]*>[^<]*<\/span>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/[  ]/g, " ")
    .replace(/\s+/g, " ");

function render(props: Partial<Parameters<typeof HomeBanner>[0]> = {}) {
  return renderToStaticMarkup(
    <SnackbarProvider>
      <HomeBanner
        pending={pending}
        pots={pots}
        one={one}
        today={W.today}
        {...props}
      />
    </SnackbarProvider>,
  );
}

describe("HomeBanner on the server", () => {
  it("keeps the pending transfers' banner's room, invisible until the browser says", () => {
    const html = render();
    expect(html).toContain("à reprendre de la poche Voyage");
    expect(html).toMatch(/^<div class="[^"]*\binvisible\b/);
  });

  it("puts the transfer after the pocket and urgent banners first", () => {
    const props = { children: <div>Pocket</div> };
    const transfer = render(props);
    expect(transfer.indexOf("Pocket")).toBeGreaterThan(-1);
    expect(transfer.indexOf("Pocket")).toBeLessThan(
      transfer.indexOf("à reprendre"),
    );
    const urgent = render({ ...props, monthToClose: "2026-11" as MonthKey });
    expect(urgent.indexOf("Novembre est terminé")).toBeLessThan(
      urgent.indexOf("Pocket"),
    );
  });

  it("the month to close too, on its quiet container", () => {
    const html = render({
      pending: [],
      one: null,
      monthToClose: "2026-11" as MonthKey,
    });
    expect(html).toContain("Novembre est terminé");
    expect(html).toMatch(/^<div class="[^"]*\binvisible\b/);
    expect(html).toContain("bg-surface-container-low");
    expect(html).not.toContain("border-dashed");
  });

  it("the restart offer comes before the month's own banners, one at a time", () => {
    const html = render({ restart: "2026-12" as MonthKey });
    const seen = text(html);
    expect(seen).toContain("Repartir de tes soldes d’aujourd’hui ?");
    expect(seen).toContain("Plus tard Repartir");
    expect(seen).not.toContain("à reprendre de la poche Voyage");
    expect(html).toContain('href="/setup/already"');
    // As the others: its room kept, unseen, until the browser says.
    expect(html).toMatch(/^<div class="[^"]*\binvisible\b/);
  });

  it("no banner: nothing", () => {
    expect(render({ pending: [], one: null })).not.toContain("<section");
  });
});

describe("the pending transfers' banner (owner round 2, item 9)", () => {
  it("one transfer: the row's look, its source avatar, why and its two text buttons", () => {
    const html = render();
    expect(html).not.toContain("border-dashed");
    expect(html).not.toContain("bg-surface-container-low");
    expect(text(html)).toContain(
      "180 € à reprendre de la poche Voyage Pour Billets de train, payé avec la poche · depuis le 1er déc.",
    );
    expect(html).toMatch(/<button[^>]*aria-expanded="false"/);
    expect(html).toMatch(/<div[^>]*hidden=""[^>]*>.*Ignorer/);
    expect(html).toContain(`aria-label="${one.view.spoken}"`);
    expect(text(html)).toMatch(/Ignorer C’est fait/);
    expect(html).not.toContain(">Voir<");
    expect(html).toContain('aria-label="Fermer"');
  });

  it("one leftover sent to a pot: _à mettre dans la poche_", () => {
    const html = render({
      pending: [leftover],
      one: pendingLook(leftover, seed),
    });
    expect(text(html)).toContain("126,40 € à mettre dans la poche Voyage");
    expect(text(html)).toContain("Reste de novembre, mis de côté à la clôture");
  });

  it("two or more: counted, the total in pencil, and Voir to Comptes", () => {
    const html = render({ pending: [repay, leftover], one: null });
    expect(html).not.toContain("border-dashed");
    expect(text(html)).toContain("2 virements à faire · 306,40 €");
    expect(html).toMatch(/num-pencil[^"]*"[^>]*>306,40/);
    expect(html).toContain(
      'aria-label="2 virements à faire, 306 euros 40 prévus"',
    );
    expect(html).toContain('href="/accounts#virements"');
    expect(text(html)).not.toContain("Ignorer");
  });
});

describe("the check-in banner (Phase 6, Task WC2; home.md § Banners, priority 3)", () => {
  const checkIn = { week: "2026-12-07" as IsoDate, spent: 18900 };

  it("Le point de la semaine, what the week spent, Faire le point → the check-in", () => {
    const html = render({ checkIn });
    expect(text(html)).toContain(
      "Le point de la semaine 189 € dépensés cette semaine. Faire le point",
    );
    expect(html).toContain('href="/check-in"');
    expect(html).toContain("bg-surface-container-low");
    expect(text(html)).not.toContain("à reprendre de la poche Voyage");
  });

  it("at compact: two lines at most, its action beside the close button (M4)", () => {
    const html = render({ checkIn });
    expect(html).toMatch(/line-clamp-2[^>]*>Le point de la semaine</);
    // The supporting line shows from 600px; below it is only read.
    expect(html).toMatch(/max-medium:sr-only[^>]*>189.€ dépensés/);
  });

  it("the month to close comes first", () => {
    const html = render({ checkIn, monthToClose: "2026-11" as MonthKey });
    expect(html).toContain("Novembre est terminé");
    expect(html).not.toContain("Le point de la semaine");
  });

  it("not due: the pending transfers' banner", () => {
    const html = render({ checkIn: null });
    expect(html).not.toContain("Le point de la semaine");
    expect(html).toContain("à reprendre de la poche Voyage");
  });
});
