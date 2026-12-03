import { Data, toArray } from "../util/data";
import { SubIdBlockValue, createBlockCodec, field } from "./sub-id-block";

// Advanced MIDI processor (AMP) parameter blocks of the MIDIFeature data class.
// MIDI event types use the bits of `MIDIChannelMessageFlags`.

/** Special value of AMP pin connections that refers to the algorithm Entry / default route map. */
export const AMP_ENTRY_OR_DEFAULT = 0x7f;

/** Bit flags of the operator connection flags (sub-ID 0x02). */
export enum AMPConnectionFlags {
  /** The Y output pin is connected to the Modify function input. */
  YToModify = 1 << 0,
  /** The N output pin is connected to the Modify function input. */
  NToModify = 1 << 1,
}

/** Output pins of an AMP operator. */
export enum AMPPin {
  None = 0,
  Y = 1,
  N = 2,
  M = 3,
}

/** Order of MIDI events from the Y, N and M outputs to the algorithm Exit point. */
export enum AMPOutputOrder {
  YNM = 0,
  YMN = 1,
  NYM = 2,
  NMY = 3,
  MYN = 4,
  MNY = 5,
}

const opConnection = createBlockCodec({
  /** Algorithm ID (1 – N) this operator is assigned to, 0 if unassigned. */
  algorithmId: field.byte(0x01),
  /** See {@link AMPConnectionFlags}. */
  flags: field.byte(0x02),
  /**
   * Input pin connection: 0 = not connected, 1 – N = output of the operator with
   * this ID, 0x7F ({@link AMP_ENTRY_OR_DEFAULT}) = algorithm Entry point.
   */
  input: field.byte(0x03),
  /** Output pin of the operator connected to the input of this operator. */
  inputPin: field.byte<AMPPin>(0x04),
  /** MIDI channel (1 – 16) for events from an M pin, 0 = same as original event. */
  inputChannel: field.byte(0x05),
  outputOrder: field.byte<AMPOutputOrder>(0x06),
  /**
   * Y output pin to Exit point: 0 = not connected, 1 – N = custom route map ID,
   * 0x7F ({@link AMP_ENTRY_OR_DEFAULT}) = default route map.
   */
  yExit: field.byte(0x07),
  /** N output pin to Exit point, see `yExit`. */
  nExit: field.byte(0x08),
  /** M output pin to Exit point, see `yExit`. */
  mExit: field.byte(0x09),
});

export type AMPOpConnection = SubIdBlockValue<typeof opConnection.schema>;
/** Decodes `MIDIFeature:AMPOpConnection`. */
export const decodeAMPOpConnection = opConnection.decode;
/** Encodes `MIDIFeature:AMPOpConnection`. */
export const encodeAMPOpConnection = opConnection.encode;

/** Bit flags of the match and modify header flags (sub-ID 0x01). */
export enum AMPHeaderFlags {
  /** The function uses 1x16 mode, otherwise 2x8 mode. */
  Mode1x16 = 1 << 0,
}

const opMatchHeader = createBlockCodec({
  /** See {@link AMPHeaderFlags}. */
  flags: field.byte(0x01),
  /** MIDI event types to match, see `MIDIChannelMessageFlags`. */
  eventTypes: field.byte(0x02),
  /** MIDI channels (1 – 16) to match. */
  channels: field.midiChannels(0x03),
});

export type AMPOpMatchHeader = SubIdBlockValue<typeof opMatchHeader.schema>;
/** Decodes `MIDIFeature:AMPOpMatchHeader`. */
export const decodeAMPOpMatchHeader = opMatchHeader.decode;
/** Encodes `MIDIFeature:AMPOpMatchHeader`. */
export const encodeAMPOpMatchHeader = opMatchHeader.encode;

/** Bit flags of the match 2x8 and 1x16 flags (sub-ID 0x01). */
export enum AMPMatchFlags {
  /** Match function logic is inverted. */
  Invert = 1 << 0,
  /** A lookup table is used, otherwise the minimum and maximum values. */
  UseLookupTable = 1 << 1,
  /** 1x16 only: byte 3 (MSB) is used for the lookup table offset, otherwise byte 2 (LSB). */
  LookupMSB = 1 << 2,
}

