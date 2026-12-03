import { EthSwitchPortType } from "../data-classes/hardware-info";
import { CtrlPin } from "../data-classes/hardware-info";
import { Data, toArray } from "../util/data";
import { decodeBAx2, decodeIPv4, encodeBAx2, encodeIPv4 } from "../util/number";

// Fixed structures used by DeviceInfo and HardwareInfo parameters.

export interface FirmwareVersion {
  major: number;
  minor: number;
  revision: number;
  /** Beta number, 0 for final builds. */
  beta: number;
}

/** Decodes `DeviceInfo:FirmwareVersion` (4 bytes). */
export const decodeFirmwareVersion = (data: Data): FirmwareVersion => {
  if (data.length !== 4) {
    throw new Error("FirmwareVersion must be 4 bytes long");
  }
  return { major: data[0], minor: data[1], revision: data[2], beta: data[3] };
};

/** Formats a firmware version, e.g. "1.2.3" or "2.0.11b4". */
export const formatFirmwareVersion = (v: FirmwareVersion) =>
  `${v.major}.${v.minor}.${v.revision}${v.beta ? `b${v.beta}` : ""}`;

export interface HardwareVersion {
  major: number;
  minor: number;
}

/** Decodes `DeviceInfo:HardwareVersion` (2 bytes). */
export const decodeHardwareVersion = (data: Data): HardwareVersion => {
  if (data.length !== 2) {
    throw new Error("HardwareVersion must be 2 bytes long");
  }
  return { major: data[0], minor: data[1] };
};

/** IP configuration of an Ethernet port. */
export interface IPConfig {
  address: string;
  subnetMask: string;
  gateway: string;
}

/** Decodes `HardwareInfo:EthCurrentIP` / `EthStaticIP` (15 bytes, 3 × 32x5). */
export const decodeIPConfig = (data: Data): IPConfig => {
  const bytes = toArray(data);
  if (bytes.length !== 15) {
    throw new Error("IP configuration must be 15 bytes long");
  }
  return {
    address: decodeIPv4(bytes.slice(0, 5)),
    subnetMask: decodeIPv4(bytes.slice(5, 10)),
    gateway: decodeIPv4(bytes.slice(10, 15)),
  };
};

/** Encodes `HardwareInfo:EthStaticIP` (15 bytes, 3 × 32x5). */
export const encodeIPConfig = (config: IPConfig) => [
  ...encodeIPv4(config.address),
  ...encodeIPv4(config.subnetMask),
  ...encodeIPv4(config.gateway),
];

/**
 * Decodes `HardwareInfo:EthMACAddress`: a 48-bit value encoded in 12 bytes
 * using 4 bits per byte, least significant 4 bits first.
 * Returns the address in the "AC:7A:42:12:34:56" format.
 */
export const decodeMACAddress = (data: Data) => {
  if (data.length !== 12) {
    throw new Error("EthMACAddress must be 12 bytes long");
  }
  return decodeBAx2(data)
    .reverse()
    .map((b) => b.toString(16).padStart(2, "0").toUpperCase())
    .join(":");
};

/** Encodes a MAC address ("AC:7A:42:12:34:56") for `HardwareInfo:EthMACAddress`. */
export const encodeMACAddress = (address: string) => {
  const bytes = address.split(/[:-]/).map((b) => parseInt(b, 16));
  if (bytes.length !== 6 || bytes.some((b) => isNaN(b) || b < 0 || b > 255)) {
    throw new Error(`Invalid MAC address: ${address}`);
  }
  return encodeBAx2(bytes.reverse());
};

export interface EthSwitchPortTypeLocation {
  type: EthSwitchPortType;
  /** 0 = internal port, 1 – N = RJ45 jack number. */
  location: number;
}

/** Decodes `HardwareInfo:EthSwitchPortTypeLocation` (1 byte). */
export const decodeEthSwitchPortTypeLocation = (
  data: Data | number
): EthSwitchPortTypeLocation => {
  const value = typeof data === "number" ? data : data[0];
  return { type: value & 0x0f, location: (value >> 4) & 0x0f };
};

/** Encodes `HardwareInfo:EthSwitchPortTypeLocation` (1 byte). */
export const encodeEthSwitchPortTypeLocation = (
  value: EthSwitchPortTypeLocation
) => [(value.type & 0x0f) | ((value.location & 0x07) << 4)];

export interface CtrlLocation {
  /** Control jack number (1 – N). */
  jack: number;
  pin: CtrlPin;
}

/** Decodes `HardwareInfo:CtrlLocation` (2 bytes). */
export const decodeCtrlLocation = (data: Data): CtrlLocation => {
  if (data.length !== 2) {
    throw new Error("CtrlLocation must be 2 bytes long");
  }
  return { jack: data[0], pin: data[1] };
};
