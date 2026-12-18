import {
  type IsoDate,
  type Line,
  type MonthKey,
  monthInputFor,
  newId,
  planPocket,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EditorTray, previewCreation, steppedAmount } from "./editor-parts";
import { LineEditor } from "./line-editor";
import { lineFormFromLine } from "./line-form";
import { previewLine } from "./line-preview";
import { WithLocalStore } from "./local-data.testing";

const DEC = "2026-12" as MonthKey;
const JAN = "2027-01" as MonthKey;
const TODAY = "2026-12-10" as IsoDate;
const local = new TestStore(exampleWorld, TODAY);
const input = monthInputFor(local.state, DEC);
const line = (name: string) => input.lines.find((l) => l.name === name) as Line;

describe("Plan amount-first editors", () => {
  it("uses the nearest tick across amount thresholds", () => {
    expect(steppedAmount(1349, -1)).toBe(1300);
    expect(steppedAmount(1349, 1)).toBe(1350);
    expect(steppedAmount(10000, 1)).toBe(10500);
    expect(steppedAmount(50000, -1)).toBe(49000);
    expect(steppedAmount(10, -1)).toBe(0);
  });

  function render(l: Line, prefillAmount?: number) {
    return renderToStaticMarkup(
      <WithLocalStore>
        <LineEditor
          input={input}
          today={TODAY}
          month={DEC}
          current={DEC}
          lineId={l.id}
          initial={lineFormFromLine(l)}
          title={l.name}
          accounts={[]}
          pots={input.pots}
          rules={input.rules}
          groups={input.groups}
          prefillAmount={prefillAmount}
          onSaved={() => {}}
          onClose={() => {}}
        />
      </WithLocalStore>,
    ).replace(/[  ]/g, " ");
  }
  it("starts with amount and step keys and hides save until changed", () => {
    const editor = render(line("Loyer"));
    expect(editor).toContain('aria-label="Diminuer"');
    expect(editor.indexOf(">Montant<")).toBeLessThan(editor.indexOf(">Quand<"));
    expect(editor.indexOf(">Plus d’options")).toBeLessThan(
      editor.indexOf(">Nom<"),
    );
    expect(editor).toContain("Logement, 848 €");
    expect(editor).not.toContain(">Enregistrer<");
    expect(editor).not.toContain("Dépensé,");
  });
  it("a prefilled reduction is pending confirmation, with a choice of scope and a new margin", () => {
    const editor = render(line("Cadeaux"), 10000);
    expect(editor).toContain("Dès décembre");
    expect(editor).toContain("Décembre seulement");
    // The lock's one tray (RC10, WP-07): the kit's plain segmented buttons.
    expect(editor).toContain('class="obj-tray');
    expect(editor).toMatch(
      /role="radiogroup"[^>]*aria-label="À partir de quand"|aria-label="À partir de quand"[^>]*role="radiogroup"/,
    );
    expect(editor).not.toContain("aria-pressed");
    expect(editor).toContain("Marge de décembre");
    expect(editor).toContain(">Enregistrer<");
    expect(editor).not.toContain("Prévoir ");
    expect(line("Cadeaux").amount).toBe(12000);
  });
  it("on a weekly line, a one-month rate produces the same cents as Save", () => {
    const l = line("Courses");
    const form = { ...lineFormFromLine(l), amount: 4000 };
    const proposed = previewLine(input, form, l.id, TODAY, true, false);
    const store = new TestStore(exampleWorld, TODAY);
    const outcome = store.run({
      type: "line.patch",
      id: l.id,
      body: { amount: 4000 },
      scope: { month: DEC, only: true },
    });
    expect(outcome).not.toHaveProperty("error");
    expect(proposed?.pocket).toEqual(
      planPocket(monthInputFor(store.state, DEC)),
    );
    expect(store.state.get("line", l.id)?.amount).toBe(l.amount);
  });
  it("a January split leaves December unchanged and previews the correct first payment without writing", () => {
    const id = newId();
    const forecast = previewCreation(
      local.state,
      input,
      TODAY,
      id,
      {
        type: "instalment.create",
        body: {
          id,
          name: "Ordinateur",
          count: 4,
          total: 89999,
          groupId: line("Loyer").groupId,
          firstMonth: JAN,
          dueDay: 5,
          accountId: null,
        },
      },
      JAN,
    );
    expect(forecast?.pocket).toEqual(planPocket(input));
    expect(forecast?.first.margin).toBe(
      planPocket(monthInputFor(local.state, JAN)).margin - 22500,
    );
    expect(local.state.get("line", id)).toBeNull();
  });
  it("a future one-off previews its own month and leaves the board unchanged", () => {
    const form = {
      ...lineFormFromLine(line("Loyer")),
      frequency: "once" as const,
      onceMonth: JAN,
      amount: 12000,
    };
    const preview = previewLine(input, form, newId(), TODAY, false, false);
    expect(preview?.pocket).toEqual(planPocket(input));
    expect(preview?.displayMonth).toBe(JAN);
    expect(preview?.displayPocket?.margin).toBe(
      planPocket(monthInputFor(local.state, JAN)).margin - 12000,
    );
  });
});

describe("EditorTray scope choice", () => {
  const tray = (zero: boolean) =>
    renderToStaticMarkup(
      <EditorTray
        formId="f"
        month={JAN}
        current={DEC}
        pocket={null}
        only={zero}
        setOnly={() => {}}
        zero={zero}
        saving={false}
        cancel={() => {}}
      />,
    );

  it("offers Dès janvier and Janvier seulement for a changed amount", () => {
    const html = tray(false);
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain(">Dès janvier<");
    expect(html).toContain(">Janvier seulement<");
  });

  // plan.md § Fields: zero skips the month, so there is nothing to choose,
  // and a segment is never disabled (pocket-controls § Segmented buttons).
  it("at 0 offers no choice that would do nothing", () => {
    const html = tray(true);
    expect(html).not.toContain('role="radiogroup"');
    expect(html).not.toContain("Dès janvier");
  });
});
