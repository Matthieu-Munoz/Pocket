// A settings row that needs the connection (patterns § The save button):
// offline it is disabled and says why (SY-10).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ListRow } from "./list-row";

const online = vi.hoisted(() => ({ value: true }));
vi.mock("@/ui/pocket/use-online", () => ({ useOnline: () => online.value }));

const row = (writes: boolean, connected: boolean) => {
  online.value = connected;
  return renderToStaticMarkup(
    <ListRow icon="logout" writes={writes}>
      Se déconnecter
    </ListRow>,
  );
};

describe("a row that needs the connection", () => {
  it("offline: disabled, Disponible en ligne under its label", () => {
    const html = row(true, false);
    expect(html).toContain('disabled=""');
    expect(html).toMatch(/Se déconnecter<span[^>]*>Disponible en ligne</);
  });

  it("online, or a row that works offline: no reason to give", () => {
    expect(row(true, true)).not.toContain("Disponible en ligne");
    const local = row(false, false);
    expect(local).not.toContain("Disponible en ligne");
    expect(local).not.toContain('disabled=""');
  });
});
