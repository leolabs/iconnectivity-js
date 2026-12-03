import { describe, test, expect } from "vitest";
import {
  bitmapBAx2Length,
  decode16x3,
  decode28x4,
  decode32x5,
  decodeBAx2,
  decodeBitmapBAx2,
  decodeDb16x3,
  decodeFixed16_12,
  decodeIPv4,
  decodeMidiChannelMask,
  decodeSigned16x3,
  encode16x3,
  encode28x4,
  encode32x5,
  encodeBAx2,
  encodeBitmapBAx2,
  encodeDb16x3,
  encodeFixed16_12,
  encodeIPv4,
  encodeMidiChannelMask,
  encodeSigned16x3,
  getBit,
  mergeNumber,
  splitNumber,
  toFixed8_8,
} from "./number";

// Test vectors are taken from the "Frequently Used Data Conversions" section
// of the TNG SysEx reference unless noted otherwise.

test("splitNumber", () => {
  expect(splitNumber(0x0000)).toEqual([0x00, 0x00]);
  expect(splitNumber(0x0003)).toEqual([0x00, 0x03]);
  expect(splitNumber(0x007f)).toEqual([0x00, 0x7f]);
  expect(splitNumber(0x0080)).toEqual([0x01, 0x00]);
  expect(splitNumber(0x0081)).toEqual([0x01, 0x01]);
  expect(splitNumber(0x1234)).toEqual([0x24, 0x34]);
  expect(splitNumber(0x2ca5)).toEqual([0x59, 0x25]);
  expect(splitNumber(0x2608)).toEqual([0x4c, 0x08]);
  expect(() => splitNumber(0x4000)).toThrow();
});

test("mergeNumber", () => {
  expect(mergeNumber([0x00, 0x00])).toEqual(0x0000);
  expect(mergeNumber([0x00, 0x03])).toEqual(0x0003);
  expect(mergeNumber([0x00, 0x7f])).toEqual(0x007f);
  expect(mergeNumber([0x01, 0x00])).toEqual(0x0080);
  expect(mergeNumber([0x01, 0x01])).toEqual(0x0081);
  expect(mergeNumber([0x24, 0x34])).toEqual(0x1234);
  expect(mergeNumber([0x59, 0x25])).toEqual(0x2ca5);
});

describe("16x3", () => {
  test("encodes and decodes", () => {
    expect(encode16x3(0xfd80)).toEqual([0x03, 0x7b, 0x00]);
    expect(decode16x3([0x03, 0x7b, 0x00])).toBe(0xfd80);
    expect(encode16x3(0xffff)).toEqual([0x03, 0x7f, 0x7f]);
    expect(() => encode16x3(0x10000)).toThrow();
  });

  test("dB values in 8.8 format", () => {
    expect(encodeDb16x3(-2.5)).toEqual([0x03, 0x7b, 0x00]);
    expect(decodeDb16x3([0x03, 0x7b, 0x00])).toBe(-2.5);
    // Values from a PlayAUDIO2D log: muted volume and -20 dB dim level
    expect(decodeDb16x3([0x02, 0x00, 0x00])).toBe(-Infinity);
    expect(decodeDb16x3([0x03, 0x58, 0x00])).toBe(-20);
    expect(encodeDb16x3(-Infinity)).toEqual([0x02, 0x00, 0x00]);
    expect(toFixed8_8(200)).toBe(0x7fff);
  });

  test("signed values", () => {
    expect(encodeSigned16x3(-1)).toEqual([0x03, 0x7f, 0x7f]);
    expect(decodeSigned16x3([0x03, 0x7f, 0x7f])).toBe(-1);
    expect(decodeSigned16x3([0x00, 0x00, 0x00])).toBe(0);
    expect(decodeSigned16x3(encodeSigned16x3(-32767))).toBe(-32767);
  });

  test("MIDI channel masks", () => {
    expect(encodeMidiChannelMask([1])).toEqual([0x00, 0x00, 0x01]);
    expect(encodeMidiChannelMask([16])).toEqual([0x02, 0x00, 0x00]);
    expect(decodeMidiChannelMask([0x03, 0x7f, 0x7f])).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
    ]);
    expect(() => encodeMidiChannelMask([17])).toThrow();
  });
});