const opMatch2x8 = createBlockCodec({
  /** See {@link AMPMatchFlags}. Must be the first sub-ID. */
  flags: field.byte(0x01),
  /** Lookup table ID (1 – N), 0 if unused. */
  lookupTableId: field.byte(0x02),
  /** Lookup table value used for matching. */
  lookupTableValue: field.byte(0x03),
  /** Minimum value used for matching. */
  min: field.byte(0x04),
  /** Maximum value used for matching. */
  max: field.byte(0x05),
});

export type AMPOpMatch2x8 = SubIdBlockValue<typeof opMatch2x8.schema>;
/** Decodes `MIDIFeature:AMPOpMatch2x8b2` / `AMPOpMatch2x8b3`. */
export const decodeAMPOpMatch2x8 = opMatch2x8.decode;
/** Encodes `MIDIFeature:AMPOpMatch2x8b2` / `AMPOpMatch2x8b3`. */
export const encodeAMPOpMatch2x8 = opMatch2x8.encode;

const opMatch1x16 = createBlockCodec({
  /** See {@link AMPMatchFlags}. */
  flags: field.byte(0x01),
  /** Lookup table ID (1 – N), 0 if unused. */
  lookupTableId: field.byte(0x02),
  /** Lookup table value used for matching. */
  lookupTableValue: field.byte(0x03),
  /** Minimum value used for matching (0 – 0x3FFF). */
  min: field.u14(0x04),
  /** Maximum value used for matching (0 – 0x3FFF). */
  max: field.u14(0x05),
});

export type AMPOpMatch1x16 = SubIdBlockValue<typeof opMatch1x16.schema>;
/** Decodes `MIDIFeature:AMPOpMatch1x16`. */
export const decodeAMPOpMatch1x16 = opMatch1x16.decode;
/** Encodes `MIDIFeature:AMPOpMatch1x16`. */
export const encodeAMPOpMatch1x16 = opMatch1x16.encode;

const opModifyHeader = createBlockCodec({
  /** See {@link AMPHeaderFlags}. */
  flags: field.byte(0x01),
  /** MIDI event types to modify, see `MIDIChannelMessageFlags`. */
  inEventTypes: field.byte(0x02),
  /** MIDI channels (1 – 16) to modify. */
  inChannels: field.midiChannels(0x03),
  /** Output MIDI event type (only 1 bit), 0 = same as the input event. */
  outEventType: field.byte(0x04),
  /** MIDI channels (1 – 16) for outgoing events, empty = same as the input event. */
  outChannels: field.midiChannels(0x05),
});

export type AMPOpModifyHeader = SubIdBlockValue<typeof opModifyHeader.schema>;
/** Decodes `MIDIFeature:AMPOpModifyHeaderBlock`. */
export const decodeAMPOpModifyHeader = opModifyHeader.decode;
/** Encodes `MIDIFeature:AMPOpModifyHeaderBlock`. */
export const encodeAMPOpModifyHeader = opModifyHeader.encode;

/** Processing behaviour when an input value is outside of the minimum / maximum in value. */
export enum AMPDefaultMode {
  /** Output is set to the input value, lookup table is not used. */
  Input = 0,
  /** Output is set to the input value, lookup table is used if enabled. */
  InputWithLookup = 1,
  /** Output is set to the minimum / maximum in value, lookup table is used if enabled. */
  Clamp = 2,
  /** Output is set to the default value, lookup table is not used. */
  DefaultValue = 3,
}

/** Bit flags of the modify 2x8 flags (sub-ID 0x01). */
export enum AMPModify2x8Flags {
  /** A lookup table is used. */
  UseLookupTable = 1 << 0,
  /** This output byte uses input byte 3, otherwise input byte 2. */
  UseInputByte3 = 1 << 1,
  /** The modify default value is used when the input is a 2-byte MIDI event. */
  UseDefaultFor2Byte = 1 << 2,
}

