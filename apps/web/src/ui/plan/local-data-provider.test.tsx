import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LocalDataProvider, useLocalToday, useRun } from "./local-data";

function Page() {
  const today = useLocalToday();
  const run = useRun();
  return (
    <p>
      La page {today} {typeof run}
    </p>
  );
}

describe("LocalDataProvider", () => {
  it("renders the pages without a store when the browser has no device yet (keys-ux registers it)", () => {
    const html = renderToStaticMarkup(
      <LocalDataProvider
        pocketId={"01939a00-0000-7000-8000-0000000000aa" as never}
        deviceId={null}
        devKey={null}
        pinnedToday={"2026-12-10" as never}
      >
        <Page />
      </LocalDataProvider>,
    );
    expect(html).toBe("<p>La page 2026-12-10 function</p>");
  });

  it("renders the pages signed out (no Pocket) too", () => {
    const html = renderToStaticMarkup(
      <LocalDataProvider
        pocketId={null}
        deviceId={null}
        devKey={null}
        pinnedToday={null}
      >
        <p>Connexion</p>
      </LocalDataProvider>,
    );
    expect(html).toBe("<p>Connexion</p>");
  });
});
