// Clôture as locked (month-close.md § As locked; prototypes/cloture-point):
// the slips, the pocket, the month in detail, a closed month. Rendered to
// static markup: the drop, the stroke and the levels are e2e's (close.spec).
import {
  type Cents,
  closePreview,
  type Id,
  type IsoDate,
  type MonthClose,
  type MonthKey,
  type ObjectPot,
  type PendingTransfer,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LocalStoreProvider } from "@/local";
import { SnackbarProvider } from "@/ui/system/snackbar";
import {
  inputOf,
  NOV,
  worldWithNovembre,
} from "../../../../../packages/shared/src/engine/close.testkit";
import type { CloseExtras } from "./close-lock";
import {
  CloseBlocked,
  ClosedSummary,
  CloseRoute,
  CloseScreen,
  closeFirstProps,
  undoMonthClose,
} from "./close-screen";
import type { CloseData, ClosePot } from "./close-view";
import { MonthsStore } from "./months-store";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
}));

const today = "2026-12-05" as IsoDate;
const voyage: ClosePot = {
  id: exampleIds.pots.voyage as Id,
  name: "Voyage",
  balance: 167360 as Cents,
  available: 167360 as Cents,
  targetAmount: 300000 as Cents,
};
const voyageLook: ObjectPot = {
  id: voyage.id,
  name: "Voyage",
  icon: "flight",
  color: "mimosa",
  balance: voyage.balance,
  goal: voyage.targetAmount,
};
const extras: CloseExtras = {
  pots: [voyageLook],
  archived: [],
  undone: [],
  unplanned: [{ id: "t1" as Id, name: "Lunettes", amount: 26400 as Cents }],
  late: null,
};
/** Plain spaces, and no text-node markers. */
const plain = (html: string) =>
  html.replace(/[\u00a0\u202f]/g, " ").replaceAll("<!-- -->", "");

function openData(
  resolved: boolean,
  pots: ClosePot[] = [voyage],
): Extract<CloseData, { kind: "open" }> {
  const preview = {
    ...closePreview(
      inputOf(worldWithNovembre({ reopened: true }), NOV),
      resolved
        ? [
            {
              lineId: exampleIds.lines.electricite,
              resolution: "validated",
              amount: 7120 as Cents,
            },
          ]
        : [],
    ),
    closeFirst: null,
    alreadySent: null,
  };
  return {
    kind: "open",
    month: NOV,
    today,
    lines: exampleWorld.lines,
    pots,
    lastPotId: null,
    preview,
    firstMonth: false,
    rules: exampleWorld.rules,
    calendar: exampleWorld,
    groups: exampleWorld.groups,
    accounts: [],
    defaultAccountId: null,
    overrides: [],
  };
}

const render = (node: React.ReactNode) =>
  plain(
    renderToStaticMarkup(
      <LocalStoreProvider
        pocketId={"p" as Id}
        deviceId={"d" as Id}
        pinnedToday={today}
      >
        <MonthsStore>
          <SnackbarProvider>{node}</SnackbarProvider>
        </MonthsStore>
      </LocalStoreProvider>,
    ),
  );

describe("Undo while the close is still being sent", () => {
  const pending = {
    state: "syncing" as const,
    unsent: 1,
    lastSyncedAt: null,
    pulled: true,
    quarantine: 0,
    lastPulledAt: null,
    progress: null,
    error: null,
  };
  it("waits for the send and pull, then reopens once", async () => {
    const reopen = vi.fn(async () => {});
    const show = vi.fn();
    const syncNow = vi.fn();
    const read = vi.fn().mockReturnValue(pending);
    const done = undoMonthClose(
      new AbortController().signal,
      { read, syncNow },
      reopen,
      show,
    );
    expect(syncNow).toHaveBeenCalledOnce();
    expect(reopen).not.toHaveBeenCalled();
    read.mockReturnValue({
      ...pending,
      state: "idle",
      unsent: 0,
      lastSyncedAt: new Date().toISOString(),
    });
    await done;
    expect(reopen).toHaveBeenCalledOnce();
    expect(show).not.toHaveBeenCalled();
  });

  it("neither reopens nor posts feedback after the month route leaves", async () => {
    const route = new AbortController();
    const reopen = vi.fn(async () => {});
    const show = vi.fn();
    const read = vi.fn().mockReturnValue(pending);
    const done = undoMonthClose(
      route.signal,
      { read, syncNow: vi.fn() },
      reopen,
      show,
    );
    route.abort();
    read.mockReturnValue({ ...pending, state: "off" });
    await done;
    expect(reopen).not.toHaveBeenCalled();
    expect(show).not.toHaveBeenCalled();
  });

  it("keeps the existing refusal when sync fails", async () => {
    const reopen = vi.fn(async () => {});
    const show = vi.fn();
    await undoMonthClose(
      new AbortController().signal,
      { read: () => ({ ...pending, state: "signedOut" }), syncNow: vi.fn() },
      reopen,
      show,
    );
    expect(reopen).not.toHaveBeenCalled();
    expect(show).toHaveBeenCalledWith("Disponible en ligne");
  });
});

