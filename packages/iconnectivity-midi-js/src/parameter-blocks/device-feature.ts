import {
  ControlButtonState,
  USBPortStatus,
} from "../data-classes/device-feature";
import { Data, toArray } from "../util/data";
import {
  SubIdBlockValue,
  SubIdField,
  createBlockCodec,
  field,
} from "./sub-id-block";

// ---------------------------------------------------------------------------
// Failover trigger (DeviceFeature:FailoverAudioTrigger / FailoverMIDITrigger)
// ---------------------------------------------------------------------------

/** Trigger levels of the failover trigger parameter block (sub-ID 0x01). */
export enum FailoverTriggerLevel {
  /** Host has enumerated the device and is sending USB start of frame (SOF). */
  Enumerated = 1,
  /**
   * Host is sending any data (could be digital silence) to USB audio OUT
   * endpoint or any data to USB MIDI OUT endpoint.
   */
  SendingData = 2,
  /**
   * Host is sending non-zero data to a specific audio channel or any valid
   * MIDI data to a specific MIDI port.
   */
  SendingNonZeroData = 3,
}

const failoverTrigger = createBlockCodec({
  /** Trigger level for switching from master to backup. */
  level: field.byte<FailoverTriggerLevel>(0x01),
  /** Audio trigger channel or MIDI trigger port (1 – N), only used if level = 3. */
  channelOrPort: field.byte(0x02),
  /**
   * Number of USB frames (1 – 16363) that must fail to meet the trigger level
   * before switching from master to backup. One frame is 125 microseconds.
   */
  timeout: field.u14(0x03),
});

export type FailoverTrigger = SubIdBlockValue<typeof failoverTrigger.schema>;
/** Decodes a failover trigger parameter block. */
export const decodeFailoverTrigger = failoverTrigger.decode;
/** Encodes a failover trigger parameter block. */
export const encodeFailoverTrigger = failoverTrigger.encode;

// ---------------------------------------------------------------------------
// USB port status (DeviceFeature:FailoverUSBPortStatus)
// ---------------------------------------------------------------------------

export interface FailoverUSBPortStatus {
  usb1Audio: USBPortStatus;
  usb1MIDI: USBPortStatus;
  usb2Audio: USBPortStatus;
  usb2MIDI: USBPortStatus;
}

/** Decodes the 4-byte `DeviceFeature:FailoverUSBPortStatus` value. */
export const decodeFailoverUSBPortStatus = (
  data: Data
): FailoverUSBPortStatus => {
  if (data.length !== 4) {
    throw new Error("FailoverUSBPortStatus must be 4 bytes long");
  }
  return {
    usb1Audio: data[0],
    usb1MIDI: data[1],
    usb2Audio: data[2],
    usb2MIDI: data[3],
  };
};

// ---------------------------------------------------------------------------
// System events (DeviceFeature:SysEvnt*)
// ---------------------------------------------------------------------------

/**
 * Actions of the system event parameter block for hardware control port
 * outputs, the failover arm state, ACAs and the audio global mute state.
 */
export enum SystemEventAction {
  /** The state is not affected by the event. */
  Unaffected = 0,
  /** Set active (port active, failover armed, ACA active, mute on). */
  SetActive = 1,
  /** Set inactive (port inactive, failover disarmed, ACA inactive, mute off). */
  SetInactive = 2,
  /** Toggle between active and inactive state. */
  Toggle = 3,
}

/** Modes of the preset/scene/mixer snapshot change structures of system events. */
export enum SystemEventLoadMode {
  /** Not affected by the event. */
  Unaffected = 0,
  /** Load the specified preset/scene/snapshot. */
  Load = 1,
  /** Increment the preset/scene/snapshot. */
  Increment = 2,
  /** Decrement the preset/scene/snapshot. */
  Decrement = 3,
}

/** Preset load, scene change or mixer snapshot change action of a system event. */
export type SystemEventLoad =
  | { mode: SystemEventLoadMode.Unaffected }
  | { mode: SystemEventLoadMode.Load; value: number }
  | {
      mode: SystemEventLoadMode.Increment | SystemEventLoadMode.Decrement;
      /** Lowest value to load. */
      min: number;
      /** Highest value to load. */
      max: number;
      /** Wrap around between the minimum and maximum value. */
      wraparound: boolean;
    };

