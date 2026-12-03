import { SubIdBlockValue, createBlockCodec, field } from "./sub-id-block";

// ---------------------------------------------------------------------------
// MIDI event flags, shared by filters, monitors and AMP
// ---------------------------------------------------------------------------

/** MIDI channel message event flags (filters, monitors, AMP event types). */
export enum MIDIChannelMessageFlags {
  /** Note Off (0x8n). */
  NoteOff = 1 << 0,
  /** Note On (0x9n). */
  NoteOn = 1 << 1,
  /** Poly Key Pressure / Poly Aftertouch (0xAn). */
  PolyKeyPressure = 1 << 2,
  /** Control Change (0xBn). */
  ControlChange = 1 << 3,
  /** Program Change (0xCn). */
  ProgramChange = 1 << 4,
  /** Channel Pressure / Mono Aftertouch (0xDn). */
  ChannelPressure = 1 << 5,
  /** Pitch Bend (0xEn). */
  PitchBend = 1 << 6,
}

/** MIDI system message event flags #1. */
export enum MIDISystemMessageFlags1 {
  /** Timing Clock (0xF8). */
  TimingClock = 1 << 0,
  /** Start (0xFA). */
  Start = 1 << 1,
  /** Continue (0xFB). */
  Continue = 1 << 2,
  /** Stop (0xFC). */
  Stop = 1 << 3,
  /** Time Code Quarter Frame (0xF1). */
  TimeCodeQuarterFrame = 1 << 4,
  /** Song Position Pointer (0xF2). */
  SongPositionPointer = 1 << 5,
  /** Song Select (0xF3). */
  SongSelect = 1 << 6,
}

/** MIDI system message event flags #2. */
export enum MIDISystemMessageFlags2 {
  /** Tune Request (0xF6). */
  TuneRequest = 1 << 0,
  /** Active Sensing (0xFE). */
  ActiveSensing = 1 << 1,
  /** Reset (0xFF). */
  Reset = 1 << 2,
  /** System Exclusive (0xF0). */
  SystemExclusive = 1 << 3,
}

const midiEventFlags = createBlockCodec({
  /** Channel message flags, see {@link MIDIChannelMessageFlags}. */
  channel: field.byte(0x01),
  /** System message flags #1, see {@link MIDISystemMessageFlags1}. */
  system1: field.byte(0x02),
  /** System message flags #2, see {@link MIDISystemMessageFlags2}. */
  system2: field.byte(0x03),
});

export type MIDIEventFlags = SubIdBlockValue<typeof midiEventFlags.schema>;

/**
 * Decodes a MIDI event flags parameter block, used by `MIDIInfo:PortMonitorDetailEnableIn/Out`
 * and `MIDIPortInfo:PortMonitorDetailIn/Out`.
 */
export const decodeMIDIEventFlags = midiEventFlags.decode;
/** Encodes a MIDI event flags parameter block. */
export const encodeMIDIEventFlags = midiEventFlags.encode;

// ---------------------------------------------------------------------------
// MIDIInfo:PortMonitorDetailDisplayIn/Out
// ---------------------------------------------------------------------------

const portMonitorDetailDisplay = createBlockCodec({
  /** Icon ID (0 – `MIDIInfo:PortMonitorDetailIconMax`), 0 = blank icon. */
  iconId: field.byte(0x01),
  /** Level (0 – `DeviceInfo:DisplayBrightnessMax`), 0 = off. */
  level: field.byte(0x02),
  /** Priority (0 – 127), 127 = highest priority. */
  priority: field.byte(0x03),
});

export type PortMonitorDetailDisplay = SubIdBlockValue<
  typeof portMonitorDetailDisplay.schema
>;
/** Decodes `MIDIInfo:PortMonitorDetailDisplayIn/Out`. */
export const decodePortMonitorDetailDisplay = portMonitorDetailDisplay.decode;
/** Encodes `MIDIInfo:PortMonitorDetailDisplayIn/Out`. */
export const encodePortMonitorDetailDisplay = portMonitorDetailDisplay.encode;

