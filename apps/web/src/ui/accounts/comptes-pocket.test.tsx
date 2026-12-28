import {
  type ComptesView,
  comptesRead,
  type DiscoverySlip,
  type Id,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { accountHref } from "./account-href";
import { ComptesPocket, slipActions } from "./comptes-pocket";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
const view = comptesRead(stateFromWorld(W), W.today);
const props = (v: ComptesView) => ({
  view: v,
  onSheet: vi.fn(),
  onCreateAccount: vi.fn(),
  onPending: vi.fn(),
  onCreatePot: vi.fn(),
});
const render = (v: ComptesView) =>
  renderToStaticMarkup(
    <SnackbarProvider>
      <ComptesPocket {...props(v)} />
    </SnackbarProvider>,
  );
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
  const review = acts.more(slip);
  expect(p.onSheet).toHaveBeenCalledWith(
    {
      kind: "pending",
      id: slip.action.id,
    },
    expect.any(Function),
  );
  p.onSheet.mock.calls[0]?.[1]("done");
  await expect(review).resolves.toBe("done");
  expect(p.onPending).not.toHaveBeenCalled();
  p.onPending
    .mockRejectedValueOnce(Error("down"))
    .mockResolvedValueOnce(undefined);
  await expect(acts.act(slip)).rejects.toThrow("down");
  await expect(acts.act(slip)).resolves.toBe(true);
  expect(p.onPending).toHaveBeenCalledWith(slip.action.id, "done", slip);
});
it.each([undefined, "ignore"] as const)(
  "returns the detail outcome %s to the waiting slip, without running a second save",
  async (outcome) => {
    const transfer = view.slips.all.find((s) => s.key === "transfer");
    if (!transfer) throw Error("missing transfer");
    const p = props(view);
    const answer = slipActions(p, vi.fn()).more(transfer);
    const finish = p.onSheet.mock.calls[0]?.[1];
    expect(finish).toBeTypeOf("function");
    finish(outcome);
    await expect(answer).resolves.toBe(outcome);
    expect(p.onPending).not.toHaveBeenCalled();
  },
);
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
  expect(render(low)).toMatch(
    new RegExp(
      `<a [^>]*href="${accountHref(warning.accountId)}"[^>]*><span[^>]*>${warning.title}`,
    ),
  );
});
it("makes the other accounts real links, marks only the selected account and leaves out Home’s heading and dots", () => {
  const selected = X.accounts.carteTitresRestaurant;
  const v = comptesRead(stateFromWorld(W), W.today, {
    kind: "account",
    id: selected,
  });
  const html = render(v);
  const links = html.match(/<a [^>]*>/g) ?? [];
  expect(links.filter((tag) => tag.includes("aria-current"))).toHaveLength(1);
  for (const row of v.everyday.others) {
    const tag = links.find((a) => a.includes(accountHref(row.id)));
    expect(tag).toBeDefined();
    expect(tag?.includes('aria-current="page"')).toBe(row.id === selected);
    expect(tag).not.toContain("aria-haspopup");
    expect(html).toContain(`<span class="sr-only">${row.spoken}</span>`);
  }
  expect(html).not.toContain("pt-3.25");
  expect(html).not.toContain("obj-dot");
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
it("promotes a request from beyond the count before rendering and ignores missing transfers", () => {
  const pending = W.pendingTransfers[0];
  if (!pending) throw Error("missing transfer");
  const more = [1, 2, 3].map((n) => ({
    ...pending,
    id: `${pending.id.slice(0, -1)}${n + 1}` as Id,
    amount: n * 1000,
  }));
  const purchase = W.transactions.find(
    (t) => t.id === pending.sourceTransactionId,
  );
  if (!purchase) throw new Error("Missing repayment source");
  // Four requests require four independent purchases. Competing versions
  // of one repayment must never appear as separate actionable slips.
  const competing = stateFromWorld({
    ...W,
    pendingTransfers: [pending, ...more],
  });
  expect(comptesRead(competing, W.today).slips.all).toHaveLength(1);
  const transactions = more.map((p, i) => ({
    ...purchase,
    amount: p.amount,
    id: `0000e2e0-0000-4000-8000-0000000000b${i}` as Id,
  }));
  const state = stateFromWorld({
    ...W,
    transactions: [...W.transactions, ...transactions],
    pendingTransfers: [
      pending,
      ...more.map((p, i) => ({
        ...p,
        sourceTransactionId: transactions[i]?.id ?? null,
      })),
    ],
  });
  const id = more[2]?.id;
  expect(comptesRead(state, W.today).slips.all[3]?.id).toBe(`transfer:${id}`);
  const requested = comptesRead(state, W.today, undefined, id);
  const html = render(requested);
  expect(html).toContain(
    'aria-label="C’est fait, 30 euros repris de la poche Voyage"',
  );
  expect(html).toContain("et 2 autres");
  const stale = comptesRead(state, W.today, undefined, "missing");
  expect(stale.slips.focusId).toBeNull();
  expect(render(stale)).toContain(
    'aria-label="C’est fait, 180 euros repris de la poche Voyage"',
  );
});

it("Créer opens the new pot's form and leaves the slip; Compris puts the day's away", async () => {
  const p = props(view);
  const putAway = vi.fn();
  const review = vi.fn(async () => "ignore" as const);
  const opens = vi.fn();
  const acts = slipActions(p, vi.fn(), { putAway, more: review, opens });
  const slip = (key: "pot" | "day") =>
    ({
      id: `discovery:${key}`,
      key: "discovery",
      action: { kind: "discovery", slip: key },
    }) as DiscoverySlip;
  expect(acts.act(slip("pot"))).toBeUndefined();
  expect(p.onCreatePot).toHaveBeenCalledOnce();
  expect(opens).toHaveBeenCalledOnce();
  expect(putAway).not.toHaveBeenCalled();
  await expect(acts.act(slip("day"))).resolves.toBe(true);
  expect(putAway).toHaveBeenCalledWith("day");
  await expect(acts.more(slip("pot"))).resolves.toBe("ignore");
  expect(p.onSheet).not.toHaveBeenCalled();
});