const loadField = (id: number): SubIdField<SystemEventLoad> =>
  field.custom<SystemEventLoad>(
    id,
    4,
    ([mode, a, b, flags]) => {
      switch (mode) {
        case SystemEventLoadMode.Load:
          return { mode, value: a };
        case SystemEventLoadMode.Increment:
        case SystemEventLoadMode.Decrement:
          return { mode, min: a, max: b, wraparound: Boolean(flags & 0x01) };
        default:
          return { mode: SystemEventLoadMode.Unaffected };
      }
    },
    (v) => {
      switch (v.mode) {
        case SystemEventLoadMode.Load:
          return [v.mode, v.value, 0, 0];
        case SystemEventLoadMode.Increment:
        case SystemEventLoadMode.Decrement:
          return [v.mode, v.min, v.max, v.wraparound ? 1 : 0];
        default:
          return [SystemEventLoadMode.Unaffected, 0, 0, 0];
      }
    }
  );

/** An automation control for audio (ACA) action of a system event. */
export interface SystemEventACA {
  action: SystemEventAction;
  /** ACA ID (1 – `AudioInfo:AudioAutomationControlMax`). */
  acaId: number;
}

const acaField = (id: number) =>
  field.custom<SystemEventACA>(
    id,
    2,
    ([action, acaId]) => ({ action, acaId }),
    (v) => [v.action, v.acaId]
  );

const systemEvent = createBlockCodec({
  /** Hardware control port #1 output state (port must be configured as an output). */
  controlPort1: field.byte<SystemEventAction>(0x01),
  /** Hardware control port #2 output state. */
  controlPort2: field.byte<SystemEventAction>(0x02),
  /** Hardware control port #3 output state. */
  controlPort3: field.byte<SystemEventAction>(0x03),
  /** Hardware control port #4 output state. */
  controlPort4: field.byte<SystemEventAction>(0x04),
  /** Failover arm state (SetActive = arm, SetInactive = disarm). */
  failoverArm: field.byte<SystemEventAction>(0x05),
  /** Clears the failover alarm if true. */
  failoverAlarmClear: field.bool(0x06),
  /** Preset load (1 – `DeviceInfo:PresetMax`). */
  presetLoad: loadField(0x07),
  /** Scene change (1 – `DeviceInfo:SceneMax`). */
  sceneChange: loadField(0x08),
  /** Mixer snapshot change (1 – `AudioInfo:AudioMixerSnapshotMax`). */
  mixerSnapshotChange: loadField(0x09),
  /** Sends a MIDI panic if true. */
  panic: field.bool(0x0a),
  /** MIDI-Gob to send (1 – `MIDIInfo:MIDIGobMax`), 0 = none. */
  midiGob: field.byte(0x0b),
  /** ACA state #1 (switch type controls only). */
  aca1: acaField(0x0c),
  /** ACA state #2. */
  aca2: acaField(0x0d),
  /** ACA state #3. */
  aca3: acaField(0x0e),
  /** ACA state #4. */
  aca4: acaField(0x0f),
  /** Keyboard report group to send (1 – `DeviceInfo:KybdRptGrpMax`), 0 = none. */
  keyboardReportGroup: field.byte(0x10),
  /** Audio global mute state (SetActive = mute on, SetInactive = mute off). */
  audioGlobalMute: field.byte<SystemEventAction>(0x11),
});

export type SystemEvent = SubIdBlockValue<typeof systemEvent.schema>;
/** Decodes a system event parameter block (`DeviceFeature:SysEvnt*`). */
export const decodeSystemEvent = systemEvent.decode;
/** Encodes a system event parameter block (`DeviceFeature:SysEvnt*`). */
export const encodeSystemEvent = systemEvent.encode;

// ---------------------------------------------------------------------------
// Keyboard reports (DeviceFeature:KRGData)
// ---------------------------------------------------------------------------

/** Bit flags of the keyboard report port route. */
export enum KeyboardReportPortRoute {
  USBDevicePort1 = 1 << 0,
  USBDevicePort2 = 1 << 1,
}

/** Bit flags of the keyboard report flags. */
export enum KeyboardReportFlags {
  /** Keyboard report is enabled for sending. */
  Enabled = 1 << 0,
  /** A NULL keyboard report should be sent after sending this report. */
  SendNullReport = 1 << 1,
}

