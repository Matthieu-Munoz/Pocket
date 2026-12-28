import { fieldLook, type IsoDate } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DateField, readDate, stepDate } from "./date-field";
import { DialogSelect } from "./dialog-select";
import { fieldClasses, splitOptional } from "./field-frame";
import { MoneyField } from "./money-field";
import { NotesField } from "./notes-field";
import { SearchField } from "./search-field";
import { Select } from "./select";
import { TextField } from "./text-field";

const at = { focused: false, error: false, disabled: false };
const classes = (s: string) => s.split(" ").filter(Boolean);

describe("fieldClasses", () => {
  it("rests white with the 1.5dp field border", () => {
    const { box, label } = fieldClasses(fieldLook(at));
    expect(classes(box)).toEqual(
      expect.arrayContaining([
        "bg-field",
        "border-field-border",
        "border-(length:--spacing-field-border)",
      ]),
    );
    expect(box).not.toMatch(/\bring-/);
    expect(label).toBe("text-on-surface");
  });

  it("darkens the border on hover", () => {
    expect(
      classes(fieldClasses(fieldLook({ ...at, hovered: true })).box),
    ).toContain("border-on-surface-variant");
  });

  it("turns Encre with the focus halo when focused", () => {
    const { box, label } = fieldClasses(fieldLook({ ...at, focused: true }));
    expect(classes(box)).toEqual(
      expect.arrayContaining([
        "border-primary",
        "border-2",
        "ring-(length:--spacing-focus-halo)",
        "ring-focus-halo",
      ]),
    );
    expect(label).toBe("text-primary");
  });

  it("keeps the error border and an errorContainer halo when focused in error", () => {
    const error = fieldClasses(fieldLook({ ...at, error: true }));
    expect(classes(error.box)).toEqual(
      expect.arrayContaining(["border-error", "border-2"]),
    );
    expect(error.box).not.toMatch(/\bring-/);
    const focused = fieldClasses(
      fieldLook({ ...at, error: true, focused: true }),
    );
    expect(classes(focused.box)).toEqual(
      expect.arrayContaining([
        "border-error",
        "border-2",
        "ring-error-container",
      ]),
    );
    expect(focused.label).toBe("text-on-surface");
  });

  it("drops the border and fills surfaceContainer when disabled", () => {
    const { box, label } = fieldClasses(
      fieldLook({ ...at, disabled: true, focused: true }),
    );
    expect(classes(box)).toEqual(
      expect.arrayContaining(["border-0", "bg-surface-container"]),
    );
    expect(box).not.toContain("bg-field");
    expect(label).toBe("text-on-surface/38");
  });
});

describe("splitOptional", () => {
  it("sets the (facultatif) suffix apart", () => {
    expect(splitOptional("Description (facultatif)")).toEqual([
      "Description",
      "(facultatif)",
    ]);
    expect(splitOptional("Nom")).toEqual(["Nom", null]);
  });
});

describe("TextField", () => {
  it("puts the label above the field", () => {
    const html = renderToStaticMarkup(<TextField label="Nom" />);
    expect(html.indexOf("<label")).toBeLessThan(html.indexOf("<input"));
    expect(html).toContain("text-label-large");
    expect(html).toContain("min-h-text-field");
    expect(html).toContain("rounded-medium");
  });

  it("keeps aria-invalid, aria-describedby and a polite live region", () => {
    const html = renderToStaticMarkup(
      <TextField id="nom" label="Nom" errorText="Donne un nom à cette ligne" />,
    );
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="nom-support"');
    expect(html).toMatch(/id="nom-support"[^>]*aria-live="polite"/);
    expect(html).toContain("Donne un nom à cette ligne");
    expect(html).toContain("border-error");
  });

  it("describes by the supporting text, without aria-invalid", () => {
    const html = renderToStaticMarkup(
      <TextField id="d" label="Description" supportingText="Visible ici" />,
    );
    expect(html).not.toContain("aria-invalid");
    expect(html).toContain('aria-describedby="d-support"');
  });

  it("prints (facultatif) in pencil", () => {
    const html = renderToStaticMarkup(
      <TextField label="Description (facultatif)" />,
    );
    expect(html).toMatch(/text-pencil[^>]*>\(facultatif\)/);
  });
});

