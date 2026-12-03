import { Data } from "./data";

// From the manual:
// All fields are big-endian (most significant byte occurs first, least significant byte occurs last).
// All fields which accept values greater than 0x7F must have the value split across multiple bytes in
// order to be compatible with MIDI sysex format. The least significant 7 bits of the value are
// contained in the 7 least significant bits of the last byte. The next 7 bits are contained in the 7
// least significant bits of the last-1 byte, etc.
//
// See the "Frequently Used Data Conversions" section of the TNG reference for the formats below.

/** The highest number that can be represented using two bytes (14x2). */
export const MAX_NUMBER = 0x3fff;
/** The highest number that can be represented using 16x3. */
export const MAX_16BIT = 0xffff;
/** The highest number that can be represented using 28x4. */
export const MAX_28BIT = 0x0fffffff;
/** The highest number that can be represented using 32x5. */
export const MAX_32BIT = 0xffffffff;

const assertRange = (input: number, max: number, format: string) => {
  if (!Number.isInteger(input) || input < 0 || input > max) {
    throw new Error(
      `Value ${input} can't be encoded as ${format} (allowed: 0 - ${max})`
    );
  }
};

const assertLength = (input: Data, length: number, format: string) => {
  if (input.length !== length) {
    throw new Error(
      `${format} value must be ${length} bytes long, but is ${input.length} bytes long`
    );
  }
};

/** Splits a 14-bit number into two bytes (14x2 format). */
export const splitNumber = (input: number) => {
  assertRange(input, MAX_NUMBER, "14x2");
  return [(input >> 7) & 0x7f, input & 0x7f];
};

/** Merges two bytes (14x2 format) back into a number. */
export const mergeNumber = (input: Data) => {
  assertLength(input, 2, "14x2");
  return (input[0] & 0x7f) * 128 + (input[1] & 0x7f);
};

/** Encodes a 16-bit value into 3 bytes (16x3 format). */
export const encode16x3 = (input: number) => {
  assertRange(input, MAX_16BIT, "16x3");
  return [(input >> 14) & 0x03, (input >> 7) & 0x7f, input & 0x7f];
};

/** Decodes 3 bytes (16x3 format) into a 16-bit value. */
export const decode16x3 = (input: Data) => {
  assertLength(input, 3, "16x3");
  return (
    ((input[0] & 0x03) << 14) | ((input[1] & 0x7f) << 7) | (input[2] & 0x7f)
  );
};

/** Encodes a 28-bit value into 4 bytes (28x4 format). */
export const encode28x4 = (input: number) => {
  assertRange(input, MAX_28BIT, "28x4");
  return [
    (input >> 21) & 0x7f,
    (input >> 14) & 0x7f,
    (input >> 7) & 0x7f,
    input & 0x7f,
  ];
};

/** Decodes 4 bytes (28x4 format) into a 28-bit value. */
export const decode28x4 = (input: Data) => {
  assertLength(input, 4, "28x4");
  return (
    ((input[0] & 0x7f) << 21) |
    ((input[1] & 0x7f) << 14) |
    ((input[2] & 0x7f) << 7) |
    (input[3] & 0x7f)
  );
};

/** Encodes an unsigned 32-bit value into 5 bytes (32x5 format). */
export const encode32x5 = (input: number) => {
  assertRange(input, MAX_32BIT, "32x5");
  return [
    (input >>> 28) & 0x0f,
    (input >>> 21) & 0x7f,
    (input >>> 14) & 0x7f,
    (input >>> 7) & 0x7f,
    input & 0x7f,
  ];
};

/** Decodes 5 bytes (32x5 format) into an unsigned 32-bit value. */
export const decode32x5 = (input: Data) => {
  assertLength(input, 5, "32x5");
  return (
    (input[0] & 0x0f) * 2 ** 28 +
    (((input[1] & 0x7f) << 21) |
      ((input[2] & 0x7f) << 14) |
      ((input[3] & 0x7f) << 7) |
      (input[4] & 0x7f))
  );
};

/**
 * Encodes a byte array of length N into a byte array of length 2N (BAx2 format).
 * The least significant nibble of every byte comes first.
 */
export const encodeBAx2 = (input: Data) => {
  return [...input].flatMap((byte) => {
    assertRange(byte, 0xff, "BAx2");
    return [byte & 0x0f, (byte >> 4) & 0x0f];
  });
};

/** Decodes a BAx2 encoded byte array back into the original bytes. */
export const decodeBAx2 = (input: Data) => {
  if (input.length % 2 !== 0) {
    throw new Error(
      `BAx2 data must have an even length, but is ${input.length} bytes long`
    );
  }

  const output: number[] = [];
  for (let i = 0; i < input.length; i += 2) {
    output.push((input[i] & 0x0f) | ((input[i + 1] & 0x0f) << 4));
  }
  return output;
};

/**
 * Returns the number of bytes (on the wire) that a BAx2 bitmap
 * with the given number of entries needs: (((count - 1) / 8) + 1) * 2.
 */
export const bitmapBAx2Length = (count: number) =>
  (Math.floor((Math.max(count, 1) - 1) / 8) + 1) * 2;

/**
 * Encodes a list of 1-based entries (e.g. ports or channels) into a BAx2 bitmap.
 * Entry 1 is bit 0 of the first byte. `count` is the total number of entries
 * the bitmap needs to describe, e.g. the number of MIDI ports of the device.
 */
