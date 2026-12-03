import { MIDIPortType } from "../data-classes/midi-port-info";
import { Data } from "../util/data";

/**
 * Info about the MIDI port a DevSesnVal message was sent on
 * (`SessionInfo:DevMIDIPortInfo` / `DeviceInfo:DevMIDIPortInfo`, 4 bytes).
 */
export type DevMIDIPortInfo =
  | {
      /** MIDI port ID (1 – N). */
      portId: number;
      type: MIDIPortType.DIN;
      /** DIN IN port (1 – N). */
      dinIn: number;
      /** DIN OUT port (1 – N). */
      dinOut: number;
    }
  | {
      portId: number;
      type: MIDIPortType.USBDevice;
      /** USB device port (1 – N). */
      usbDevicePort: number;
      /** MIDI port of the USB device port (1 – 16). */
      midiPort: number;
    }
  | {
      portId: number;
      type: MIDIPortType.USBHostController;
      /** USB host controller (1 – N). */
      hostController: number;
      /** USB host controller port (1 – N). */
      hostPort: number;
    }
  | {
      portId: number;
      type: MIDIPortType.Ethernet;
      /** Ethernet port (1 – N). */
      ethernetPort: number;
      /** RTP-MIDI session (1 – N). */
      session: number;
    }
  | {
      portId: number;
      /** A port type that isn't defined for DevMIDIPortInfo. */
      type: number;
      detail: [number, number];
    };

const assertLength = (data: Data, length: number, name: string) => {
  if (data.length !== length) {
    throw new Error(
      `${name} must be ${length} bytes long, but is ${data.length} bytes long`
    );
  }
};

/** Decodes a 4-byte DevMIDIPortInfo value. */
export const decodeDevMIDIPortInfo = (data: Data): DevMIDIPortInfo => {
  assertLength(data, 4, "DevMIDIPortInfo");
  const [portId, type, a, b] = data;

  switch (type) {
    case MIDIPortType.DIN:
      return { portId, type, dinIn: a, dinOut: b };
    case MIDIPortType.USBDevice:
      return { portId, type, usbDevicePort: a, midiPort: b };
    case MIDIPortType.USBHostController:
      return { portId, type, hostController: a, hostPort: b };
    case MIDIPortType.Ethernet:
      return { portId, type, ethernetPort: a, session: b };
    default:
      return { portId, type, detail: [a, b] };
  }
};

/** Encodes a DevMIDIPortInfo value into 4 bytes. */
export const encodeDevMIDIPortInfo = (info: DevMIDIPortInfo): number[] => {
  if ("dinIn" in info) return [info.portId, info.type, info.dinIn, info.dinOut];
  if ("usbDevicePort" in info)
    return [info.portId, info.type, info.usbDevicePort, info.midiPort];
  if ("hostController" in info)
    return [info.portId, info.type, info.hostController, info.hostPort];
  if ("ethernetPort" in info)
    return [info.portId, info.type, info.ethernetPort, info.session];
  return [info.portId, info.type, ...info.detail];
};

/** Control port types, used by `MIDIPortInfo:PortIdentifier` of control ports. */
export enum ControlPortType {
  /** Automation control port. */
  AutomationControl = 0x01,
}

/**
 * The identifier of a MIDI port (`MIDIPortInfo:PortIdentifier`, 2 bytes).
 * Its meaning depends on the MIDI port type.
 */
export type MIDIPortIdentifier =
  | {
      type: MIDIPortType.DIN;
      /** DIN IN port ID (1 – N), 0 if the port has no input. */
      dinIn: number;
      /** DIN OUT port ID (1 – N), 0 if the port has no output. */
      dinOut: number;
    }
  | {
      type: MIDIPortType.USBDevice;
      /** USB device port ID (1 – N). */
      usbDevicePort: number;
      /** MIDI port number (1 – 16). */
      midiPort: number;
    }
  | {
      type: MIDIPortType.USBHostController;
      /** USB host controller ID (1 – N). */
      hostController: number;
      /** USB host port (1 – N). */
      hostPort: number;
    }
  | {
      type: MIDIPortType.Ethernet;
      /** Ethernet port ID (1 – N). */
      ethernetPort: number;
      /** RTP-MIDI session number (1 – N). */
      session: number;
    }
  | {
      type: MIDIPortType.Control;
      /** Control port ID (1 – N). */
      controlPort: number;
      /** Control port type. */
      controlPortType: ControlPortType;
    };

/** Decodes a 2-byte `MIDIPortInfo:PortIdentifier` value for a port of the given type. */
export const decodeMIDIPortIdentifier = (
  type: MIDIPortType,
  data: Data
): MIDIPortIdentifier => {
  assertLength(data, 2, "PortIdentifier");
  const [a, b] = data;

  switch (type) {
    case MIDIPortType.DIN:
      return { type, dinIn: a, dinOut: b };
    case MIDIPortType.USBDevice:
      return { type, usbDevicePort: a, midiPort: b };
    case MIDIPortType.USBHostController:
      return { type, hostController: a, hostPort: b };
    case MIDIPortType.Ethernet:
      return { type, ethernetPort: a, session: b };
    case MIDIPortType.Control:
      return { type, controlPort: a, controlPortType: b };
    default:
      throw new Error(
        `Unknown MIDI port type 0x${(type as number).toString(16)}`
      );
  }
};

/** Encodes a `MIDIPortInfo:PortIdentifier` value into 2 bytes. */
export const encodeMIDIPortIdentifier = (id: MIDIPortIdentifier): number[] => {
  switch (id.type) {
    case MIDIPortType.DIN:
      return [id.dinIn, id.dinOut];
    case MIDIPortType.USBDevice:
      return [id.usbDevicePort, id.midiPort];
    case MIDIPortType.USBHostController:
      return [id.hostController, id.hostPort];
    case MIDIPortType.Ethernet:
      return [id.ethernetPort, id.session];
    case MIDIPortType.Control:
      return [id.controlPort, id.controlPortType];
  }
};