// ---------------------------------------------------------------------------
// MIDIPortInfo filters, remaps and CC processors
// ---------------------------------------------------------------------------

const filterSystem = createBlockCodec({
  /** System messages to filter, see {@link MIDISystemMessageFlags1}. */
  system1: field.byte(0x01),
  /** System messages to filter, see {@link MIDISystemMessageFlags2}. */
  system2: field.byte(0x02),
});

export type FilterSystem = SubIdBlockValue<typeof filterSystem.schema>;
/** Decodes `MIDIPortInfo:FilterSystemIn/Out`. */
export const decodeFilterSystem = filterSystem.decode;
/** Encodes `MIDIPortInfo:FilterSystemIn/Out`. */
export const encodeFilterSystem = filterSystem.encode;

const filterChannel = createBlockCodec({
  /** Channel messages to filter, see {@link MIDIChannelMessageFlags}. */
  channel: field.byte(0x01),
});

export type FilterChannel = SubIdBlockValue<typeof filterChannel.schema>;
/** Decodes `MIDIPortInfo:FilterChannelIn/Out` (requires the MIDIChannel ArgID). */
export const decodeFilterChannel = filterChannel.decode;
/** Encodes `MIDIPortInfo:FilterChannelIn/Out`. */
export const encodeFilterChannel = filterChannel.encode;

const remapChannel = createBlockCodec({
  /** Channel (1 – 16) for Note Off events (0x8n). */
  noteOff: field.byte(0x01),
  /** Channel (1 – 16) for Note On events (0x9n). */
  noteOn: field.byte(0x02),
  /** Channel (1 – 16) for Poly Key Pressure events (0xAn). */
  polyKeyPressure: field.byte(0x03),
  /** Channel (1 – 16) for Control Change events (0xBn). */
  controlChange: field.byte(0x04),
  /** Channel (1 – 16) for Program Change events (0xCn). */
  programChange: field.byte(0x05),
  /** Channel (1 – 16) for Channel Pressure events (0xDn). */
  channelPressure: field.byte(0x06),
  /** Channel (1 – 16) for Pitch Bend events (0xEn). */
  pitchBend: field.byte(0x07),
});

export type RemapChannel = SubIdBlockValue<typeof remapChannel.schema>;
/** Decodes `MIDIPortInfo:RemapChannelIn/Out` (requires the MIDIChannel ArgID). */
export const decodeRemapChannel = remapChannel.decode;
/** Encodes `MIDIPortInfo:RemapChannelIn/Out`. */
export const encodeRemapChannel = remapChannel.encode;

/** Operating modes of a CC processor. */
export enum CCProcessorMode {
  /** Processor is inactive. */
  Disable = 0x00,
  /** Matching CC events (channel and CCID1 – CCID2) are deleted. */
  StopFilter = 0x01,
  /** Matching CC events are passed to the next CC processor that is not a pass filter. */
  PassFilter = 0x02,
  /** Matching CC events (CCID1) are remapped to CCID2. */
  Remap = 0x03,
}

const ccProcessor = createBlockCodec({
  mode: field.byte<CCProcessorMode>(0x01),
  /** MIDI channels (1 – 16) to match. */
  channels: field.midiChannels(0x02),
  /** First CC ID (filters) or CC ID to replace (remap). */
  ccId1: field.byte(0x03),
  /** Last CC ID (filters) or replacement CC ID (remap). */
  ccId2: field.byte(0x04),
});

export type CCProcessor = SubIdBlockValue<typeof ccProcessor.schema>;
/** Decodes `MIDIPortInfo:CCProcessorIn/Out` (requires the MIDICCProcessorID ArgID). */
export const decodeCCProcessor = ccProcessor.decode;
/** Encodes `MIDIPortInfo:CCProcessorIn/Out`. */
export const encodeCCProcessor = ccProcessor.encode;

