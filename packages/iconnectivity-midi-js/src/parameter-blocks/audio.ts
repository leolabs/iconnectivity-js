import { AudioClockType, AudioSampleRate } from "../data-classes/audio-info";
import { Data, toArray } from "../util/data";
import { mergeNumber, splitNumber } from "../util/number";
import {
  SubIdBlockValue,
  SubIdField,
  createBlockCodec,
  field,
} from "./sub-id-block";

/**
 * Audio control IDs. Used as sub-IDs of the AudioChannelTypeDetail and
 * AudioChannelControlValue parameter blocks and by `AudioAutomationInfo:AudioControlID`.
 */
export enum AudioControlID {
  /** No control (only used by `AudioAutomationInfo:AudioControlID`). */
  None = 0x00,
  Mute = 0x01,
  HighZ = 0x02,
  PhantomPower = 0x03,
  PhaseInversion = 0x04,
  StereoLink = 0x05,
  SoloEnable = 0x06,
  SoloPFL = 0x07,
  DimEnable = 0x08,
  Pad = 0x0f,
  Volume = 0x10,
  SoloVolume = 0x11,
  DimLevel = 0x12,
  Pan = 0x13,
  /** Frequency control (not supported by automation controls). */
  Frequency = 0x14,
}

// ---------------------------------------------------------------------------
// AudioChannelInfo:ChannelControlValueDST / ChannelControlValueSRC
// ---------------------------------------------------------------------------

const controlValues = createBlockCodec({
  mute: field.bool(AudioControlID.Mute),
  highZ: field.bool(AudioControlID.HighZ),
  phantomPower: field.bool(AudioControlID.PhantomPower),
  phaseInversion: field.bool(AudioControlID.PhaseInversion),
  stereoLink: field.bool(AudioControlID.StereoLink),
  soloEnable: field.bool(AudioControlID.SoloEnable),
  soloPFL: field.bool(AudioControlID.SoloPFL),
  dimEnable: field.bool(AudioControlID.DimEnable),
  pad: field.bool(AudioControlID.Pad),
  /** Volume in dB, -Infinity if the channel is silenced (0x8000). */
  volume: field.dB(AudioControlID.Volume),
  /** Solo volume in dB. */
  soloVolume: field.dB(AudioControlID.SoloVolume),
  /** Dim level in dB. */
  dimLevel: field.dB(AudioControlID.DimLevel),
  /** Pan value, positive values pan to the right, 0 is centered. */
  pan: field.signed16(AudioControlID.Pan),
  /** Frequency in Hz. */
  frequency: field.fixed16_12(AudioControlID.Frequency),
});

/** Control values of an audio channel. Controls the channel doesn't support are undefined. */
export type AudioControlValues = SubIdBlockValue<typeof controlValues.schema>;

/**
 * Decodes an AudioChannelControlValue parameter block
 * (`AudioChannelInfo:ChannelControlValueDST` / `ChannelControlValueSRC`).
 */
export const decodeAudioControlValues = controlValues.decode;

/**
 * Encodes an AudioChannelControlValue parameter block. Only the controls that
 * are set are included, so this can be used to change single controls.
 */
export const encodeAudioControlValues = controlValues.encode;

// ---------------------------------------------------------------------------
// AudioInfo:AudioChannelTypeDetail
// ---------------------------------------------------------------------------

/** Bit flags of the AudioChannelTypeDetail flags (sub-ID 0x00). */
export enum AudioChannelTypeFlags {
  /** Controls require the DST channel number (AudioChannelNumberDST ArgID). */
  RequiresDSTChannel = 1 << 0,
  /** Controls require the SRC channel number (AudioChannelNumberSRC ArgID). */
  RequiresSRCChannel = 1 << 1,
  /** Controls require the mixer snapshot number (AudioMixerSnapshotID ArgID). */
  RequiresMixerSnapshot = 1 << 2,
}