const opModify2x8 = createBlockCodec({
  /** See {@link AMPModify2x8Flags}. Must be the first sub-ID. */
  flags: field.byte(0x01),
  /** Lookup table ID (1 – N), 0 if unused. */
  lookupTableId: field.byte(0x02),
  minIn: field.byte(0x03),
  maxIn: field.byte(0x04),
  /** Can be greater than `maxOut` to invert. */
  minOut: field.byte(0x05),
  maxOut: field.byte(0x06),
  minDefaultMode: field.byte<AMPDefaultMode>(0x07),
  minDefaultValue: field.byte(0x08),
  maxDefaultMode: field.byte<AMPDefaultMode>(0x09),
  maxDefaultValue: field.byte(0x0a),
  /** Value used when the output is a 3-byte event but the input is a 2-byte event. */
  modifyDefaultValue: field.byte(0x0b),
});

export type AMPOpModify2x8 = SubIdBlockValue<typeof opModify2x8.schema>;
/** Decodes `MIDIFeature:AMPOpModify2x8b2` / `AMPOpModify2x8b3`. */
export const decodeAMPOpModify2x8 = opModify2x8.decode;
/** Encodes `MIDIFeature:AMPOpModify2x8b2` / `AMPOpModify2x8b3`. */
export const encodeAMPOpModify2x8 = opModify2x8.encode;

/** Bit flags of the modify 1x16 flags (sub-ID 0x01). */
export enum AMPModify1x16Flags {
  /** A lookup table is used. */
  UseLookupTable = 1 << 0,
  /** Input byte 2 (LSB) is used, otherwise 0x00. */
  UseInputLSB = 1 << 1,
  /** Input byte 3 (MSB) is used, otherwise 0x00. */
  UseInputMSB = 1 << 2,
  /** Use a fixed value for byte 2 (LSB) instead of a lookup table value. */
  FixedLSB = 1 << 3,
  /** Use a fixed value for byte 3 (MSB) instead of a lookup table value. */
  FixedMSB = 1 << 4,
  /** 2-byte input: byte 2 is used for the MSB and 0x00 for the LSB. */
  InputByte2IsMSB = 1 << 5,
  /** 2-byte output: the MSB of the result is used for byte 2. */
  OutputMSBToByte2 = 1 << 6,
}

const opModify1x16 = createBlockCodec({
  /** See {@link AMPModify1x16Flags}. */
  flags: field.byte(0x01),
  /** Lookup table ID (1 – N) for byte 2 (LSB), 0 if unused. */
  lookupTableIdLSB: field.byte(0x02),
  /** Lookup table ID (1 – N) for byte 3 (MSB), 0 if unused. */
  lookupTableIdMSB: field.byte(0x03),
  /** Fixed value for byte 2 (LSB). */
  fixedLSB: field.byte(0x04),
  /** Fixed value for byte 3 (MSB). */
  fixedMSB: field.byte(0x05),
  minIn: field.u14(0x06),
  maxIn: field.u14(0x07),
  /** Can be greater than `maxOut` to invert. */
  minOut: field.u14(0x08),
  maxOut: field.u14(0x09),
  minDefaultMode: field.byte<AMPDefaultMode>(0x0a),
  minDefaultValue: field.u14(0x0b),
  maxDefaultMode: field.byte<AMPDefaultMode>(0x0c),
  maxDefaultValue: field.u14(0x0d),
});

export type AMPOpModify1x16 = SubIdBlockValue<typeof opModify1x16.schema>;
/** Decodes `MIDIFeature:AMPOpModify1x16`. */
export const decodeAMPOpModify1x16 = opModify1x16.decode;
/** Encodes `MIDIFeature:AMPOpModify1x16`. */
export const encodeAMPOpModify1x16 = opModify1x16.encode;

/**
 * Indexed data: the first byte is an index into the data field (the starting
 * address), the remaining bytes are the data. Used by `DeviceInfo:DevUserData`,
 * `DeviceFeature:PresetUserData` and `MIDIFeature:AMPLUTData1/2`.
 */
export interface IndexedData {
  /** Starting address of the data. */
  index: number;
  data: number[];
}

/** Decodes indexed data (user data or AMP lookup table data). */
export const decodeIndexedData = (data: Data): IndexedData => {
  const bytes = toArray(data);
  if (bytes.length < 1) {
    throw new Error("Indexed data must contain at least an index");
  }
  return { index: bytes[0], data: bytes.slice(1) };
};

/** Encodes indexed data (user data or AMP lookup table data). */
export const encodeIndexedData = ({ index, data }: IndexedData) => [
  index,
  ...data,
];
