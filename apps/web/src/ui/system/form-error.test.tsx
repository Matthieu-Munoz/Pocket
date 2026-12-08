import { ERROR_MESSAGES } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FormError } from "./form-error";
import { fieldsToFix, focusFirstInvalid } from "./form-errors";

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
    expect(html).toMatch(/<p class="[^"]*text-on-surface[^"]*">Le serveur/);
  });
});

describe("Errors to fix on submit (patterns § Saving states, Accessibility)", () => {
  it("counts the fields to fix: [n] champs à corriger", () => {
    expect(fieldsToFix(2)).toBe("2 champs à corriger");
    expect(fieldsToFix(1)).toBe("1 champ à corriger");
  });

  it("focuses the first invalid field and returns how many there are", () => {
    const first = { focus: vi.fn() };
    const second = { focus: vi.fn() };
    const root = {
      querySelectorAll: () => [first, second],
    } as unknown as ParentNode;
    expect(focusFirstInvalid(root)).toBe(2);
    expect(first.focus).toHaveBeenCalledOnce();
    expect(second.focus).not.toHaveBeenCalled();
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