/** Capabilities shared by all audio controls. */
export interface AudioControlCapabilities {
  /** The control is editable. */
  editable: boolean;
  /** The control supports stereo link. */
  stereoLink: boolean;
}

export interface PadControlDetail extends AudioControlCapabilities {
  /** The pad applies to Line inputs. */
  line: boolean;
  /** The pad applies to Mic inputs. */
  mic: boolean;
  /** Pad value in dB. */
  pad: number;
}

export interface LevelControlDetail extends AudioControlCapabilities {
  /** The control supports the 0x8000 value (mute / -Infinity dB). Not used by dim level. */
  supportsMute: boolean;
  /** Minimum value in dB. */
  min: number;
  /** Maximum value in dB. */
  max: number;
  /** Resolution in dB. */
  resolution: number;
}

export interface PanControlDetail extends AudioControlCapabilities {
  /** Value of a signal panned fully right, the negative of it is fully left. */
  max: number;
}

export interface FrequencyControlDetail extends AudioControlCapabilities {
  /** Minimum frequency in Hz. */
  min: number;
  /** Maximum frequency in Hz. */
  max: number;
  /** Resolution in Hz. */
  resolution: number;
}

const decodeCapabilities = (flags: number): AudioControlCapabilities => ({
  editable: Boolean(flags & 0x01),
  stereoLink: Boolean(flags & 0x02),
});

const encodeCapabilities = (c: AudioControlCapabilities) =>
  (c.editable ? 0x01 : 0) | (c.stereoLink ? 0x02 : 0);

const switchDetail = (id: number): SubIdField<AudioControlCapabilities> =>
  field.custom(
    id,
    1,
    ([f]) => decodeCapabilities(f),
    (v) => [encodeCapabilities(v)]
  );

const dBField = field.dB(0);
const signedField = field.signed16(0);
const freqField = field.fixed16_12(0);

const levelDetail = (id: number): SubIdField<LevelControlDetail> =>
  field.custom(
    id,
    10,
    (d) => ({
      ...decodeCapabilities(d[0]),
      supportsMute: Boolean(d[0] & 0x04),
      min: dBField.decode(d.slice(1, 4)),
      max: dBField.decode(d.slice(4, 7)),
      resolution: dBField.decode(d.slice(7, 10)),
    }),
    (v) => [
      encodeCapabilities(v) | (v.supportsMute ? 0x04 : 0),
      ...dBField.encode(v.min),
      ...dBField.encode(v.max),
      ...dBField.encode(v.resolution),
    ]
  );

const channelTypeDetail = createBlockCodec({
  /** See {@link AudioChannelTypeFlags}. Always present. */
  flags: field.byte(0x00),
  mute: switchDetail(AudioControlID.Mute),
  highZ: switchDetail(AudioControlID.HighZ),
  phantomPower: switchDetail(AudioControlID.PhantomPower),
  phaseInversion: switchDetail(AudioControlID.PhaseInversion),
  stereoLink: switchDetail(AudioControlID.StereoLink),
  soloEnable: switchDetail(AudioControlID.SoloEnable),
  soloPFL: switchDetail(AudioControlID.SoloPFL),
  dimEnable: switchDetail(AudioControlID.DimEnable),
  pad: field.custom<PadControlDetail>(
    AudioControlID.Pad,
    4,
    (d) => ({
      ...decodeCapabilities(d[0]),
      line: Boolean(d[0] & 0x04),
      mic: Boolean(d[0] & 0x08),
      pad: dBField.decode(d.slice(1, 4)),
    }),
    (v) => [
      encodeCapabilities(v) | (v.line ? 0x04 : 0) | (v.mic ? 0x08 : 0),
      ...dBField.encode(v.pad),
    ]
  ),
  volume: levelDetail(AudioControlID.Volume),
  soloVolume: levelDetail(AudioControlID.SoloVolume),
  dimLevel: levelDetail(AudioControlID.DimLevel),
  pan: field.custom<PanControlDetail>(
    AudioControlID.Pan,
    4,
    (d) => ({
      ...decodeCapabilities(d[0]),
      max: signedField.decode(d.slice(1, 4)),
    }),
    (v) => [encodeCapabilities(v), ...signedField.encode(v.max)]
  ),
  frequency: field.custom<FrequencyControlDetail>(
    AudioControlID.Frequency,
    13,
    (d) => ({
      ...decodeCapabilities(d[0]),
      min: freqField.decode(d.slice(1, 5)),
      max: freqField.decode(d.slice(5, 9)),
      resolution: freqField.decode(d.slice(9, 13)),
    }),
    (v) => [
      encodeCapabilities(v),
      ...freqField.encode(v.min),
      ...freqField.encode(v.max),
      ...freqField.encode(v.resolution),
    ]
  ),
});

