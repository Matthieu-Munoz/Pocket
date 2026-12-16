import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button } from "./button";
import { DateField } from "./date-field";
import { MoneyField } from "./money-field";
import { NotesField } from "./notes-field";
import { SearchField } from "./search-field";
import { Select } from "./select";
import { TextField } from "./text-field";

const errorIcons = (html: string) => (html.match(/>error</g) ?? []).length;

describe("the € suffix (03-typography § Amount styles)", () => {
  it("is upright, in the pencil colour only", () => {
    const html = renderToStaticMarkup(
      <MoneyField label="Montant" value={15500} onValueChange={() => {}} />,
    );
    const euro = /<span[^>]*class="([^"]*)"[^>]*>€<\/span>/.exec(html)?.[1];
    expect(euro).toContain("num-ink");
    expect(euro).toContain("text-pencil");
    expect(euro).not.toContain("num-pencil");
  });
});

describe("FieldFrame spacing (pocket-controls § Text field family, Tokens)", () => {
  it("sets space.2 from the label to the field and space.1 to the message", () => {
    const html = renderToStaticMarkup(
      <TextField label="Nom" supportingText="Visible dans le plan." />,
    );
    expect(html).not.toMatch(/class="flex w-full flex-col gap-2/);
    expect(html).toMatch(/<label[^>]*class="[^"]*\bmb-2\b/);
    expect(html).toMatch(/<div class="[^"]*\bmt-1\b[^"]*"><p id=/);
  });
});

describe("error icon at the end of every field in error (10-accessibility § Forms)", () => {
  it("keeps it next to a trailing control (DateField)", () => {
    const html = renderToStaticMarkup(
      <DateField
        label="Date"
        value={null}
        onChange={() => {}}
        errorText="Choisis une date"
      />,
    );
    expect(errorIcons(html)).toBe(1);
    expect(html.indexOf(">error<")).toBeLessThan(
      html.indexOf("calendar_today"),
    );
  });

  it("shows it on a select in error", () => {
    const html = renderToStaticMarkup(
      <Select
        label="Fréquence"
        options={[{ value: "m", label: "Tous les mois" }]}
        errorText="Choisis une fréquence"
      />,
    );
    expect(errorIcons(html)).toBe(1);
  });

  it("is absent without an error", () => {
    expect(errorIcons(renderToStaticMarkup(<TextField label="Nom" />))).toBe(0);
  });
});

describe("NotesField (pocket-controls § Text field family, Notes)", () => {
  const html = renderToStaticMarkup(
    <NotesField
      label="Description (facultatif)"
      value=""
      hint="Ajouter une description"
      onChange={() => {}}
    />,
  );

  it("grows to 4 lines, then scrolls", () => {
    expect(html).toContain("max-h-[calc(4lh+1.5rem)]");
    expect(html).toContain("overflow-y-auto");
  });

  it("shows its hint only while empty and focused", () => {
    expect(html).toContain('placeholder="Ajouter une description"');
    expect(html).toContain("placeholder:text-transparent");
    expect(html).toContain("focus:placeholder:text-on-surface-variant");
  });
});

describe("SearchField landmark (pocket-controls § Text field family, Accessibility)", () => {
  it("sits in a search landmark", () => {
    const html = renderToStaticMarkup(
      <SearchField
        label="Rechercher une opération"
        value=""
        onChange={() => {}}
        onClear={() => {}}
      />,
    );
    expect(html).toMatch(/^<search/);
  });

  it("shows Effacer's plain tooltip: the button has no visible label", () => {
    const html = renderToStaticMarkup(
      <SearchField
        label="Rechercher une opération"
        value="véto"
        onChange={() => {}}
        onClear={() => {}}
      />,
    );
    expect(html).toMatch(/pocket-tooltip[^>]*>Effacer</);
  });
});

describe("Select (pocket-controls § Text field family)", () => {
  const html = renderToStaticMarkup(
    <Select
      label="Fréquence"
      options={[{ value: "m", label: "Tous les mois" }]}
    />,
  );
  it("opts into the customizable select where supported", () => {
    expect(html).toMatch(/<select[^>]*class="[^"]*\bpocket-select\b/);
  });

  it("turns expand_more while open, only without reduced motion", () => {
    expect(html).toMatch(
      /class="[^"]*pocket-select-icon[^"]*"[^>]*>expand_more</,
    );
  });
});

describe("Button saving state (patterns § Saving states)", () => {
  it("announces Enregistrement… once, from a live region that is always there", () => {
    const idle = renderToStaticMarkup(
      <Button loading={false}>Enregistrer</Button>,
    );
    expect(idle).toMatch(/<span[^>]*aria-live="polite"[^>]*><\/span>/);
    const busy = renderToStaticMarkup(<Button loading>Enregistrer</Button>);
    expect(busy).toMatch(/aria-live="polite"[^>]*>Enregistrement…<\/span>/);
  });

  it("keeps the name and the medium icon slot while busy", () => {
    const busy = renderToStaticMarkup(
      <Button size="medium" icon="add" loading>
        Ajouter
      </Button>,
    );
    expect(busy).toContain('aria-busy="true"');
    expect(busy).toContain('aria-disabled="true"');
    expect(busy).toContain("pending-slot");
    expect(busy).toContain("Ajouter");
    const plain = renderToStaticMarkup(<Button loading>Enregistrer</Button>);
    expect(plain).not.toContain("invisible");
    expect(plain).toContain("pending-content");
  });

  it("adds no live region to buttons that never save", () => {
    expect(renderToStaticMarkup(<Button>Continuer</Button>)).not.toContain(
      "aria-live",
    );
  });
});

describe("Trailing buttons' tooltips (no overflow at the window's edge)", () => {
  it("opens them end-aligned inside the field", async () => {
    const { TextField } = await import("./text-field");
    const { IconButton } = await import("./icon-button");
    const { TOOLTIPS_END } = await import("./tooltip");
    const html = renderToStaticMarkup(
      <TextField
        label="Nom"
        defaultValue=""
        trailing={<IconButton icon="close" label="Effacer" />}
      />,
    );
    expect(html).toContain(TOOLTIPS_END.replaceAll("&", "&amp;"));
  });
});
