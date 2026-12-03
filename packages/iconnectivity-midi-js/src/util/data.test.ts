import { describe, expect, it } from "vitest";
import { asciiToData, parseBlocksFromData, splitSizedBlocks } from "./data";
import { ParmVal } from "../data-blocks/parm-val";
import { CmdVal } from "../data-blocks/cmd-val";

describe("splitSizedBlocks", () => {
  it("splits blocks by their size byte", () => {
    expect(splitSizedBlocks([0x02, 0x01, 0x03, 0x01, 0x02])).toEqual([
      [0x02, 0x01],
      [0x03, 0x01, 0x02],
    ]);
  });

  it("throws on invalid sizes instead of looping forever", () => {
    expect(() => splitSizedBlocks([0x00, 0x01])).toThrow(/Invalid block size/);
    expect(() => splitSizedBlocks([0x05, 0x01])).toThrow(/Invalid block size/);
    expect(() => parseBlocksFromData([0x01, 0x01, 0x03], (d) => d)).toThrow();
    expect(() => ParmVal.fromData([0x05, 0x03, 0x01, 0x00, 0x01])).toThrow();
    expect(() => CmdVal.fromData([0x05, 0x06, 0x01, 0x02, 0x01])).toThrow();
  });

  it("rejects parameters that don't fit into a data block", () => {
    const value = new ParmVal([{ id: 1, data: new Array(126).fill(0) }]);
    expect(() => value.toData()).toThrow(/at most/);
  });
});

describe("asciiToData", () => {
  it("encodes 7-bit ASCII strings", () => {
    expect(asciiToData("mio")).toEqual([0x6d, 0x69, 0x6f]);
    expect(() => asciiToData("é")).toThrow();
    expect(() => asciiToData("toolong", 3)).toThrow();
  });
});
