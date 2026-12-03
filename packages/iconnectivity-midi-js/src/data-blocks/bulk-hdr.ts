import { DataBlock, DataBlockType } from ".";
import type { FirmwareVersion } from "../parameter-blocks/structures";
import { Data, toArray } from "../util/data";
import {
  decode28x4,
  decode32x5,
  encode28x4,
  mergeNumber,
  splitNumber,
} from "../util/number";

export enum BulkPacketType {
  /** Always the first message in a bulk data transfer operation. */
  BulkStart = 0x01,
  /** Always the last message in a bulk data transfer operation. */
  BulkEnd = 0x02,
  /** Indicates the start of a new chapter. */
  ChapterStart = 0x03,
  /** Indicates the end of the current chapter. */
  ChapterEnd = 0x04,
  /**
   * Indicates that this message contains page data. No additional data bytes are
   * included in this data block but additional bytes are included in the message.
   */
  PageData = 0x05,
  /** Used during handshaking mode or to cancel a bulk data transfer operation. */
  BulkAck = 0x40,
}

/** Error codes of a {@link BulkPacketType.BulkAck} packet. */
export enum BulkAckCode {
  /** No error. */
  OK = 0x00,
  /** Request resend of the last BulkTransfer message. */
  Resend = 0x01,
  /** Abort the bulk data transfer. */
  Abort = 0x02,
}

export interface BulkStartData {
  type: BulkPacketType.BulkStart;
  /** The device's product ID. */
  productId: number;
  /** The device's serial number (32x5 encoded, 5 bytes). */
  serialNumber: number[];
  /**
   * The device's firmware version. The reference describes this field as a
   * 28x4 value, but devices (e.g. PlayAUDIO1U firmware 1.5.0 sends
   * `01 05 00 00`) use the Major.Minor.Revision.Beta bytes of
   * `DeviceInfo:FirmwareVersion`.
   */
  firmwareVersion: FirmwareVersion;
  /** The number of chapters used in this bulk data transfer operation. */
  chapterCount: number;
}

export interface ChapterStartData {
  type: BulkPacketType.ChapterStart;
  /** Chapter number (1 – N). */
  chapter: number;
  /** Preset number for this chapter (1 – N), 0 for globals. */
  preset: number;
}

export interface BulkAckData {
  type: BulkPacketType.BulkAck;
  errorCode: BulkAckCode;
}

export interface BulkPacketWithoutData {
  type:
    | BulkPacketType.BulkEnd
    | BulkPacketType.ChapterEnd
    | BulkPacketType.PageData;
}

/** The packet type of a BulkHdr block along with its additional data. */
export type BulkPacket =
  | BulkStartData
  | ChapterStartData
  | BulkAckData
  | BulkPacketWithoutData;

const packetToData = (packet: BulkPacket): number[] => {
  switch (packet.type) {
    case BulkPacketType.BulkStart:
      if (packet.serialNumber.length !== 5) {
        throw new Error("Serial number must be 5 bytes long");
      }
      return [
        ...splitNumber(packet.productId),
        ...packet.serialNumber,
        packet.firmwareVersion.major,
        packet.firmwareVersion.minor,
        packet.firmwareVersion.revision,
        packet.firmwareVersion.beta,
        packet.chapterCount,
      ];
    case BulkPacketType.ChapterStart:
      return [packet.chapter, packet.preset];
    case BulkPacketType.BulkAck:
      return [packet.errorCode];
    default:
      return [];
  }
};

const dataToPacket = (type: BulkPacketType, data: number[]): BulkPacket => {
  const assertLength = (length: number) => {
    if (data.length < length) {
      throw new Error(
        `BulkHdr packet ${BulkPacketType[type]} needs ${length} bytes of data, but has ${data.length}`
      );
    }
  };

  switch (type) {
    case BulkPacketType.BulkStart:
      assertLength(12);
      decode32x5(data.slice(2, 7)); // validates the serial number
      return {
        type,
        productId: mergeNumber(data.slice(0, 2)),
        serialNumber: data.slice(2, 7),
        firmwareVersion: {
          major: data[7],
          minor: data[8],
          revision: data[9],
          beta: data[10],
        },
        chapterCount: data[11],
      };
    case BulkPacketType.ChapterStart:
      assertLength(2);
      return { type, chapter: data[0], preset: data[1] };
    case BulkPacketType.BulkAck:
      assertLength(1);
      return { type, errorCode: data[0] };
    case BulkPacketType.BulkEnd:
    case BulkPacketType.ChapterEnd:
    case BulkPacketType.PageData:
      return { type };
    default:
      throw new Error(
        `Unknown bulk packet type 0x${(type as number).toString(16)}`
      );
  }
};

/**
 * This data block is used to define different packet types used in a bulk data transfer
 * operation. It is always the first data block in a BulkTransfer message.
 */
export class BulkHdr extends DataBlock {
  type = DataBlockType.BulkHdr;

  constructor(
    /** The packet type and its additional data. */
    public packet: BulkPacket,
    /**
     * Sequence number (28-bit). Always 1 for the first message and
     * increments by 1 on every subsequent message.
     */
    public sequenceNumber: number
  ) {
    super();
  }

  static fromData(data: Data) {
    const bytes = toArray(data);
    if (bytes.length < 7) {
      throw new Error("BulkHdr block must be at least 7 bytes long");
    }
    return new BulkHdr(
      dataToPacket(bytes[2], bytes.slice(7)),
      decode28x4(bytes.slice(3, 7))
    );
  }

  getInternalData() {
    return [
      this.packet.type,
      ...encode28x4(this.sequenceNumber),
      ...packetToData(this.packet),
    ];
  }
}