/** The controls an audio channel type supports. Unsupported controls are undefined. */
export type AudioChannelTypeDetail = SubIdBlockValue<
  typeof channelTypeDetail.schema
>;
/** Decodes `AudioInfo:AudioChannelTypeDetail`. */
export const decodeAudioChannelTypeDetail = channelTypeDetail.decode;
/** Encodes `AudioInfo:AudioChannelTypeDetail`. */
export const encodeAudioChannelTypeDetail = channelTypeDetail.encode;

// ---------------------------------------------------------------------------
// Fixed audio structures
// ---------------------------------------------------------------------------

const chunks = (data: Data, size: number, name: string) => {
  const bytes = toArray(data);
  if (bytes.length % size !== 0) {
    throw new Error(`${name} length must be a multiple of ${size} bytes`);
  }
  const result: number[][] = [];
  for (let i = 0; i < bytes.length; i += size) {
    result.push(bytes.slice(i, i + size));
  }
  return result;
};

export interface AudioConfig {
  /** Configuration ID (1 – N). */
  configId: number;
  sampleRate: AudioSampleRate;
}

/** Decodes `AudioInfo:AudioConfigSupport`. */
export const decodeAudioConfigSupport = (data: Data): AudioConfig[] =>
  chunks(data, 2, "AudioConfigSupport").map(([configId, sampleRate]) => ({
    configId,
    sampleRate,
  }));

/** Encodes `AudioInfo:AudioConfigSupport`. */
export const encodeAudioConfigSupport = (configs: AudioConfig[]) =>
  configs.flatMap((c) => [c.configId, c.sampleRate]);

export interface AudioClock {
  /** Clock ID (1 – N). */
  clockId: number;
  type: AudioClockType;
  /** Instance number (1 – N), e.g. the USB device port. */
  instance: number;
}

/** Decodes `AudioInfo:AudioClockSupport`. */
export const decodeAudioClockSupport = (data: Data): AudioClock[] =>
  chunks(data, 3, "AudioClockSupport").map(([clockId, type, instance]) => ({
    clockId,
    type,
    instance,
  }));

/** Encodes `AudioInfo:AudioClockSupport`. */
export const encodeAudioClockSupport = (clocks: AudioClock[]) =>
  clocks.flatMap((c) => [c.clockId, c.type, c.instance]);

/** A minimum and maximum value, e.g. `AudioInfo:AudioFrameWaitSupport`. */
export interface Range {
  min: number;
  max: number;
}

/** Decodes `AudioInfo:AudioFrameWaitSupport`. */
export const decodeAudioFrameWaitSupport = (data: Data): Range => {
  if (data.length !== 2) {
    throw new Error("AudioFrameWaitSupport must be 2 bytes long");
  }
  return { min: data[0], max: data[1] };
};

export interface PortChannelCountSupport {
  /** Configuration number (1 – `AudioInfo:AudioConfigCount`). */
  configId: number;
  /** Maximum sum of SRC and DST channels, 0 if unlimited. */
  sumMax: number;
  /** Maximum product of SRC and DST channels, 0 if unlimited. */
  productMax: number;
  dst: Range & { default: number };
  src: Range & { default: number };
}