describe("the close on the browser's store (local-first plan, Task WM1)", () => {
  it("shows the loading state until the store is open", () => {
    const html = render(<CloseRoute month={NOV} />);
    expect(html).toContain("Calcul du mois…");
    expect(html).not.toContain("<h1");
  });
});

describe("closing novembre as locked", () => {
  it("the leftover's pots draw today's level and the later one, ready for a choice", () => {
    const html = render(<CloseScreen data={openData(true)} extras={extras} />);
    expect(html).toMatch(/class="m-bar-plan obj-pot-later"/);
    expect(html).toMatch(/class="m-bar-plan obj-pot-level"/);
  });

  it("Électricité to confirm: its tall slip in front, the leftover's behind by name, no step count", () => {
    const html = render(<CloseScreen data={openData(false)} extras={extras} />);
    expect(html).toMatch(/<h1[^>]*>Clôturer novembre<\/h1>/);
    expect(html).toContain("Du 5 novembre au 4 décembre");
    expect(html).toContain('aria-label="Fermer"');
    // No dock on a phone: the shell's full-screen hook.
    expect(html).toContain("data-plan-detail");
    expect(html).not.toMatch(/Étape \d sur \d/);
    expect(html).toMatch(/obj-slip-behind[^>]*>Le reste du mois</);
    expect(html).toMatch(/<h2[^>]*data-slip-title[^>]*>Électricité<\/h2>/);
    expect(html).toContain("Prévue le 10 novembre, à confirmer");
    expect(html).toContain(">Valider 68 €<");
    expect(html).toContain(">Autre montant<");
    expect(html).toContain(">Pas payée en novembre<");
  });

  it("the pocket: Il devrait rester in pencil, the planned margin, Plan's bar as one image", () => {
    const html = render(<CloseScreen data={openData(false)} extras={extras} />);
    expect(html).toContain("Il devrait rester");
    expect(html).toMatch(/obj-total"[^>]*><span class="sr-only">129,60 €/);
    expect(html).not.toMatch(/obj-total" data-tone="ink"/);
    expect(html).toMatch(/sur .* de marge prévue/);
    expect(html).toMatch(
      /role="img" aria-label="À date fixe [^"]*, sur [^"]* de revenus"/,
    );
    expect(html).toContain('data-kind="unplanned"');
    expect(html).toContain('data-kind="leftover"');
  });

  it("Novembre en détail: one sum, the bill to confirm in pencil, only the purchase outside the plan leading to Activité", () => {
    const html = render(<CloseScreen data={openData(false)} extras={extras} />);
    expect(html).toContain("Novembre en détail");
    expect(html).toContain("à confirmer");
    expect(html).toContain("Lunettes");
    expect(html).toMatch(
      /Reste de novembre<\/span><b[^>]*num-pencil[^>]*>129,60 €/,
    );
    expect(html.match(/href="\/activity[^"]*"/g)).toEqual([
      'href="/activity?month=2026-11&amp;tx=t1"',
    ]);
    expect(html).not.toContain("<table");
  });

  it("all confirmed: the leftover's slip, nothing chosen in advance, Clôturer novembre", () => {
    const html = render(<CloseScreen data={openData(true)} extras={extras} />);
    expect(html).toContain("Reste de novembre");
    expect(html).toMatch(
      /<h2[^>]*data-slip-title[^>]*>Où vont les 126,40 € \?<\/h2>/,
    );
    expect(html).toContain('role="radiogroup" aria-label="Où va le reste"');
    expect(html).not.toContain("checked");
    expect(html).toContain("En décembre");
    expect(html).toMatch(/\+4,07 € par jour/);
    expect(html).toContain("Voyage");
    expect(html).toContain(">Clôturer novembre<");
    expect(html).not.toContain("Terminer");
    expect(html).not.toContain(">Choisis d’abord une poche ou décembre<");
  });

  it("no pot: _Créer une poche_ beside the next month, for a leftover only (HZ-59)", () => {
    const none = render(
      <CloseScreen data={openData(true, [])} extras={extras} />,
    );
    expect(none).toContain(">Créer une poche<");
    const some = render(<CloseScreen data={openData(true)} extras={extras} />);
    expect(some).not.toContain("Créer une poche");
    const data = openData(true, []);
    const short = {
      ...data,
      preview: { ...data.preview, leftover: -5000 as Cents },
    };
    expect(render(<CloseScreen data={short} extras={extras} />)).not.toContain(
      "Créer une poche",
    );
  });

  it("several bills: one slip, every one ticked, one button for all", () => {
    const data = openData(false);
    const one = data.preview.unresolved[0];
    if (!one) throw new Error("Électricité");
    const two = { ...one, lineId: exampleIds.lines.telephone as Id };
    const html = render(
      <CloseScreen
        data={{ ...data, preview: { ...data.preview, unresolved: [one, two] } }}
        extras={extras}
      />,
    );
    expect(html).toContain("Tu as bien payé ça ?");
    expect(html).toContain("Décoche ce qui n’est pas passé");
    expect(html.match(/<input type="checkbox"[^>]*checked=""/g)).toHaveLength(
      2,
    );
    expect(html).toContain(">Valider les 2<");
    expect(html).toContain(
      'aria-label="Électricité, 68 €, changer le montant"',
    );
  });
});

describe("months that can't be closed yet (month-close.md § States)", () => {
  it("Clôture d’abord octobre", () => {
    const html = render(
      <CloseBlocked {...closeFirstProps(NOV, "2026-10" as MonthKey)} />,
    );
    expect(html).toContain("Clôture d’abord octobre.");
    expect(html).toMatch(/href="\/close\/2026-10"[^>]*>.*Clôturer octobre/);
  });
});

describe("a closed month as locked", () => {
  const close = exampleWorld.closes.find((c) => c.month === NOV) as MonthClose;
  const transfer = exampleWorld.pendingTransfers.find(
    (p) => p.kind === "leftoverToPot",
  ) as PendingTransfer;
  const data = (
    latestClosed: MonthKey,
    transfers: PendingTransfer[] = [],
  ): Extract<CloseData, { kind: "closed" }> => ({
    kind: "closed",
    month: NOV,
    today: "2026-12-10" as IsoDate,
    lines: exampleWorld.lines,
    pots: [voyage],
    close,
    split: { pot: 12640, nextMonth: 0 },
    lateChange: -1200,
    transfers,
    accounts: exampleWorld.accounts,
    calendar: exampleWorld,
    latestClosed,
  });

  it("Novembre, Clôturé le …, a back arrow, the menu with Rouvrir novembre", () => {
    const html = render(<ClosedSummary data={data(NOV)} extras={extras} />);
    expect(html).toMatch(/<h1[^>]*>Novembre<\/h1>/);
    expect(html).toContain("Clôturé le ");
    expect(html).toContain('aria-label="Retour"');
    expect(html).toContain('aria-label="Plus d’actions pour novembre"');
  });

  it("the pocket closed: the stroke drawn in only right after closing here", () => {
    const stroke = (confirmedId?: Id) =>
      render(
        <ClosedSummary
          data={data(NOV)}
          extras={extras}
          confirmedId={confirmedId}
        />,
      ).match(/class="cl-pk[^"]*" data-shut="([a-z]+)"/)?.[1];
    expect(stroke(close.id as Id)).toBe("new");
    expect(stroke()).toBe("done");
  });

  it("where the money went, the pot, the transfer to make with C’est fait, the detail", () => {
    const waiting = {
      ...transfer,
      doneAt: null,
      transferTransactionId: null,
      deletedAt: null,
      createdAt: close.closedAt,
    };
    const html = render(
      <ClosedSummary data={data(NOV, [waiting])} extras={extras} />,
    );
    expect(html).toContain("Reste de novembre");
    expect(html).toContain("Mis dans ta poche Voyage");
    expect(html).toMatch(/126,40 € à virer dans la poche/);
    expect(html).toContain(">C’est fait<");
    // The goal's separator widened in running text (MoneyInText).
    expect(html.replace(/<[^>]+>/g, "")).toContain("Voyage, sur 3 000 €");
    expect(html).toContain('<span class="money-sep">');
    expect(html).toContain("Novembre en détail");
  });

  it("a late purchase is one line under the sum", () => {
    const html = render(
      <ClosedSummary
        data={data(NOV)}
        extras={{
          ...extras,
          late: {
            id: "p1" as Id,
            name: "Pharmacie",
            intoMonth: "2026-12" as MonthKey,
            amount: 1200 as Cents,
            date: "2026-12-08" as IsoDate,
          },
        }}
      />,
    );
    expect(html).toContain(
      "Pharmacie, 12 €, ajoutée le 8 décembre : comptée en décembre.",
    );
    expect(html).toContain('href="/activity?month=2026-11&amp;tx=p1"');
  });

  it("the pot leads to its page, unless it is put away (HZ-73)", () => {
    const at = (archived: Id[]) =>
      render(
        <ClosedSummary data={data(NOV)} extras={{ ...extras, archived }} />,
      ).includes(`href="/accounts/pots/${voyage.id}"`);
    expect(at([])).toBe(true);
    expect(at([voyage.id])).toBe(false);
  });

  it("an older closed month: Rouvre d’abord the latest, from the menu", () => {
    const html = render(
      <ClosedSummary data={data("2026-12" as MonthKey)} extras={extras} />,
    );
    expect(html).toContain('aria-label="Plus d’actions pour novembre"');
  });
});
