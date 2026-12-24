import {
  type ComptesSelection,
  comptesPage,
  formatMonth,
  type Id,
  type MonthKey,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { accountActivity } from "./comptes-links";
import {
  type ComptesBarProps,
  ComptesSections,
  LoanTrial,
} from "./comptes-sections";
import { subjectSections } from "./subject-menu";

vi.mock("next/navigation", () => ({
  usePathname: () => "/accounts",
  useRouter: () => ({ push() {} }),
}));

const bank = X.accounts.livretA;
const voyage = X.pots.voyage;
const auto = X.accounts.pretAuto;
const split = X.lines.ordinateur;

function required<T>(row: T | null | undefined): T {
  if (row === null || row === undefined)
    throw new Error("Missing row in the Comptes fixture");
  return row;
}

const state = stateFromWorld({ ...W, baselineExcludes: [] });
function view(choice?: ComptesSelection) {
  return comptesPage(state, W.today, choice).view;
}

function render(data = view(), openLoan: Id | null = null, from = state) {
  const bars: ComptesBarProps[] = [];
  const onToggleLoan = vi.fn();
  const html = renderToStaticMarkup(
    <ComptesSections
      view={data}
      openLoan={openLoan}
      onToggleLoan={onToggleLoan}
      onCreatePot={vi.fn()}
      onSheet={vi.fn()}
      loanMenu={(id) =>
        subjectSections(from, W.today, { kind: "loan", id }, vi.fn())
      }
      onKeepPayment={vi.fn()}
      drawPot={(pot) => <span data-level={pot.level} />}
      renderBar={(bar) => {
        bars.push(bar);
        return (
          <>
            <button
              type="button"
              aria-expanded={bar.open}
              aria-label={bar.row.spoken}
            >
              {bar.row.name}
            </button>
            {bar.open && bar.children}
          </>
        );
      }}
    />,
  );
  return { html, bars, onToggleLoan };
}

it("makes the only savings account the heading, then offers its pots and loose money", () => {
  const data = view({ kind: "account", id: bank });
  const { html } = render(data);
  const account = required(data.savings.accounts[0]);
  expect(
    html.match(new RegExp(`href="/accounts#account=${bank}"`, "g")),
  ).toHaveLength(1);
  expect(html).toContain(
    `<span class="sr-only">Épargne, ${account.spoken}</span>`,
  );
  expect(html).toContain('aria-current="page"');
  expect(html).toContain('data-level="0.6"');
  expect(html).toContain(required(account.pots[0]).spoken);
  expect(html).toContain(account.looseSpoken);
  expect(html).toContain("Répartir");
  expect(html).not.toContain("Créer une poche");
});

it("shows every pot without Home's six-pot limit and marks only the open detail", () => {
  const data = view({ kind: "pot", id: voyage });
  const pots = required(data.savings.accounts[0]).pots;
  for (const id of Object.values(X.lines).slice(0, 5))
    pots.push({ ...required(pots[0]), id });
  const { html } = render(data);
  expect(html.match(/href="\/accounts#pot=/g)).toHaveLength(pots.length);
  const currents = html.match(/<a [^>]*aria-current="page"[^>]*>/g);
  expect(currents).toHaveLength(1);
  expect(currents?.[0]).toContain(`/accounts#pot=${voyage}`);
});

it("groups each account with its own pots or empty prompt under one total", () => {
  const data = view();
  const first = required(data.savings.accounts[0]);
  data.savings.accounts.push({
    ...first,
    id: X.accounts.especes,
    name: "Livret B",
    balance: 0,
    amount: "0 €",
    spoken: "Livret B, zéro euro",
    pots: [],
    loose: 0,
    allocate: false,
  });
  const { html } = render(data);
  expect(html).toContain(data.savings.total.spoken);
  expect(html.indexOf("Livret A")).toBeLessThan(html.indexOf("Répartir"));
  expect(html.indexOf("Répartir")).toBeLessThan(html.indexOf("Livret B"));
  expect(html.indexOf("Livret B")).toBeLessThan(
    html.indexOf("Créer une poche"),
  );
  expect(html.match(/Répartir/g)).toHaveLength(1);
});

it("shows the empty pocket even with no savings account, without an empty debt section", () => {
  const data = view();
  data.savings.accounts = [];
  data.debts = null;
  const { html, bars } = render(data);
  expect(html).toContain("Créer une poche");
  expect(html).toContain("Mets de côté, projet par projet.");
  expect(html).not.toContain(data.savings.total.text);
  expect(html).not.toContain("Prêts");
  expect(bars).toHaveLength(0);
});

it("explains an overfilled account without offering to allocate anything", () => {
  const data = comptesPage(
    stateFromWorld({
      ...W,
      accounts: W.accounts.map((a) =>
        a.id === bank ? { ...a, startingBalance: 0 } : a,
      ),
    }),
    W.today,
  ).view;
  const { html } = render(data);
  expect(html).toContain("Les poches dépassent le solde");
  expect(html).not.toContain("Répartir");
});

it("opens only the requested loan, with its plan line, all-period payments and local tries", () => {
  const data = view();
  const { html, bars, onToggleLoan } = render(data, auto);
  expect(bars.filter((b) => b.open).map((b) => b.row.id)).toEqual([auto]);
  expect(html).toContain(required(data.debts).total.spoken);
  expect(html).toContain("Corriger le reste");
  expect(html).toContain("Modifier la mensualité");
  expect(html).toContain("Supprimer");
  expect(html).toContain(`/plan#line=${X.lines.pretAuto}`);
  expect(html).toContain(
    accountActivity({ kind: "line", id: X.lines.pretAuto }).replaceAll(
      "&",
      "&amp;",
    ),
  );
  expect(html.match(/role="radio"/g)).toHaveLength(3);
  expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
  expect(html).toContain('aria-live="polite"');
  expect(html).toContain("Fini en");
  expect(html).not.toContain("Calcul sans les intérêts");
  const other = required(bars.find((b) => b.row.id === split));
  other.onToggle();
  expect(onToggleLoan).toHaveBeenCalledWith(split);
});

it("announces the chosen estimate and falls back when that try disappears", () => {
  const row = required(view().debts?.rows.find((r) => r.id === auto));
  const trial = required(row.trials[0]);
  const selected = String(trial.payment);
  const before = renderToStaticMarkup(
    <LoanTrial
      row={row}
      selected={selected}
      onChange={vi.fn()}
      onKeep={vi.fn()}
    />,
  );
  // The sentence, its date in bold (FY-03).
  expect(words(before)).toContain(trial.result);
  expect(before).toContain(
    `<b class="font-semibold text-ink">${formatMonth(trial.end, "short")}</b>`,
  );
  expect(before).toContain(trial.spoken);
  expect(before).toContain(trial.note);
  // Kept only once another amount is tried (AC-29).
  expect(before).toContain(required(trial.keep).spoken);
  const after = renderToStaticMarkup(
    <LoanTrial
      row={{ ...row, trials: [], trialPrompt: null }}
      selected={selected}
      onChange={vi.fn()}
      onKeep={vi.fn()}
    />,
  );
  expect(words(after)).toContain(row.result);
  expect(after).not.toContain("Calcul sans les intérêts");
  expect(after).not.toContain('role="radio"');
  expect(after).not.toContain("Garder ");
});

it("sends a split purchase to its line and never gives it loan controls", () => {
  const { html } = render(view(), split);
  expect(html).toContain("2 paiements sur 4");
  expect(html).toContain("Voir la ligne");
  expect(html).toContain(`/plan#line=${split}`);
  expect(html).not.toContain("Corriger le reste");
  expect(html).not.toContain("Et si tu payais");
  expect(html).not.toContain("Modifier la mensualité");
});

it("reports a different plan end once, inside the open panel", () => {
  const lines = W.lines.map((line) =>
    line.id === X.lines.pretAuto
      ? { ...line, endMonth: "2028-05" as MonthKey }
      : line,
  );
  const data = comptesPage(stateFromWorld({ ...W, lines }), W.today).view;
  const notice = "Dans ton plan, il s’arrête en mai 2028.";
  expect(render(data).html).not.toContain(notice);
  expect(render(data, auto).html.split(notice)).toHaveLength(2);
});

it("keeps an unknown start as an outline with no imaginary date or payment actions", () => {
  const lines = W.lines.filter((line) => line.id !== X.lines.pretAuto);
  const from = stateFromWorld({ ...W, lines });
  const { html, bars } = render(comptesPage(from, W.today).view, auto, from);
  expect(bars.find((bar) => bar.open)?.row).toMatchObject({
    level: null,
    endLabel: null,
  });
  expect(html).toContain("Corriger le reste");
  expect(html).not.toContain("Paiements");
  expect(html).toContain("Ajouter la mensualité");
  expect(html).not.toContain("Modifier la mensualité");
  expect(html).not.toContain("Fini en");
  expect(html).not.toContain('role="radio"');
});

it("keeps a paid loan full until it is archived and hides the try", () => {
  const accounts = W.accounts.map((account) =>
    account.id === auto ? { ...account, startingBalance: 21600 } : account,
  );
  const data = comptesPage(stateFromWorld({ ...W, accounts }), W.today).view;
  const { html, bars } = render(data, auto);
  expect(bars.find((bar) => bar.open)?.row).toMatchObject({
    level: 1,
    endLabel: "remboursé",
  });
  expect(html).toContain("Prêt auto, remboursé");
  expect(html).not.toContain("Il reste");
  expect(html).not.toContain('role="radio"');
});

it("ends an open loan's action row with its menu (WM10, FC-10)", () => {
  const { html } = render(view(), auto);
  expect(html).toMatch(/calendar_view_month<\/span>Les mois à venir/);
  const menu = html.indexOf("data-row-menu");
  expect(menu).toBeGreaterThan(-1);
  // The menu ends the row, after its buttons, as on Android.
  expect(menu).toBeGreaterThan(html.indexOf("Corriger le reste"));
});

/** The markup's text, tags dropped. */
function words(html: string) {
  return html.replace(/<[^>]+>/g, "");
}
