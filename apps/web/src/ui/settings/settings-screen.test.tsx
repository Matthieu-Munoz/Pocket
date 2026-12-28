import {
  type Account,
  DISCOVER_COPY,
  type Id,
  type IsoDate,
  type MonthKey,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld as W,
} from "@pocket/shared/fixtures/example-world";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LocalStoreProvider } from "@/local";
import { MonthsStore } from "@/ui/close/months-store";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { SettingsRoute, SettingsScreen } from "./settings-screen";
import { type SettingsData, settingsAccounts } from "./settings-view";
import { StartDayDialog } from "./start-day-dialog";

const online = vi.hoisted(() => ({ value: true }));
vi.mock("@/ui/pocket/use-online", async (original) => ({
  ...(await original<typeof import("@/ui/pocket/use-online")>()),
  useOnline: () => online.value,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh() {}, push() {} }),
  usePathname: () => "/settings",
}));
// The keys' sections have their own tests (and E2E, keys.spec.ts): here,
// where Réglages puts them.
vi.mock("@/keys/sync-section", () => ({
  SyncSection: () => <p>le bloc synchronisation</p>,
}));
vi.mock("@/keys/devices-section", () => ({
  DevicesSection: () => <p>le bloc appareils</p>,
}));

const NBSP = " ";

const discover = {
  title: DISCOVER_COPY.title,
  detail: DISCOVER_COPY.rowDetail,
};

const data: SettingsData = {
  today: W.today,
  rules: W.rules,
  setupDone: true,
  restartUntil: null,
  defaultAccountId: exampleIds.accounts.compteCourant,
  accounts: settingsAccounts(W.accounts as Account[]),
  footer: "Pocket 0.1.0, synchronisé à 14 h 32",
};

function render(d: SettingsData = data) {
  return inApp(
    <SettingsScreen data={d} version="0.1.0" discover={discover} />,
    d,
  );
}

function inApp(node: ReactNode, d: SettingsData = data) {
  return renderToStaticMarkup(
    <LocalStoreProvider
      pocketId={"p" as Id}
      deviceId={"d" as Id}
      pinnedToday={d.today}
    >
      <MonthsStore>
        <SnackbarProvider>{node}</SnackbarProvider>
      </MonthsStore>
    </LocalStoreProvider>,
  );
}

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/[  ]/g, " ")
    .replace(/\s+/g, " ");

/** Every button's opening tag and its text (icons and live regions left out). */
const buttons = (html: string) =>
  [...html.matchAll(/<button([^>]*)>((?:(?!<\/button>).)*)<\/button>/g)].map(
    ([, attrs = "", inner = ""]) => ({
      attrs,
      label:
        /aria-label="([^"]*)"/.exec(attrs)?.[1] ??
        text(
          inner.replace(
            /<span[^>]*(aria-hidden|aria-live|role="status")[^>]*>[^<]*<\/span>/g,
            "",
          ),
        ).trim(),
    }),
  );

describe("Confidentialité (G-28)", () => {
  it("is one tap away once signed in, after the account", () => {
    const html = render();
    expect(html).toMatch(/<a [^>]*href="\/confidentialite"/);
    expect(html.indexOf("/confidentialite")).toBeGreaterThan(
      html.indexOf("Supprimer mon compte"),
    );
  });
});

describe("settingsAccounts", () => {
  it("lists active accounts a payment can come from: no loan, no archived one", () => {
    const withArchived = [
      ...(W.accounts as Account[]),
      {
        ...(W.accounts[0] as Account),
        id: "00000000-0000-4000-8000-00000000dead" as Id,
        name: "Ancien compte",
        archivedAt: "2026-11-01T10:00:00.000Z",
      },
    ];
    const names = settingsAccounts(withArchived).map((a) => a.name);
    expect(names).toContain("Compte courant");
    expect(names).not.toContain("Ancien compte");
    expect(
      W.accounts.filter((a) => a.kind === "loan").map((a) => a.name),
    ).not.toEqual([]);
    for (const loan of W.accounts.filter((a) => a.kind === "loan")) {
      expect(names).not.toContain(loan.name);
    }
  });
});