/** Bit flags of the keyboard report modifiers (left and right). */
export enum KeyboardModifier {
  Control = 1 << 0,
  Shift = 1 << 1,
  /** Alt key (option key on Mac). */
  Alt = 1 << 2,
  /** GUI key (command key on Mac). */
  GUI = 1 << 3,
}

export interface KeyboardReport {
  /** USB device ports to send the report to, see {@link KeyboardReportPortRoute}. */
  portRoute: number;
  /** See {@link KeyboardReportFlags}. */
  flags: number;
  /** Modifier keys, see {@link KeyboardModifier}. */
  modifiers: { left: number; right: number };
  /**
   * 6 keycodes. These are not ASCII codes, but Usage IDs as defined in HID Usage
   * Tables For Universal Serial Bus (Keyboard/Keypad Page 0x07). 0 = no keycode.
   */
  keycodes: number[];
}

const reportFields = (report: number) => {
  const base = report << 4;
  return {
    [`report${report}PortRoute`]: field.byte(base | 0x01),
    [`report${report}Flags`]: field.byte(base | 0x02),
    [`report${report}Modifiers`]: field.custom<KeyboardReport["modifiers"]>(
      base | 0x03,
      2,
      ([left, right]) => ({ left, right }),
      (v) => [v.left, v.right]
    ),
    [`report${report}Keycodes`]: field.bax2(base | 0x04, 6),
  };
};

const keyboardReportGroup = createBlockCodec({
  ...reportFields(1),
  ...reportFields(2),
  ...reportFields(3),
  ...reportFields(4),
});

/**
 * The four keyboard reports of a keyboard report group. Reports or properties
 * that weren't included in the parameter block are undefined.
 */
export type KeyboardReportGroup = [
  Partial<KeyboardReport>,
  Partial<KeyboardReport>,
  Partial<KeyboardReport>,
  Partial<KeyboardReport>
];

/** Decodes a keyboard report group (`DeviceFeature:KRGData`). */
export const decodeKeyboardReportGroup = (data: Data): KeyboardReportGroup => {
  const raw = keyboardReportGroup.decode(data) as Record<string, any>;
  const reports = [1, 2, 3, 4].map((r) => {
    const report: Partial<KeyboardReport> = {};
    if (raw[`report${r}PortRoute`] !== undefined)
      report.portRoute = raw[`report${r}PortRoute`];
    if (raw[`report${r}Flags`] !== undefined)
      report.flags = raw[`report${r}Flags`];
    if (raw[`report${r}Modifiers`] !== undefined)
      report.modifiers = raw[`report${r}Modifiers`];
    if (raw[`report${r}Keycodes`] !== undefined)
      report.keycodes = raw[`report${r}Keycodes`];
    return report;
  });
  return reports as KeyboardReportGroup;
};

/**
 * Encodes a keyboard report group (`DeviceFeature:KRGData`). Only the reports
 * and properties that are set are included. Keycode lists are padded to 6.
 */
export const encodeKeyboardReportGroup = (
  reports: Array<Partial<KeyboardReport> | undefined>
) => {
  if (reports.length > 4) {
    throw new Error("A keyboard report group contains at most 4 reports");
  }
  const raw: Record<string, unknown> = {};
  reports.forEach((report, i) => {
    if (!report) return;
    const r = i + 1;
    raw[`report${r}PortRoute`] = report.portRoute;
    raw[`report${r}Flags`] = report.flags;
    raw[`report${r}Modifiers`] = report.modifiers;
    if (report.keycodes) {
      if (report.keycodes.length > 6) {
        throw new Error("A keyboard report contains at most 6 keycodes");
      }
      raw[`report${r}Keycodes`] = [
        ...report.keycodes,
        ...new Array(6 - report.keycodes.length).fill(0),
      ];
    }
  });
  return keyboardReportGroup.encode(raw as any);
};

// ---------------------------------------------------------------------------
// Control buttons (DeviceFeature:ControlButtonConfigFlags / ColourFlags)
// ---------------------------------------------------------------------------

/** Control button state when a preset is loaded (bits 5 – 4 of ControlButtonConfigFlags). */
export enum ControlButtonPresetState {
  Inactive = 0,
  SingleClick = 1,
  DoubleClick = 2,
  /** The state doesn't change when a preset is loaded. */
  NoChange = 3,
}