export const encodeBitmapBAx2 = (entries: number[], count: number) => {
  const bytes = new Array(bitmapBAx2Length(count) / 2).fill(0);

  for (const entry of entries) {
    if (!Number.isInteger(entry) || entry < 1 || entry > bytes.length * 8) {
      throw new Error(`Bitmap entry ${entry} is out of range (1 - ${count})`);
    }
    bytes[Math.floor((entry - 1) / 8)] |= 1 << (entry - 1) % 8;
  }

  return encodeBAx2(bytes);
};

/** Decodes a BAx2 bitmap into a list of 1-based entries that are set. */
export const decodeBitmapBAx2 = (input: Data) => {
  const entries: number[] = [];
  decodeBAx2(input).forEach((byte, index) => {
    for (let bit = 0; bit < 8; bit++) {
      if (byte & (1 << bit)) {
        entries.push(index * 8 + bit + 1);
      }
    }
  });
  return entries;
};

/** Value of an 8.8 dB parameter that represents mute / -infinity. */
export const FIXED_8_8_MUTE = 0x8000;

/**
 * Converts a dB value to a 16-bit 8.8 fixed point value (two's complement).
 * `-Infinity` is converted to 0x8000 (mute). Values are clamped to ±127.9961 dB.
 */
export const toFixed8_8 = (dB: number) => {
  if (dB === -Infinity) {
    return FIXED_8_8_MUTE;
  }
  const value = Math.max(-0x7fff, Math.min(0x7fff, Math.round(dB * 256)));
  return value & 0xffff;
};

/** Converts a 16-bit 8.8 fixed point value to dB. 0x8000 is returned as `-Infinity`. */
export const fromFixed8_8 = (input: number) => {
  if (input === FIXED_8_8_MUTE) {
    return -Infinity;
  }
  return fromSigned16(input) / 256;
};

/** Encodes a dB value as 8.8 fixed point in 16x3 format. */
export const encodeDb16x3 = (dB: number) => encode16x3(toFixed8_8(dB));

/** Decodes an 8.8 fixed point value in 16x3 format to dB. */
export const decodeDb16x3 = (input: Data) => fromFixed8_8(decode16x3(input));

/** Converts a signed integer (-32768 - 32767) to a 16-bit two's complement value. */
export const toSigned16 = (input: number) => {
  if (!Number.isInteger(input) || input < -0x8000 || input > 0x7fff) {
    throw new Error(`Value ${input} is not a signed 16-bit integer`);
  }
  return input & 0xffff;
};

/** Converts a 16-bit two's complement value to a signed integer. */
export const fromSigned16 = (input: number) =>
  input >= 0x8000 ? input - 0x10000 : input;

/** Encodes a signed 16-bit integer (e.g. a pan value) in 16x3 format. */
export const encodeSigned16x3 = (input: number) =>
  encode16x3(toSigned16(input));

/** Decodes a signed 16-bit integer (e.g. a pan value) from 16x3 format. */
export const decodeSigned16x3 = (input: Data) =>
  fromSigned16(decode16x3(input));

/** Converts a value (e.g. a frequency in Hz) to unsigned 16.12 fixed point (28 bits). */
export const toFixed16_12 = (input: number) => {
  const value = Math.round(input * 4096);
  assertRange(value, MAX_28BIT, "16.12");
  return value;
};

/** Converts an unsigned 16.12 fixed point value to a number. */
export const fromFixed16_12 = (input: number) => input / 4096;

/** Encodes a 16.12 fixed point value (e.g. a frequency in Hz) in 28x4 format. */
export const encodeFixed16_12 = (input: number) =>
  encode28x4(toFixed16_12(input));

/** Decodes a 16.12 fixed point value (e.g. a frequency in Hz) from 28x4 format. */
export const decodeFixed16_12 = (input: Data) =>
  fromFixed16_12(decode28x4(input));

/** Encodes an IPv4 address (e.g. "192.168.1.100") in 32x5 format. */
export const encodeIPv4 = (address: string) => {
  const parts = address.split(".").map(Number);
  if (
    parts.length !== 4 ||
    parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)
  ) {
    throw new Error(`Invalid IPv4 address: ${address}`);
  }
  return encode32x5(
    ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]
  );
};

/** Decodes an IPv4 address from 32x5 format. */
export const decodeIPv4 = (input: Data) => {
  const value = decode32x5(input);
  return [
    Math.floor(value / 2 ** 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ].join(".");
};

/**
 * Encodes a list of MIDI channels (1 - 16) as a 16-bit channel mask
 * (0x0001 = channel 1 … 0x8000 = channel 16) in 16x3 format.
 */
export const encodeMidiChannelMask = (channels: number[]) => {
  let mask = 0;
  for (const channel of channels) {
    if (!Number.isInteger(channel) || channel < 1 || channel > 16) {
      throw new Error(`MIDI channel ${channel} is out of range (1 - 16)`);
    }
    mask |= 1 << (channel - 1);
  }
  return encode16x3(mask);
};

/** Decodes a 16-bit MIDI channel mask in 16x3 format to a list of channels (1 - 16). */
export const decodeMidiChannelMask = (input: Data) => {
  const mask = decode16x3(input);
  const channels: number[] = [];
  for (let i = 0; i < 16; i++) {
    if (mask & (1 << i)) {
      channels.push(i + 1);
    }
  }
  return channels;
};

export const getBit = (input: number, bitPosition: number) => {
  return (input & (1 << bitPosition)) === 0 ? 0 : 1;
};

/** Returns a random 7-bit number (0-127) */
export const random7bit = () => {
  return Math.floor(Math.random() * 128);
};

/** Returns a random 28-bit number, e.g. for session IDs. */
export const random28bit = () => {
  return Math.floor(Math.random() * (MAX_28BIT + 1));
};
