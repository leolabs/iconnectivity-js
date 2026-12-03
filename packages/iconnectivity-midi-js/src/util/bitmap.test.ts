import { test, expect } from "vitest";
import {
  bitmapToArray,
  combineFlags,
  hasFlag,
  listFlags,
  makeBitmap,
} from "./bitmap";

test("makeBitmap", () => {
  expect(makeBitmap(true, false, true, false)).toBe(0b1010);
  expect(makeBitmap(true, false, true, false, true)).toBe(0b10101);
  expect(makeBitmap(true, false, true, false, true, false)).toBe(0b101010);
});

test("bitmapToArray", () => {
  expect(bitmapToArray(0b101, 3)).toEqual([true, false, true]);
  expect(bitmapToArray(0b1010, 4)).toEqual([true, false, true, false]);
  expect(bitmapToArray(0b10101, 5)).toEqual([true, false, true, false, true]);
});

enum TestFlags {
  A = 1 << 0,
  B = 1 << 1,
  C = 1 << 3,
}

test("flag helpers", () => {
  expect(hasFlag(0b1011, TestFlags.C)).toBe(true);
  expect(hasFlag(0b0011, TestFlags.C)).toBe(false);
  expect(combineFlags(TestFlags.A, TestFlags.C)).toBe(0b1001);
  expect(listFlags(0b1001, TestFlags)).toEqual([TestFlags.A, TestFlags.C]);
});
