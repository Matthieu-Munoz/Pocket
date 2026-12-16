// One banner at a time, in home.md § Banners' order.
import { expect, it } from "vitest";
import { bannerSlot } from "./banner-order";

const none = { phrase: false, session: false, restart: false, banner: null };
const all = { phrase: true, session: true, restart: true };

it("the words, a failed sync, the session, the restart, then the month's own", () => {
  expect(bannerSlot({ ...all, banner: "syncFailed" })).toBe("phrase");
  expect(bannerSlot({ ...all, phrase: false, banner: "syncFailed" })).toBe(
    "banner",
  );
  expect(bannerSlot({ ...all, phrase: false, banner: "monthToClose" })).toBe(
    "session",
  );
  for (const banner of ["monthToClose", "checkIn", "pendingTransfers"] as const)
    expect(bannerSlot({ ...none, restart: true, banner })).toBe("restart");
  expect(bannerSlot({ ...none, restart: true })).toBe("restart");
  expect(bannerSlot({ ...none, banner: "checkIn" })).toBe("banner");
  expect(bannerSlot(none)).toBeNull();
});

it("positions only pending transfers below the pocket when their turn comes", () => {
  expect(bannerSlot({ ...none, banner: "pendingTransfers" })).toBe(
    "belowPocket",
  );
  expect(
    bannerSlot({ ...none, banner: "pendingTransfers", session: true }),
  ).toBe("session");
});