/** Decodes `AudioPortInfo:PortChannelCountSupport`. */
export const decodePortChannelCountSupport = (
  data: Data
): PortChannelCountSupport[] =>
  chunks(data, 10, "PortChannelCountSupport").map((d) => ({
    configId: d[0],
    sumMax: d[1],
    productMax: mergeNumber(d.slice(2, 4)),
    dst: { min: d[4], max: d[5], default: d[8] },
    src: { min: d[6], max: d[7], default: d[9] },
  }));

/** Encodes `AudioPortInfo:PortChannelCountSupport`. */
export const encodePortChannelCountSupport = (
  values: PortChannelCountSupport[]
) =>
  values.flatMap((v) => [
    v.configId,
    v.sumMax,
    ...splitNumber(v.productMax),
    v.dst.min,
    v.dst.max,
    v.src.min,
    v.src.max,
    v.dst.default,
    v.src.default,
  ]);

/** DST and SRC channel counts of an audio port. */
export interface PortChannelCount {
  dst: number;
  src: number;
}

/**
 * Decodes `AudioPortInfo:PortChannelCountCurrentValue` /
 * `PortChannelCountRestartValue`.
 */
export const decodePortChannelCount = (data: Data): PortChannelCount => {
  if (data.length !== 2) {
    throw new Error("Channel count must be 2 bytes long");
  }
  return { dst: data[0], src: data[1] };
};

/** Encodes `AudioPortInfo:PortChannelCountRestartValue`. */
export const encodePortChannelCount = (count: PortChannelCount) => [
  count.dst,
  count.src,
];

/** A connection to an audio channel. Port and channel are 0 if not connected. */
export interface AudioChannelConnection {
  /** Audio port ID (1 – N), 0 = not connected. */
  portId: number;
  /** Audio channel number (1 – N), 0 = not connected. */
  channel: number;
}

/**
 * Decodes patchbay or link connections (2 bytes per DST channel):
 * `AudioPortInfo:PortPatchbay`, `PortChannelLink`, `AudioChannelInfo:ChannelPatchbay`
 * and `ChannelLink`.
 */
export const decodeAudioChannelConnections = (
  data: Data
): AudioChannelConnection[] =>
  chunks(data, 2, "Audio channel connections").map(([portId, channel]) => ({
    portId,
    channel,
  }));

/** Encodes patchbay or link connections (2 bytes per DST channel). */
export const encodeAudioChannelConnections = (
  connections: AudioChannelConnection[]
) => connections.flatMap((c) => [c.portId, c.channel]);

/** Alias of {@link decodeAudioChannelConnections} for link parameters. */
export const decodeChannelLinks = decodeAudioChannelConnections;
/** Alias of {@link decodeAudioChannelConnections} for patchbay parameters. */
export const decodePatchbay = decodeAudioChannelConnections;

/** Meter value of 0 dB (digital full scale), the maximum meter value. */
export const METER_0DB = 0x2000;

/** Converts a raw meter value (14-bit, 0x2000 = 0 dB) to dB. 0 is -Infinity. */
export const meterValueToDb = (value: number) =>
  20 * Math.log10(value / METER_0DB);

export interface MeterValue {
  /** Audio channel (1 – N). */
  channel: number;
  /** Raw meter value (0 – 0x2000). */
  valueRaw: number;
  /** Meter value in dB (0 dB = digital full scale, -Infinity = silence). */
  valueDb: number;
}

/** Decodes `AudioPortInfo:PortMeterDST` / `PortMeterSRC` (2 bytes per channel, 14x2). */
export const decodeMeterValues = (data: Data): MeterValue[] =>
  chunks(data, 2, "Meter values").map((d, i) => {
    const valueRaw = mergeNumber(d);
    return { channel: i + 1, valueRaw, valueDb: meterValueToDb(valueRaw) };
  });
