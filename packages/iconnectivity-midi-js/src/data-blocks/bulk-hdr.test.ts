import { describe, expect, it } from "vitest";
import { BulkAckCode, BulkHdr, BulkPacketType } from "./bulk-hdr";
import { DataBlockType } from ".";
import { parseDataBlock } from "./parse-data-block";
import { RawDataBlock } from "./raw-data-block";

describe("BulkHdr Data Block", () => {
  it("encodes and parses the BulkAck example from the reference", () => {
    const block = [0x08, 0x70, 0x40, 0x00, 0x00, 0x00, 0x02, 0x00];
    const hdr = BulkHdr.fromData(block);
    expect(hdr.sequenceNumber).toBe(2);
    expect(hdr.packet).toEqual({
      type: BulkPacketType.BulkAck,
      errorCode: BulkAckCode.OK,
    });
    expect(hdr.toData()).toEqual(block);
    expect(parseDataBlock(block)).toBeInstanceOf(BulkHdr);
  });

  it("round-trips BulkStart and ChapterStart packets", () => {
    const start = new BulkHdr(
      {
        type: BulkPacketType.BulkStart,
        productId: 0x13,
        serialNumber: [0, 0, 0, 0, 1],
        firmwareVersion: { major: 1, minor: 5, revision: 0, beta: 0 },
        chapterCount: 3,
      },
      1
    );
    expect(BulkHdr.fromData(start.toData())).toEqual(start);

    const chapter = new BulkHdr(
      { type: BulkPacketType.ChapterStart, chapter: 2, preset: 0 },
      2
    );
    expect(chapter.toData()).toEqual([
      0x09, 0x70, 0x03, 0x00, 0x00, 0x00, 0x02, 0x02, 0x00,
    ]);
    expect(BulkHdr.fromData(chapter.toData())).toEqual(chapter);
  });

  it("decodes a BulkStart packet sent by a PlayAUDIO1U", () => {
    // BulkHdr of a backup from a PlayAUDIO1U with firmware 1.5.0
    const block = [
      0x13, 0x70, 0x01, 0x00, 0x00, 0x00, 0x01, 0x00, 0x11, 0x00, 0x00, 0x00,
      0x00, 0x01, 0x01, 0x05, 0x00, 0x00, 0x01,
    ];
    const hdr = BulkHdr.fromData(block);
    expect(hdr.packet).toEqual({
      type: BulkPacketType.BulkStart,
      productId: 0x11,
      serialNumber: [0, 0, 0, 0, 1],
      firmwareVersion: { major: 1, minor: 5, revision: 0, beta: 0 },
      chapterCount: 1,
    });
    expect(hdr.toData()).toEqual(block);
  });

  it("uses the reference's data block type", () => {
    expect(DataBlockType.BulkHdr).toBe(0x70);
  });
});

describe("parseDataBlock", () => {
  it("keeps unknown data blocks as raw data", () => {
    const block = parseDataBlock([0x05, 0x71, 0x01, 0x02, 0x03]);
    expect(block).toBeInstanceOf(RawDataBlock);
    expect(block.toData()).toEqual([0x05, 0x71, 0x01, 0x02, 0x03]);
  });
});
