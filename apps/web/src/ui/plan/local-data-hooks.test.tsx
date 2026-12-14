import type { Id, IsoDate } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LocalStoreHost, LocalStoreProvider } from "@/local";
import { useLoadedState, useLocalToday, useRun } from "./local-data";

function Page() {
  const today = useLocalToday();
  const run = useRun();
  const state = useLoadedState();
  return (
    <p>
      La page {today} {typeof run} {state === null ? "skeleton" : "data"}
    </p>
  );
}

let grabbed: ReturnType<typeof useRun> | null = null;
function Grab() {
  grabbed = useRun();
  return null;
}

describe("Plan's hooks on the tab's one store", () => {
  it("render the pages before the keys gate names a device (keys-ux registers it): skeletons, writes refused", async () => {
    const html = renderToStaticMarkup(
      <LocalStoreHost>
        <Page />
      </LocalStoreHost>,
    );
    expect(html).toMatch(/<p>La page \d{4}-\d\d-\d\d function skeleton<\/p>/);
  });

  it("read the pinned today the store was given (E2E)", () => {
    const html = renderToStaticMarkup(
      <LocalStoreProvider
        pocketId={"01939a00-0000-7000-8000-0000000000aa" as Id}
        deviceId={null}
        pinnedToday={"2026-12-10" as IsoDate}
      >
        <Page />
      </LocalStoreProvider>,
    );
    expect(html).toBe("<p>La page 2026-12-10 function skeleton</p>");
  });

  it("render outside any provider too (a component test), and refuse a write", async () => {
    grabbed = null;
    expect(renderToStaticMarkup(<Grab />)).toBe("");
    await expect(
      (grabbed as unknown as ReturnType<typeof useRun>)({
        type: "group.archive",
        id: "01939a00-0000-7000-8000-0000000000cc" as Id,
      } as never),
    ).rejects.toThrow(/no leader/);
  });
});