describe("Réglages on the web (settings.md § Web layout)", () => {
  const html = render();
  const t = text(html);

  it("has the title and the six sections in order, as headings", () => {
    expect(html).toMatch(/<h1[^>]*>Réglages<\/h1>/);
    const h2 = [...html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((m) => m[1]);
    expect(h2).toEqual([
      "Budget",
      "Rappels",
      "Synchronisation",
      "Appareils",
      "Mes données",
      "Compte Google",
    ]);
    expect(t).toMatch(
      /Synchronisation le bloc synchronisation Appareils le bloc appareils Mes données/,
    );
    // Where /devices lands.
    expect(html).toMatch(/<section id="appareils"/);
  });

  it("Budget: the start day with today's month under it, and the default account", () => {
    expect(t).toContain("Début du mois");
    expect(html).toContain(`Décembre${NBSP}: 5 déc. → 4 janv.`);
    const start = buttons(html).find((b) =>
      b.label.startsWith("Début du mois"),
    );
    expect(start?.label).toBe("Début du mois, le 5.");
    expect(start?.attrs).toContain('aria-haspopup="dialog"');
    expect(html).toMatch(/<label[^>]*>Compte par défaut<\/label>/);
    expect(html).toMatch(
      /<option value="[^"]+" selected="">Compte courant<\/option>/,
    );
  });

  it("Rappels is one sentence on the web", () => {
    expect(t).toContain("Les rappels se règlent dans l’appli Android.");
    expect(html).not.toContain('role="switch"');
  });

  it("Mes données: both exports as list rows", () => {
    const labels = buttons(html).map((b) => b.label);
    expect(labels).toContain("Exporter en CSV");
    expect(labels).toContain("Exporter en JSON");
  });

  it("says under the exports that the file is readable by anyone who opens it (backup.md)", () => {
    const note = "Ce fichier est lisible par qui l’ouvre.";
    expect(t.indexOf(note)).toBeGreaterThan(t.indexOf("Exporter en JSON"));
    // bodySmall, with the `visibility` icon (Android's PlainExportNote).
    expect(html).toMatch(
      /<p class="[^"]*text-body-small[^"]*"><span[^>]*aria-hidden="true"[^>]*>visibility<\/span>Ce fichier est lisible par qui l’ouvre\.<\/p>/,
    );
  });

  it("labels Début du mois once at every width: its select's label is spoken only (WX2)", () => {
    const start = html.match(
      /<div class="([^"]*)"><label[^>]*>Début du mois<\/label>/,
    )?.[1];
    expect(start).toMatch(/(^| )\[&(amp;)?(>|&gt;)label\]:sr-only/);
  });

  it("lists the exports as rows of the card, no space for an empty live line (WX3)", () => {
    const csv = html.indexOf("Exporter en CSV");
    const row = html.slice(html.lastIndexOf("<button", csv), csv);
    expect(row).toContain("min-h-14");
    const live = html.match(/<p aria-live="polite"[^>]*>/)?.[0];
    expect(live).not.toContain("min-h-");
    expect(live).toContain("empty:hidden");
  });

  it("offers the Android APK once, as a phone-only row beside the reminders sentence", () => {
    const link = html.match(/<a [^>]*href="\/pocket\.apk"[^>]*>/)?.[0] ?? "";
    expect(link).toContain("medium:hidden");
    expect(t).toContain("Télécharger l’appli Android");
  });

  it("ends with the footer", () => {
    expect(t).toContain("Pocket 0.1.0, synchronisé à 14 h 32");
  });

  it("the start day dialog: the three choices, the live sentence above _Annuler_ and _Enregistrer_", () => {
    const dialog = inApp(
      <StartDayDialog
        open={false}
        rules={data.rules}
        today={data.today}
        onClose={() => {}}
      />,
    );
    expect(dialog).toContain(">Début du mois</h1>");
    const dt = text(dialog);
    expect(dt).toContain("Le 1er du mois");
    expect(dt).toContain("Le 5");
    expect(dt).toContain("Un autre jour");
    const sentence = dt.indexOf("Décembre ira du 5 décembre au 4 janvier.");
    expect(sentence).toBeGreaterThan(-1);
    expect(dt.indexOf("Annuler")).toBeGreaterThan(sentence);
    expect(dt.indexOf("Enregistrer")).toBeGreaterThan(dt.indexOf("Annuler"));
  });

  it("before setup's start day: no start day row", () => {
    const none = text(render({ ...data, rules: [] }));
    expect(none).not.toContain("Début du mois, le");
    expect(none).toContain("Compte par défaut");
  });

  it("setup left for later after step 1 (rules stored, not done): no start day row", () => {
    // While setup is unfinished the server's start day is setup's: it moves
    // the current month, which the dialog's sentence says it keeps.
    const html = render({
      ...data,
      today: "2026-12-10" as IsoDate,
      rules: [{ fromMonth: "2026-12" as MonthKey, startDay: 5 }],
      setupDone: false,
    });
    const t = text(html);
    expect(t).not.toContain("Début du mois");
    expect(t).not.toContain("garde ses dates");
    expect(t).toContain("Compte par défaut");
  });
});

