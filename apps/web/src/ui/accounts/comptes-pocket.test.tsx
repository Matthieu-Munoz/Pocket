import { type ComptesView, comptesRead } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { accountHref } from "./accounts-view";
import { ComptesPocket, slipActions } from "./comptes-pocket";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
const view = comptesRead(stateFromWorld(W), W.today);
const props = (v: ComptesView) => ({
  view: v,
  onSheet: vi.fn(),
  onCreateAccount: vi.fn(),
  onPending: vi.fn(),
});
const render = (v: ComptesView) =>
  renderToStaticMarkup(<ComptesPocket {...props(v)} />);
it("uses the Home pocket, front slip, account link, plain rows and one total without a pager", () => {
  const html = render(view);
  const { lead, others, total } = view.everyday;
  if (!lead || !total || !view.slips.front) throw Error("missing pocket");
  expect(html).toContain("obj-pocket");
  expect(html).toContain("data-slip-front");
  expect(html).toContain(view.slips.front.title);
  expect(html).toContain(`href="${accountHref(lead.id)}"`);
  expect(html).toContain('type="range"');
  for (const row of others) expect(html).toContain(row.spoken);
  expect(html).toContain(total.text);
  expect(html).toContain("en tout");
  expect(html).not.toContain("obj-dot");
  expect(html).not.toContain("obj-pages");
});
it("omits a lone total and renders only an add action for an empty everyday pocket", () => {
  const everyday = {
    ...view.everyday,
    others: [],
    total: null,
    conclusion: null,
  };
  expect(render({ ...view, everyday })).not.toContain("en tout");
  const html = render({
    ...view,
    everyday: { ...everyday, lead: null },
    line: null,
  });
  expect(html).toContain("Ajouter un compte");
  expect(html).not.toContain('type="range"');
});
it("distinguishes a slip's detail from done and waits for this exact transfer to save", async () => {
  const slip = view.slips.all.find((s) => s.key === "transfer");
  if (!slip) throw Error("missing pending slip");
  const p = props(view);
  const acts = slipActions(p, vi.fn());
  acts.more(slip);
  expect(p.onSheet).toHaveBeenCalledWith({
    kind: "pending",
    id: slip.action.id,
  });
  expect(p.onPending).not.toHaveBeenCalled();
  p.onPending
    .mockRejectedValueOnce(Error("down"))
    .mockResolvedValueOnce(undefined);
  await expect(acts.act(slip)).rejects.toThrow("down");
  await expect(acts.act(slip)).resolves.toBe(true);
  expect(p.onPending).toHaveBeenCalledWith(slip.action.id, "done", slip);
});
it("opens a warning's account from the title, its suggested transfer from Virer and never saves it as done", () => {
  const low = comptesRead(
    stateFromWorld({
      ...W,
      lines: W.lines.map((l) =>
        l.id === X.lines.electricite ? { ...l, amount: 148236 } : l,
      ),
    }),
    W.today,
  );
  const warning = low.slips.front;
  if (warning?.key !== "low" || warning.action.kind !== "transfer")
    throw Error("missing warning");
  const p = props(low);
  const open = vi.fn();
  const acts = slipActions(p, open);
  acts.more(warning);
  expect(open).toHaveBeenCalledWith(warning.accountId);
  expect(acts.act(warning)).toBeUndefined();
  expect(p.onSheet).toHaveBeenCalledWith({
    kind: "transfer",
    draft: warning.action,
  });
  expect(p.onPending).not.toHaveBeenCalled();
  expect(render(low)).toContain(warning.title);
});
it("marks the lead only when it is also in the visible pane", () => {
  const withPane = comptesRead(stateFromWorld(W), W.today, "lead");
  const lead = withPane.everyday.lead;
  if (!lead) throw Error("missing lead");
  const selected = render(withPane).match(/<a [^>]*aria-current="page"[^>]*>/g);
  expect(selected).toHaveLength(1);
  expect(selected?.[0]).toContain(accountHref(lead.id));
  expect(render({ ...withPane, detail: null })).not.toContain(
    'aria-current="page"',
  );
});
