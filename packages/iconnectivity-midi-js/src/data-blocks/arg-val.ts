import { DataBlock, DataBlockType } from ".";
import { Data } from "../util/data";

/** MIDI monitor event IDs, used with {@link ArgValId.MIDIMonitorEventID}. */
export enum MidiMonitorEvent {
  /** No MIDI events. */
  None = 0,
  /** Note Off (0x8n), channel event. */
  NoteOff = 1,
  /** Note On (0x9n), channel event. */
  NoteOn = 2,
  /** Poly Aftertouch (0xAn), channel event. */
  PolyAftertouch = 3,
  /** Control Change (0xBn), channel event. */
  ControlChange = 4,
  /** Program Change (0xCn), channel event. */
  ProgramChange = 5,
  /** Mono Aftertouch (0xDn), channel event. */
  MonoAftertouch = 6,
  /** Pitch Bend (0xEn), channel event. */
  PitchBend = 7,
  /** Clock (0xF8), system common event 1. */
  Clock = 8,
  /** Start (0xFA), system common event 1. */
  Start = 9,
  /** Continue (0xFB), system common event 1. */
  Continue = 10,
  /** Stop (0xFC), system common event 1. */
  Stop = 11,
  /** MIDI Timecode Quarter Frame (0xF1), system common event 1. */
  MidiTimecodeQuarterFrame = 12,
  /** Song Position Pointer (0xF2), system common event 1. */
  SongPosition = 13,
  /** Song Select (0xF3), system common event 1. */
  SongSelect = 14,
  /** Tune Request (0xF6), system common event 2. */
  TuneRequest = 15,
  /** Active Sensing (0xFE), system common event 2. */
  ActiveSense = 16,
  /** System Reset (0xFF), system common event 2. */
  Reset = 17,
  /** System Exclusive (0xF0), system common event 2. */
  SystemExclusive = 18,
}

export enum ArgValId {
  /**
   * Area selection (0 – N), optional. Only applies to devices that support areas. 0 is
   * used for the work area, 1 – N is used for the shadow areas. Work area is used if
   * this argument is not supplied.
   */
  AreaID = 0x01,
  /**
   * Scene selection (0 – N). Only applies to devices and parameters that support
   * scenes. 0 is used for the currently active scene, 1 – N is used to specify a
   * particular scene. Use 0 for globals and parameters that do not support scenes.
   */
  SceneID = 0x02,
  /** Hardware port type (1 – N), see `HardwarePortType`. */
  HWPortType = 0x03,
  /** Hardware port ID (1 – N). */
  HWPortID = 0x04,
  /** MIDI port ID (1 – N). */
  MIDIPortID = 0x05,
  /** MIDI channel number (1 – 16). */
  MIDIChannel = 0x06,
  /**
   * AMP ID (1 – N). This specifies the AMP (advanced MIDI processor) algorithm ID,
   * the operator ID, the custom route map ID, or the lookup table ID (depends on
   * the parameter).
   */
  AMPID = 0x07,
  /** USB host controller MIDI ID (1 – N). */
  USBHMIDIID = 0x08,
  /**
   * Preset ID (1 – N). Can be used to read some preset parameters directly from
   * non-volatile storage without having to load a preset into the working area
   * or the shadow area.
   */
  PresetID = 0x09,
  /** MIDI control change processor ID (1 – N). */
  MIDICCProcessorID = 0x0a,
  /** MIDI monitor event ID (0 – N). Supported values: {@link MidiMonitorEvent} */
  MIDIMonitorEventID = 0x0b,
  /** MIDI-Gob ID (1 – N). */
  MIDIGobID = 0x0c,
  /** Keyboard report group ID (1 – N). */
  KybdRptGrpID = 0x0d,
  /** Control button ID (1 – N). */
  ControlButtonID = 0x0e,
  /** Audio port ID (1 – N). */
  AudioPortID = 0x10,
  /** Destination audio channel number (1 – N). */
  AudioChannelNumberDST = 0x11,
  /** Source audio channel number (1 – N). */
  AudioChannelNumberSRC = 0x12,
  /** Audio channel type (1 – N). */
  AudioChannelType = 0x13,
  /** Audio mixer snapshot ID (1 – N). */
  AudioMixerSnapshotID = 0x14,
  /** Automation control for audio ID (1 – N). */
  ACAID = 0x15,
}

export interface ArgumentValue {
  id: ArgValId;
  /** Argument value (1 byte), specific to the argument ID. */
  value: number;
}

/**
 * This data block is used to define argument values when reading parameters from a device or writing
 * parameters to a device. If argument value blocks are used, they should always precede the ParmList and
 * ParmVal blocks to which they apply. Not all arguments are applicable to every data class; see the details
 * for each data class for a list of valid arguments.
 */
export class ArgVal extends DataBlock {
  type = DataBlockType.ArgVal;

  constructor(public values: ArgumentValue[]) {
    super();
  }

  static fromData(data: Data) {
    const length = data[2] ?? 0;
    const values: ArgumentValue[] = [];

    if (data.length < 3 + length * 2) {
      throw new Error(
        `ArgVal block declares ${length} arguments, but is only ${data.length} bytes long`
      );
    }

    for (let i = 0; i < length; i++) {
      const id = data[3 + i * 2];
      const value = data[4 + i * 2];
      values.push({ id, value });
    }

    return new ArgVal(values);
  }

  /** Returns the value of the argument with the given ID, if it exists. */
  get(id: ArgValId) {
    return this.values.find((v) => v.id === id)?.value;
  }

  getInternalData() {
    return [this.values.length, ...this.values.flatMap((v) => [v.id, v.value])];
  }
}