describe("offline (local-first: Réglages' writes go to the browser's store)", () => {
  it("keeps the start day, the default account and the exports usable", () => {
    online.value = false;
    try {
      const html = render();
      for (const label of [
        "Début du mois, le 5.",
        "Exporter en CSV",
        "Exporter en JSON",
      ]) {
        const b = buttons(html).find((x) => x.label === label);
        expect(b?.attrs, label).not.toMatch(
          / disabled=""|aria-disabled="true"/,
        );
      }
      expect(html).not.toMatch(/<select[^>]*disabled=""/);
    } finally {
      online.value = true;
    }
  });
});

describe("Compte Google never waits for the store (settings.md § Offline)", () => {
  const accountActions = (html: string) => {
    const h2 = [...html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((m) => m[1]);
    expect(h2).toContain("Compte Google");
    const labels = buttons(html).map((b) => b.label);
    for (const label of [
      "Se déconnecter",
      "Se déconnecter partout",
      "Supprimer mon compte",
    ]) {
      expect(labels).toContain(label);
    }
  };

  it("the skeleton (no device, the store locked or failed) still has the account's actions", () => {
    const html = renderToStaticMarkup(
      <SnackbarProvider>
        <SettingsScreen data={null} version="0.1.0" discover={discover} />
      </SnackbarProvider>,
    );
    accountActions(html);
    expect(html).toContain("Chargement…");
    // The version is there for support, the store or not (settings.md).
    expect(text(html)).toContain("Pocket 0.1.0");
    // The store's rows wait: no start day, no default account, no export.
    // Their words hold their place, unseen and unread; nothing to press.
    const budget = html.slice(
      html.indexOf("Budget</h2>"),
      html.indexOf("Rappels</h2>"),
    );
    expect(budget).not.toMatch(/<select|<label|<button/);
    const labels = buttons(html).map((b) => b.label);
    expect(labels).not.toContain("Exporter en CSV");
    for (const words of [
      "Début du mois",
      "Compte par défaut",
      "Exporter en CSV",
    ])
      expect(html).toContain(`<span class="invisible">${words}</span>`);
    const shown = text(
      html.replace(/<span class="invisible">[^<]*<\/span>/g, ""),
    );
    expect(shown).not.toContain("Compte par défaut");
    expect(shown).not.toContain("Exporter en CSV");
  });

  it("while the store opens, the page has its title, Rappels and the account", () => {
    const html = renderToStaticMarkup(
      <LocalStoreProvider
        pocketId={"p" as Id}
        deviceId={"d" as Id}
        pinnedToday={data.today}
      >
        <MonthsStore>
          <SnackbarProvider>
            <SettingsRoute version="0.1.0" discover={discover} />
          </SnackbarProvider>
        </MonthsStore>
      </LocalStoreProvider>,
    );
    expect(html).toMatch(/<h1[^>]*>Réglages<\/h1>/);
    expect(text(html)).toContain(
      "Les rappels se règlent dans l’appli Android.",
    );
    accountActions(html);
    expect(text(html)).toContain("Pocket 0.1.0");
  });
});

it("opens Découvrir Pocket, whatever the store does (onboarding design)", () => {
  for (const html of [
    render(),
    inApp(<SettingsScreen data={null} version="0.1.0" discover={discover} />),
  ]) {
    expect(html).toMatch(/href="\/decouvrir"[^>]*>.*Découvrir Pocket/);
    expect(html).toContain("Le tour, et tout ce que Pocket sait faire");
  }
  // Where _Exporter_ lands from there.
  expect(render()).toContain('id="donnees"');
});