describe("MoneyField", () => {
  it("sets amounts in the amount style, € in pencil", () => {
    const html = renderToStaticMarkup(
      <MoneyField label="Montant" value={15500} onValueChange={() => {}} />,
    );
    expect(html).toContain("amount-field ");
    expect(html).toContain("text-end");
    expect(html).toMatch(/text-pencil[^>]*>€/);
  });

  it("in a row: its size there, named out of sight, no room kept under it", () => {
    const html = renderToStaticMarkup(
      <MoneyField
        inRow
        id="solde"
        label="Livret A"
        value={15500}
        onValueChange={() => {}}
      />,
    );
    expect(html).toMatch(/<label for="solde" class="sr-only"/);
    expect(html).toMatch(/^<div class="[^"]*w-32\.5 shrink-0/);
    expect(html).toContain("min-h-11.5");
    expect(html).not.toMatch(/min-h-text-field|min-h-4|amount-field/);
    expect(html).toMatch(/<input[^>]*class="[^"]*\btext-amount-account\b/);
    expect(html).toMatch(/text-amount-body[^>]*>€/);
  });

  it("makes a form's main amount larger", () => {
    const html = renderToStaticMarkup(
      <MoneyField
        main
        label="Montant"
        value={15500}
        onValueChange={() => {}}
      />,
    );
    expect(html).toContain("amount-field-main");
  });
});

describe("FieldFrame motion (06-motion § Touch reactions, Text field)", () => {
  const html = renderToStaticMarkup(<TextField label="Nom" />);

  it("fades the border, its width and the halo with effects-fast, reduced motion included", () => {
    expect(html).toContain(
      "transition-[border-color,border-width,box-shadow] duration-(--duration-effects-fast) ease-(--easing-effects-fast)",
    );
    expect(html).not.toContain("motion-safe:");
  });

  it("fades the label's colour too", () => {
    expect(html).toMatch(/<label[^>]*class="[^"]*\btransition-colors\b/);
  });
});

describe("Select", () => {
  it("has the same anatomy, label above", () => {
    const html = renderToStaticMarkup(
      <Select
        label="Fréquence"
        options={[{ value: "monthly", label: "Tous les mois" }]}
      />,
    );
    expect(html.indexOf("<label")).toBeLessThan(html.indexOf("<select"));
    expect(html).toContain("bg-field");
  });
});

describe("DateField", () => {
  it("is a native date input with its max", () => {
    const html = renderToStaticMarkup(
      <DateField
        label="Date"
        value={"2026-12-10" as IsoDate}
        max={"2026-12-31" as IsoDate}
        onChange={() => {}}
      />,
    );
    expect(html).toContain('type="date"');
    expect(html).toContain('value="2026-12-10"');
    expect(html).toContain('max="2026-12-31"');
  });

  it("ends with a calendar_today icon button named Choisir une date (pocket-controls § Text field family)", () => {
    const html = renderToStaticMarkup(
      <DateField label="Date" value={null} onChange={() => {}} />,
    );
    expect(html).toMatch(/<button[^>]*aria-label="Choisir une date"/);
    expect(html).toContain(">calendar_today<");
    // The browser's own indicator would be a second calendar icon.
    expect(html).toContain("[&amp;::-webkit-calendar-picker-indicator]:hidden");
  });

  it("disables the calendar button with the field", () => {
    const html = renderToStaticMarkup(
      <DateField label="Date" value={null} disabled onChange={() => {}} />,
    );
    expect(html).toMatch(
      /<button[^>]*disabled=""[^>]*aria-label="Choisir une date"|<button[^>]*aria-label="Choisir une date"[^>]*disabled=""/,
    );
  });
});

describe("readDate", () => {
  const today = "2026-12-10" as IsoDate;

  it("passes a complete day on or before max", () => {
    expect(readDate("2026-12-10", today)).toEqual({
      kind: "day",
      day: "2026-12-10",
    });
    expect(readDate("2026-11-30", today)).toEqual({
      kind: "day",
      day: "2026-11-30",
    });
  });

  it("refuses a day typed past max with the book's error (09-content § Errors)", () => {
    expect(readDate("2026-12-25", today)).toEqual({
      kind: "future",
      error: "La date ne peut pas être dans le futur",
    });
    expect(readDate("2027-01-01", today).kind).toBe("future");
  });

  it("waits on cleared or half-typed values", () => {
    expect(readDate("", today)).toEqual({ kind: "incomplete" });
    expect(readDate("2026-12", today)).toEqual({ kind: "incomplete" });
  });

  it("passes any complete day when there is no max", () => {
    expect(readDate("2030-01-01", undefined)).toEqual({
      kind: "day",
      day: "2030-01-01",
    });
  });
});

