import { Data, toArray } from "../util/data";
import {
  decode16x3,
  decode28x4,
  decodeBAx2,
  decodeDb16x3,
  decodeFixed16_12,
  decodeMidiChannelMask,
  decodeSigned16x3,
  encode16x3,
  encode28x4,
  encodeBAx2,
  encodeDb16x3,
  encodeFixed16_12,
  encodeMidiChannelMask,
  encodeSigned16x3,
  mergeNumber,
  splitNumber,
} from "../util/number";

// Many parameters use a variable length structure comprising a number of
// sub-ID and value pairs ("parameter blocks"). The wire format doesn't contain
// the length of each value, so every sub-ID needs to be known in advance.

/** Definition of a single sub-ID within a parameter block. */
export interface SubIdField<T> {
  /** The sub-ID. */
  id: number;
  /** The number of bytes of the value. */
  size: number;
  decode: (data: number[]) => T;
  encode: (value: T) => number[];
}

/** A parameter block schema, mapping property names to sub-ID fields. */
export type SubIdSchema = Record<string, SubIdField<any>>;

/** The decoded value of a parameter block. Sub-IDs that weren't present are undefined. */
export type SubIdBlockValue<S extends SubIdSchema> = {
  [K in keyof S]?: S[K] extends SubIdField<infer T> ? T : never;
};

const assertByte = (value: number) => {
  if (!Number.isInteger(value) || value < 0 || value > 0x7f) {
    throw new Error(`Value ${value} must be between 0 and 127`);
  }
  return value;
};

/** Helpers to define the sub-IDs of a parameter block. */
export const field = {
  /** A single byte value (0 – 127). */
  byte: <T extends number = number>(id: number): SubIdField<T> => ({
    id,
    size: 1,
    decode: (d) => d[0] as T,
    encode: (v) => [assertByte(v)],
  }),
  /** A single byte on/off switch (bit 0). */
  bool: (id: number): SubIdField<boolean> => ({
    id,
    size: 1,
    decode: (d) => Boolean(d[0] & 0x01),
    encode: (v) => [v ? 1 : 0],
  }),
  /** A 14-bit value (14x2 format). */
  u14: (id: number): SubIdField<number> => ({
    id,
    size: 2,
    decode: mergeNumber,
    encode: splitNumber,
  }),
  /** A 16-bit value (16x3 format). */
  u16: (id: number): SubIdField<number> => ({
    id,
    size: 3,
    decode: decode16x3,
    encode: encode16x3,
  }),
  /** A 28-bit value (28x4 format). */
  u28: (id: number): SubIdField<number> => ({
    id,
    size: 4,
    decode: decode28x4,
    encode: encode28x4,
  }),
  /** A dB value in 8.8 fixed point format (16x3), -Infinity for 0x8000 (mute). */
  dB: (id: number): SubIdField<number> => ({
    id,
    size: 3,
    decode: decodeDb16x3,
    encode: encodeDb16x3,
  }),
  /** A signed 16-bit integer (16x3 format), e.g. a pan value. */
  signed16: (id: number): SubIdField<number> => ({
    id,
    size: 3,
    decode: decodeSigned16x3,
    encode: encodeSigned16x3,
  }),
  /** An unsigned 16.12 fixed point value (28x4 format), e.g. a frequency in Hz. */
  fixed16_12: (id: number): SubIdField<number> => ({
    id,
    size: 4,
    decode: decodeFixed16_12,
    encode: encodeFixed16_12,
  }),
  /** A 16-bit MIDI channel mask (16x3 format), as a list of channels (1 – 16). */
  midiChannels: (id: number): SubIdField<number[]> => ({
    id,
    size: 3,
    decode: decodeMidiChannelMask,
    encode: encodeMidiChannelMask,
  }),
  /** A byte array encoded in BAx2 format, `size` is the decoded length. */
  bax2: (id: number, size: number): SubIdField<number[]> => ({
    id,
    size: size * 2,
    decode: decodeBAx2,
    encode: (v) => {
      if (v.length !== size) {
        throw new Error(`Value must contain ${size} bytes`);
      }
      return encodeBAx2(v);
    },
  }),
  /** Raw bytes with a fixed size. */
  bytes: (id: number, size: number): SubIdField<number[]> => ({
    id,
    size,
    decode: (d) => d,
    encode: (v) => {
      if (v.length !== size) {
        throw new Error(`Value must be ${size} bytes long`);
      }
      return v.map(assertByte);
    },
  }),
  /** A custom value. */
  custom: <T>(
    id: number,
    size: number,
    decode: (data: number[]) => T,
    encode: (value: T) => number[]
  ): SubIdField<T> => ({ id, size, decode, encode }),
};

/**
 * Decodes a parameter block (a list of sub-ID and value pairs) using the given
 * schema. Throws if the block contains an unknown sub-ID, since the length of
 * its value can't be determined.
 */
export const decodeSubIdBlock = <S extends SubIdSchema>(
  schema: S,
  data: Data
): SubIdBlockValue<S> => {
  const bytes = toArray(data);
  const byId = new Map(
    Object.entries(schema).map(([key, f]) => [f.id, { key, field: f }])
  );
  const result: Record<string, unknown> = {};
  let pointer = 0;

  while (pointer < bytes.length) {
    const subId = bytes[pointer];
    const entry = byId.get(subId);

    if (!entry) {
      throw new Error(
        `Unknown sub-ID 0x${subId
          .toString(16)
          .padStart(2, "0")} at offset ${pointer}`
      );
    }

    const start = pointer + 1;
    const end = start + entry.field.size;

    if (end > bytes.length) {
      throw new Error(
        `Value of sub-ID 0x${subId.toString(16)} needs ${
          entry.field.size
        } bytes, ` + `but only ${bytes.length - start} are left`
      );
    }

    result[entry.key] = entry.field.decode(bytes.slice(start, end));
    pointer = end;
  }

  return result as SubIdBlockValue<S>;
};

/**
 * Encodes a parameter block using the given schema. Only the properties that
 * are set are included (SetParmVal messages may contain any subset of sub-IDs).
 * Sub-IDs are written in ascending order.
 */
export const encodeSubIdBlock = <S extends SubIdSchema>(
  schema: S,
  value: SubIdBlockValue<S>
): number[] => {
  return Object.entries(schema)
    .filter(([key]) => value[key] !== undefined)
    .sort(([, a], [, b]) => a.id - b.id)
    .flatMap(([key, f]) => {
      const encoded = f.encode(value[key]);
      if (encoded.length !== f.size) {
        throw new Error(
          `Encoded value of "${key}" is ${encoded.length} bytes long, expected ${f.size}`
        );
      }
      return [f.id, ...encoded];
    });
};

/** Creates typed encode and decode functions for a parameter block schema. */
export const createBlockCodec = <S extends SubIdSchema>(schema: S) => ({
  schema,
  decode: (data: Data) => decodeSubIdBlock(schema, data),
  encode: (value: SubIdBlockValue<S>) => encodeSubIdBlock(schema, value),
});