// ---------------------------------------------------------------------------
// MIDIPortInfo automation control ports
// ---------------------------------------------------------------------------

/** Bit flags of the program selector configuration (sub-ID 0x01). */
export enum ProgramSelectorFlags {
  /** Selector is enabled. */
  Enabled = 1 << 0,
  /** Use MIDI Control Change events (0xBn), otherwise Program Change events (0xCn). */
  UseControlChange = 1 << 1,
  /** Allow wraparound in Increment/Decrement mode. */
  Wraparound = 1 << 2,
  /** Invert the controller values in Continuous mode. */
  Invert = 1 << 3,
}

/** Operating modes of a program selector when using MIDI Control Change events. */
export enum ProgramSelectorCCMode {
  /** Use a fader to cycle through or pushbuttons to select specific programs. */
  Continuous = 1,
  /** Use two pushbuttons to cycle through programs. */
  IncrementDecrement = 2,
  /** Use one pushbutton to toggle between two programs (OFF and ON). */
  Toggle = 3,
}

const programSelector = createBlockCodec({
  /** See {@link ProgramSelectorFlags}. */
  flags: field.byte(0x01),
  /** MIDI channels (1 – 16) to use. */
  channels: field.midiChannels(0x02),
  /** Minimum program number (1 – N). */
  minProgram: field.byte(0x03),
  /** Maximum program number (1 – N). */
  maxProgram: field.byte(0x04),
  ccMode: field.byte<ProgramSelectorCCMode>(0x05),
  /** Controller ID for Continuous and Toggle modes, Increment controller ID. */
  ccId1: field.byte(0x06),
  /** Decrement controller ID for Increment/Decrement mode. */
  ccId2: field.byte(0x07),
  /** Minimum CC value in Continuous mode. */
  minCCValue: field.byte(0x08),
  /** Maximum CC value in Continuous mode. */
  maxCCValue: field.byte(0x09),
  /** Minimum CC value to be treated as ON in Increment/Decrement and Toggle modes. */
  onCCValue: field.byte(0x0a),
  /** Program to use when OFF in Toggle mode. */
  offProgram: field.byte(0x0b),
  /** Program to use when ON in Toggle mode. */
  onProgram: field.byte(0x0c),
});

export type ProgramSelector = SubIdBlockValue<typeof programSelector.schema>;
/**
 * Decodes a program selector parameter block
 * (`MIDIPortInfo:PresetSelector`, `SceneSelector`, `MixerSnapshotSelector`).
 */
export const decodeProgramSelector = programSelector.decode;
/** Encodes a program selector parameter block. */
export const encodeProgramSelector = programSelector.encode;

/** Bit flags of the automation control configuration (sub-ID 0x01). */
export enum AutomationControlFlags {
  /** Automation control is enabled. */
  Enabled = 1 << 0,
  /** MIDI values are inverted (127 is the lowest value). */
  Invert = 1 << 1,
  /**
   * MIDI value must change between ON and OFF states to trigger
   * (makes a fader act like a pushbutton).
   */
  Toggle = 1 << 2,
  /** Momentary switch, the state changes every time the MIDI value goes to ON. */
  Momentary = 1 << 3,
}

const automationControl = createBlockCodec({
  /** See {@link AutomationControlFlags}. */
  flags: field.byte(0x01),
  /** MIDI channels (1 – 16) to use. */
  channels: field.midiChannels(0x02),
  /** MIDI continuous controller number (0 – 127). */
  ccId: field.byte(0x03),
  /** CC value at and above which the control is ON. */
  onCCValue: field.byte(0x04),
});

export type AutomationControl = SubIdBlockValue<
  typeof automationControl.schema
>;
/**
 * Decodes an automation control parameter block (`MIDIPortInfo:FailoverArmControl`
 * through `AudioGlobalMuteControl`).
 */
export const decodeAutomationControl = automationControl.decode;
/** Encodes an automation control parameter block. */
export const encodeAutomationControl = automationControl.encode;