describe("28x4", () => {
  test("encodes and decodes", () => {
    expect(encode28x4(0x01234567)).toEqual([0x09, 0x0d, 0x0a, 0x67]);
    expect(decode28x4([0x09, 0x0d, 0x0a, 0x67])).toBe(0x01234567);
    expect(decode28x4(encode28x4(0x0fffffff))).toBe(0x0fffffff);
    expect(() => encode28x4(0x10000000)).toThrow();
  });

  test("16.12 fixed point values", () => {
    expect(decodeFixed16_12(encodeFixed16_12(1000))).toBe(1000);
    expect(decodeFixed16_12(encodeFixed16_12(0.5))).toBe(0.5);
  });
});

describe("32x5", () => {
  test("encodes and decodes", () => {
    expect(encode32x5(0xc0a80164)).toEqual([0x0c, 0x05, 0x20, 0x02, 0x64]);
    expect(decode32x5([0x0c, 0x05, 0x20, 0x02, 0x64])).toBe(0xc0a80164);
    expect(decode32x5(encode32x5(0xffffffff))).toBe(0xffffffff);
  });

  test("IPv4 addresses", () => {
    expect(encodeIPv4("192.168.1.100")).toEqual([0x0c, 0x05, 0x20, 0x02, 0x64]);
    expect(decodeIPv4([0x0c, 0x05, 0x20, 0x02, 0x64])).toBe("192.168.1.100");
    expect(() => encodeIPv4("192.168.1")).toThrow();
  });
});

describe("BAx2", () => {
  test("encodes and decodes", () => {
    expect(encodeBAx2([0xda])).toEqual([0x0a, 0x0d]);
    expect(encodeBAx2([0xda, 0x95])).toEqual([0x0a, 0x0d, 0x05, 0x09]);
    expect(encodeBAx2([0xac, 0x7a, 0x42, 0x12, 0x34, 0x56])).toEqual([
      0x0c, 0x0a, 0x0a, 0x07, 0x02, 0x04, 0x02, 0x01, 0x04, 0x03, 0x06, 0x05,
    ]);
    expect(decodeBAx2([0x0a, 0x0d, 0x05, 0x09])).toEqual([0xda, 0x95]);
    expect(() => decodeBAx2([0x01])).toThrow();
  });

  test("bitmaps", () => {
    // Example from AudioChannelInfo:ChannelBitmapDST:
    // 20 channels, select channels 2, 3, 7, 11-14, 20
    const channels = [2, 3, 7, 11, 12, 13, 14, 20];
    const encoded = [0x06, 0x04, 0x0c, 0x03, 0x08, 0x00];
    expect(encodeBitmapBAx2(channels, 20)).toEqual(encoded);
    expect(decodeBitmapBAx2(encoded)).toEqual(channels);
    expect(bitmapBAx2Length(1)).toBe(2);
    expect(bitmapBAx2Length(8)).toBe(2);
    expect(bitmapBAx2Length(9)).toBe(4);
    expect(bitmapBAx2Length(20)).toBe(6);
    expect(() => encodeBitmapBAx2([0], 8)).toThrow();
  });
});

test("getBit", () => {
  expect(getBit(0b0001, 0)).toBe(1);
  expect(getBit(0b0001, 1)).toBe(0);
  expect(getBit(0b0001, 2)).toBe(0);
  expect(getBit(0b0001, 3)).toBe(0);

  expect(getBit(0b0101, 0)).toBe(1);
  expect(getBit(0b0101, 1)).toBe(0);
  expect(getBit(0b0101, 2)).toBe(1);
  expect(getBit(0b0101, 3)).toBe(0);
});