describe("stepDate (what DateField does with each input and blur)", () => {
  const max = "2026-12-10" as IsoDate;
  const refused = "La date ne peut pas être dans le futur";

  it("hands a valid day on, with no invalid report while nothing was refused", () => {
    expect(stepDate(null, { type: "input", value: "2026-12-01" }, max)).toEqual(
      { draft: null, day: "2026-12-01" },
    );
  });

  it("reports a refused day once, keeps it in the field, and hands nothing on", () => {
    expect(stepDate(null, { type: "input", value: "2026-12-25" }, max)).toEqual(
      { draft: "2026-12-25", invalid: refused },
    );
    // Another future day while already refused: no second report.
    expect(
      stepDate("2026-12-25", { type: "input", value: "2026-12-26" }, max),
    ).toEqual({ draft: "2026-12-26" });
  });

  it("clears the report when the refused day becomes valid", () => {
    expect(
      stepDate("2026-12-25", { type: "input", value: "2026-12-05" }, max),
    ).toEqual({ draft: null, day: "2026-12-05", invalid: null });
  });

  it("clears the report when the refused day is erased", () => {
    expect(stepDate("2026-12-25", { type: "input", value: "" }, max)).toEqual({
      draft: "",
      invalid: null,
    });
  });

  it("keeps a refused day on blur, and drops a half-typed one", () => {
    expect(stepDate("2026-12-25", { type: "blur" }, max)).toEqual({
      draft: "2026-12-25",
    });
    expect(stepDate("2026-12", { type: "blur" }, max)).toEqual({ draft: null });
  });
});

describe("SearchField", () => {
  it("in a header: no supporting row, the lock's 48px pill (WT5, WT21)", () => {
    const html = renderToStaticMarkup(
      <SearchField
        label="Rechercher une opération"
        size="header"
        hideSupporting
        value=""
        onChange={() => {}}
        onClear={() => {}}
      />,
    );
    expect(html).not.toContain("-support");
    expect(html).toContain("min-h-touch-target");
    expect(html).not.toContain("min-h-text-field");
    const plain = renderToStaticMarkup(
      <SearchField
        label="Rechercher une opération"
        value=""
        onChange={() => {}}
        onClear={() => {}}
      />,
    );
    expect(plain).toContain("-support");
    expect(plain).toContain("min-h-text-field");
  });

  it("is a pill named by its label, with Effacer while filled", () => {
    const empty = renderToStaticMarkup(
      <SearchField
        label="Rechercher une opération"
        value=""
        onChange={() => {}}
        onClear={() => {}}
      />,
    );
    expect(empty).toContain("rounded-full");
    expect(empty).toContain('aria-label="Rechercher une opération"');
    expect(empty).not.toContain('aria-label="Effacer"');
    const filled = renderToStaticMarkup(
      <SearchField
        label="Rechercher une opération"
        value="vétérinaire"
        onChange={() => {}}
        onClear={() => {}}
      />,
    );
    expect(filled).toContain('aria-label="Effacer"');
  });
});

describe("NotesField", () => {
  it("is a textarea with the field anatomy and its length", () => {
    const html = renderToStaticMarkup(
      <NotesField
        label="Description (facultatif)"
        value="Cadeau"
        maxLength={200}
        onChange={() => {}}
      />,
    );
    expect(html).toContain("<textarea");
    expect(html).toContain('maxLength="200"');
    expect(html).toContain("6 / 200");
  });
});

// The dense field (pocket-controls § Text field family, Dense): 40px on
// mouse-first web, its label inline before the value; on touch the
// standard field. Today only the check-in's balance (Phase 6 nit).
describe("the dense field", () => {
  const html = renderToStaticMarkup(
    <MoneyField
      id="bank"
      label="Solde affiché par ta banque"
      value={null}
      dense
      onValueChange={() => {}}
    />,
  );

  it("is 40px tall with a fine pointer, the standard height on touch", () => {
    expect(html).toContain("pointer-fine:min-h-text-field-dense");
    expect(html).toContain("min-h-text-field ");
  });

  it("moves its label inline, before the value, with a fine pointer", () => {
    const above = /<label[^>]*for="bank"[^>]*class="([^"]*)"/.exec(html)?.[1];
    expect(above).toContain("pointer-fine:sr-only");
    expect(html).toMatch(
      /<span aria-hidden="true" class="[^"]*hidden[^"]*pointer-fine:inline[^"]*text-body-medium[^"]*text-on-surface-variant[^"]*">Solde affiché par ta banque<\/span>/,
    );
  });

  it("is the standard field without `dense`", () => {
    const plain = renderToStaticMarkup(
      <MoneyField
        id="m"
        label="Montant"
        value={null}
        onValueChange={() => {}}
      />,
    );
    expect(plain).not.toContain("pointer-fine:");
  });
});

// A select-like trigger that opens a dialog (settings.md § Web layout: the
// start day's `[ Le 5 ▾ ]`; Phase 6 web-settings nit: it was a button).
describe("DialogSelect", () => {
  const html = renderToStaticMarkup(
    <DialogSelect
      id="start"
      label="Début du mois"
      aria-label="Début du mois, le 5."
      value="Le 5"
      onOpen={() => {}}
    />,
  );

  it("is a button in the field anatomy that says it opens a dialog", () => {
    expect(html).toMatch(/<label[^>]*for="start"/);
    expect(html).toMatch(
      /<button type="button" id="start" aria-haspopup="dialog" aria-label="Début du mois, le 5\."/,
    );
    expect(html).toContain("min-h-text-field");
    expect(html).toContain(">Le 5<");
    expect(html).toContain("expand_more");
  });
});
