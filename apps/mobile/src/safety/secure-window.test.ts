import { expect, it } from "vitest";
import { createSecureWindow } from "./secure-window";

const setUp = () => {
  const flag: boolean[] = [];
  const secure = createSecureWindow(async (on) => {
    flag.push(on);
  });
  return { flag, secure };
};

it("follows the app lock alone", () => {
  const { flag, secure } = setUp();
  void secure.lock(true);
  void secure.lock(false);
  expect(flag).toEqual([true, false]);
});

it("stays on when the lock opens over a page that holds it", () => {
  const { flag, secure } = setUp();
  const page = secure.hold();
  void secure.lock(true);
  void secure.lock(false);
  expect(flag.at(-1)).toBe(true);
  page.release();
  expect(flag.at(-1)).toBe(false);
});

it("stays on when the page goes while locked", () => {
  const { flag, secure } = setUp();
  const page = secure.hold();
  void secure.lock(true);
  page.release();
  expect(flag.at(-1)).toBe(true);
});

it("a page releases once: another page's hold stays", () => {
  const { flag, secure } = setUp();
  const one = secure.hold();
  const two = secure.hold();
  one.release();
  one.release();
  expect(flag.at(-1)).toBe(true);
  two.release();
  expect(flag.at(-1)).toBe(false);
});
