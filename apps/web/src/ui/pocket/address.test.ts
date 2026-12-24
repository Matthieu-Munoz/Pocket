import { describe, expect, it } from "vitest";
import { recordsOfLink } from "@/app/connexion/link-records";
import { addressParams, placeOfLink } from "./address";

const ID = "01939a00-0000-7000-8000-000000000601";

describe("placeOfLink (links kept from before)", () => {
  it.each([
    [`/accounts/${ID}`, `/accounts#account=${ID}`],
    [`/accounts/pots/${ID}`, `/accounts#pot=${ID}`],
    [`/accounts/loans/${ID}`, `/accounts#loan=${ID}`],
    [`/accounts?pending=${ID}#virements`, `/accounts#pending=${ID}`],
    [`/plan?line=${ID}`, `/plan#line=${ID}`],
    [
      `/plan?month=2027-01&panel=cover&line=${ID}`,
      `/plan?month=2027-01#panel=cover&line=${ID}`,
    ],
    [
      `/activity?month=2026-12&focus=${ID}&period=counted`,
      `/activity?month=2026-12&period=counted#focus=${ID}`,
    ],
    [
      `/activity?line=a&line=b&from=2026-01-05`,
      `/activity#line=a&line=b&from=2026-01-05`,
    ],
    [`/activity?tag=a#tx=b`, `/activity#tag=a&tx=b`],
    [`/add?type=transfer&from=${ID}`, `/add#type=transfer&from=${ID}`],
    [`/add?edit=${ID}`, `/add#edit=${ID}`],
  ])("%s leads to %s", (old, now) => {
    expect(placeOfLink(old)).toEqual({ href: now, q: "" });
  });

  it("the search leaves the address, for the history entry", () => {
    expect(placeOfLink(`/activity?month=2026-11&q=12%2C9+resto`)).toEqual({
      href: "/activity?month=2026-11",
      q: "12,9 resto",
    });
  });

  it.each([
    "/",
    "/?month=2026-11",
    "/accounts",
    "/accounts?archived=1",
    "/accounts#virements",
    `/accounts#pot=${ID}`,
    "/activity?month=2026-12&period=counted&unplanned=1",
    "/activity?month=2026-11&afterClose=1",
    "/plan?month=2027-01&all=1",
    `/plan#line=${ID}`,
    "/ahead?month=2027-03&read=2027-05#pot-1",
    "/connexion?next=%2Fplan",
  ])("%s stays", (href) => {
    expect(placeOfLink(href)).toBeNull();
  });
});

it("addressParams reads the query and the records of the fragment", () => {
  const read = (search: string, hash: string) => [
    ...addressParams(search, hash),
  ];
  expect(read("?month=2026-12", "#line=a&line=b&tx=c")).toEqual([
    ["month", "2026-12"],
    ["line", "a"],
    ["line", "b"],
    ["tx", "c"],
  ]);
  expect(read("", "#virements")).toEqual([]);
  expect(read("", "")).toEqual([]);
});

describe("recordsOfLink", () => {
  it("is what a link from before names, as the fragment of today's form", () => {
    for (const [link, records] of [
      [`/accounts/pots/${ID}`, `#pot=${ID}`],
      [`/accounts/${ID}`, `#account=${ID}`],
      [`/accounts/loans/${ID}`, `#loan=${ID}`],
      [`/subscriptions?open=${ID}`, `#open=${ID}`],
      [`/plan?month=2026-12&line=${ID}`, `#line=${ID}`],
      [`/activity?q=resto&tx=${ID}`, `#tx=${ID}&q=resto`],
      ["/plan?month=2026-12&archived=1", ""],
      ["/reports?month=2026-10", ""],
    ] as const)
      expect(recordsOfLink(link), link).toBe(records);
  });

  it("is read back as the link was", () => {
    expect(placeOfLink(`/activity#tx=${ID}&q=resto`)).toEqual(
      placeOfLink(`/activity?q=resto&tx=${ID}`),
    );
  });
});
