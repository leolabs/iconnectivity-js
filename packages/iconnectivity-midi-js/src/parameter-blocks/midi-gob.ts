import { Data, toArray } from "../util/data";
import { decodeBAx2, encodeBAx2 } from "../util/number";

// MIDI-Gob data format (MIDIFeature:GobData). GobData is BAx2 encoded on the wire;
// the decoded bytes contain MIDIRoute, MIDIChannel and MIDIData blocks. Blocks
// can span linked MIDI-Gobs, so concatenate the data of linked MIDI-Gobs before
// decoding it.

/** Block types of MIDI-Gob data. */
export enum MIDIGobBlockType {
  /** Bitmap of the MIDI ports to route the following MIDI messages to. */
  MIDIRoute = 0x01,
  /** MIDI channels to use for the channel messages of the next MIDIData block. */
  MIDIChannel = 0x02,
  /** MIDI messages to send. */
  MIDIData = 0x03,
}

export type MIDIGobBlock =
  | {
      type: MIDIGobBlockType.MIDIRoute;
      /** MIDI ports (1 – N) to route the following MIDIData blocks to. */
      ports: number[];
    }
  | {
      type: MIDIGobBlockType.MIDIChannel;
      /**
       * MIDI channels (1 – 16). Overrides the channel nibble of the channel
       * messages in the next MIDIData block, which are sent once per channel.
       */
      channels: number[];
    }
  | {
      type: MIDIGobBlockType.MIDIData;
      /** Raw MIDI messages. */
      messages: number[];
    };

/** Number of bytes of a MIDIRoute bitmap: (((ports - 1) / 8) + 1). */
const routeLength = (portCount: number) =>
  Math.floor((Math.max(portCount, 1) - 1) / 8) + 1;

/**
 * Decodes the `MIDIFeature:GobData` parameter (BAx2 encoded) into raw MIDI-Gob
 * bytes, keeping only the valid data (`MIDIFeature:GobLength` bytes).
 */
export const decodeGobData = (data: Data, length?: number) => {
  const bytes = decodeBAx2(data);
  return length === undefined ? bytes : bytes.slice(0, length);
};

/**
 * Encodes raw MIDI-Gob bytes for the `MIDIFeature:GobData` parameter. The data is
 * padded to `MIDIInfo:MIDIGobDataMax` bytes, since GobData always has that length.
 */
export const encodeGobData = (data: Data, dataMax: number) => {
  const bytes = toArray(data);
  if (bytes.length > dataMax) {
    throw new Error(
      `MIDI-Gob data is ${bytes.length} bytes long, but can be at most ${dataMax} bytes`
    );
  }
  return encodeBAx2([...bytes, ...new Array(dataMax - bytes.length).fill(0)]);
};

/**
 * Parses raw MIDI-Gob bytes (see {@link decodeGobData}) into blocks.
 * `portCount` is the number of MIDI ports of the device (`MIDIInfo:PortCount`),
 * which determines the length of MIDIRoute bitmaps.
 */
export const decodeMIDIGobData = (
  data: Data,
  portCount: number
): MIDIGobBlock[] => {
  const bytes = toArray(data);
  const blocks: MIDIGobBlock[] = [];
  let p = 0;

  const take = (length: number) => {
    if (p + length > bytes.length) {
      throw new Error(`MIDI-Gob block at offset ${p} is incomplete`);
    }
    const slice = bytes.slice(p, p + length);
    p += length;
    return slice;
  };

  while (p < bytes.length) {
    const type = bytes[p++];

    switch (type) {
      case MIDIGobBlockType.MIDIRoute: {
        const bitmap = take(routeLength(portCount));
        const ports: number[] = [];
        bitmap.forEach((byte, i) => {
          for (let bit = 0; bit < 8; bit++) {
            if (byte & (1 << bit)) ports.push(i * 8 + bit + 1);
          }
        });
        blocks.push({ type, ports });
        break;
      }
      case MIDIGobBlockType.MIDIChannel: {
        const [msb, lsb] = take(2);
        const mask = (msb << 8) | lsb;
        const channels: number[] = [];
        for (let i = 0; i < 16; i++) {
          if (mask & (1 << i)) channels.push(i + 1);
        }
        blocks.push({ type, channels });
        break;
      }
      case MIDIGobBlockType.MIDIData: {
        const [length] = take(1);
        blocks.push({ type, messages: take(length) });
        break;
      }
      default:
        throw new Error(
          `Unknown MIDI-Gob block type 0x${type.toString(16)} at offset ${
            p - 1
          }`
        );
    }
  }

  return blocks;
};

/** Encodes MIDI-Gob blocks into raw MIDI-Gob bytes (see {@link encodeGobData}). */
export const encodeMIDIGobData = (
  blocks: MIDIGobBlock[],
  portCount: number
): number[] =>
  blocks.flatMap((block) => {
    switch (block.type) {
      case MIDIGobBlockType.MIDIRoute: {
        const bitmap = new Array(routeLength(portCount)).fill(0);
        for (const port of block.ports) {
          if (port < 1 || port > portCount) {
            throw new Error(
              `MIDI port ${port} is out of range (1 - ${portCount})`
            );
          }
          bitmap[Math.floor((port - 1) / 8)] |= 1 << (port - 1) % 8;
        }
        return [block.type, ...bitmap];
      }
      case MIDIGobBlockType.MIDIChannel: {
        let mask = 0;
        for (const channel of block.channels) {
          if (channel < 1 || channel > 16) {
            throw new Error(`MIDI channel ${channel} is out of range (1 - 16)`);
          }
          mask |= 1 << (channel - 1);
        }
        return [block.type, (mask >> 8) & 0xff, mask & 0xff];
      }
      case MIDIGobBlockType.MIDIData:
        if (block.messages.length > 0xff) {
          throw new Error("A MIDIData block can contain at most 255 bytes");
        }
        return [block.type, block.messages.length, ...block.messages];
    }
  });