export interface ControlButtonConfig {
  /** Control button is enabled. */
  enabled: boolean;
  /** Double-click is enabled (otherwise only single-click). */
  doubleClick: boolean;
  /** Double-click state is exclusive to single-click state (otherwise inclusive). */
  doubleClickExclusive: boolean;
  /** Mode is momentary (otherwise latching). */
  momentary: boolean;
  /**
   * State when a preset is loaded. Only used if the mode is latching,
   * momentary buttons are always inactive.
   */
  presetState: ControlButtonPresetState;
}

/** Decodes `DeviceFeature:ControlButtonConfigFlags`. */
export const decodeControlButtonConfig = (
  data: Data | number
): ControlButtonConfig => {
  const value = typeof data === "number" ? data : data[0];
  return {
    enabled: Boolean(value & 0x01),
    doubleClick: Boolean(value & 0x02),
    doubleClickExclusive: Boolean(value & 0x04),
    momentary: Boolean(value & 0x08),
    presetState: (value >> 4) & 0x03,
  };
};

/** Encodes `DeviceFeature:ControlButtonConfigFlags` (1 byte). */
export const encodeControlButtonConfig = (config: ControlButtonConfig) => [
  (config.enabled ? 0x01 : 0) |
    (config.doubleClick ? 0x02 : 0) |
    (config.doubleClickExclusive ? 0x04 : 0) |
    (config.momentary ? 0x08 : 0) |
    ((config.presetState & 0x03) << 4),
];

/** LEDs of a control button colour, combine them for mixed colours. */
export enum LEDColour {
  Red = 1 << 0,
  Green = 1 << 1,
  Blue = 1 << 2,
}

/** Flashing frequency of a control button. */
export enum FlashFrequency {
  /** Slowest. */
  X1 = 0,
  X2 = 1,
  X4 = 2,
  /** Fastest. */
  X8 = 3,
}

/** Flashing duty cycle of a control button (main/alt). */
export enum FlashDutyCycle {
  D50_50 = 0,
  D75_25 = 1,
  D88_12 = 2,
  D94_6 = 3,
}

export interface ControlButtonColour {
  /** Main colour, see {@link LEDColour}. */
  main: number;
  /** Alternative colour (when flashing), see {@link LEDColour}. */
  alt: number;
  /** Flashing is enabled (otherwise only the main colour is used). */
  flashing: boolean;
  frequency: FlashFrequency;
  dutyCycle: FlashDutyCycle;
}

/** Colours of a control button for every {@link ControlButtonState}. */
export type ControlButtonColours = Record<
  ControlButtonState,
  ControlButtonColour
>;

const decodeColour = (colour: number, flash: number): ControlButtonColour => ({
  main: colour & 0x07,
  alt: (colour >> 4) & 0x07,
  flashing: Boolean(flash & 0x01),
  frequency: (flash >> 1) & 0x03,
  dutyCycle: (flash >> 3) & 0x03,
});

const encodeColour = (c: ControlButtonColour) => [
  (c.main & 0x07) | ((c.alt & 0x07) << 4),
  (c.flashing ? 1 : 0) |
    ((c.frequency & 0x03) << 1) |
    ((c.dutyCycle & 0x03) << 3),
];

/** Decodes `DeviceFeature:ControlButtonColourFlags` (6 bytes). */
export const decodeControlButtonColours = (
  data: Data
): ControlButtonColours => {
  const d = toArray(data);
  if (d.length !== 6) {
    throw new Error("ControlButtonColourFlags must be 6 bytes long");
  }
  return {
    [ControlButtonState.Inactive]: decodeColour(d[0], d[1]),
    [ControlButtonState.SingleClick]: decodeColour(d[2], d[3]),
    [ControlButtonState.DoubleClick]: decodeColour(d[4], d[5]),
  };
};

/** Encodes `DeviceFeature:ControlButtonColourFlags` (6 bytes). */
export const encodeControlButtonColours = (colours: ControlButtonColours) => [
  ...encodeColour(colours[ControlButtonState.Inactive]),
  ...encodeColour(colours[ControlButtonState.SingleClick]),
  ...encodeColour(colours[ControlButtonState.DoubleClick]),
];
