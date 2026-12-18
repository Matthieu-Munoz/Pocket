import { ERROR_MESSAGES } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FormError } from "./form-error";

vi.mock("@/ui/pocket/use-online", () => ({ useOnline: () => true }));

describe("FormError (patterns § Saving states, 4)", () => {
  const html = renderToStaticMarkup(<FormError onRetry={() => {}} />);

  it("says the server sentence by default, as an alert, with Réessayer", () => {
    expect(html).toContain('role="alert"');
    expect(html).toContain(ERROR_MESSAGES.server);
    expect(html).toMatch(/>Réessayer<\/button>/);
  });

  it("puts the error colour on the icon only; the text stays onSurface", () => {
    expect(html).toMatch(/class="icon text-error"[^>]*>error</);
    expect(html).toMatch(
      /<p class="[^"]*text-on-surface[^"]*">Pocket ne répond/,
    );
  });
});

describe("Fields while saving (patterns § Saving states, 1: read-only, not disabled)", () => {
  it("NotesField, DateField and Select take readOnly and stay legible", async () => {
    const { NotesField } = await import("./notes-field");
    const { DateField } = await import("./date-field");
    const { Select } = await import("./select");
    const notes = renderToStaticMarkup(
      <NotesField label="Notes" value="Cadeau" onChange={() => {}} readOnly />,
    );
    expect(notes).toMatch(/<textarea[^>]*readonly=""/i);
    expect(notes).not.toContain("text-on-surface/38");
    const date = renderToStaticMarkup(
      <DateField label="Date" value={null} onChange={() => {}} readOnly />,
    );
    expect(date).toMatch(/<input[^>]*type="date"[^>]*readonly=""/i);
    const select = renderToStaticMarkup(
      <Select
        label="Fréquence"
        options={[{ value: "m", label: "Chaque mois" }]}
        readOnly
      />,
    );
    expect(select).toMatch(/<select[^>]*aria-readonly="true"/);
    expect(select).not.toMatch(/<select[^>]*\sdisabled=""/);
  });
});
