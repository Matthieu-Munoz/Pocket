import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { GroupEditorDialog } from "./group-editor";

vi.mock("@/ui/system/dialog", () => ({
  Dialog: ({ children }: { children: unknown }) => children,
}));

const draw = (color: "ardoise" | "menthe") =>
  renderToStaticMarkup(
    <GroupEditorDialog
      open
      isNew
      initial={{ name: "", icon: "cottage", color }}
      others={[
        { name: "Transport", icon: "directions_car", color: "bleuet" },
        { name: "Logement", icon: "cottage", color: "ardoise" },
      ]}
      onClose={() => {}}
      onSave={() => {}}
    />,
  );

/** Each color's row, by its radio's value. */
const row = (html: string, color: string) =>
  html.split("<label").find((part) => part.includes(`value="${color}"`)) ?? "";

describe("the group editor's colors (plan.md § Group editor)", () => {
  it("marks the taken ones and says who has them", () => {
    const html = draw("menthe");
    expect(row(html, "bleuet")).toContain("data-taken");
    expect(row(html, "bleuet")).toContain("déjà utilisée par Transport");
    expect(row(html, "corail")).not.toContain("data-taken");
    expect(row(html, "corail")).not.toContain("déjà utilisée");
    expect(html).toContain("Une icône marque une couleur déjà prise.");
  });

  it("says who has the chosen one under the swatches", () => {
    expect(draw("ardoise")).toContain("Déjà utilisée par Logement.");
  });
});
