import { TimeoutError } from "../connection";
import { ArgVal, ArgValId, ArgumentValue } from "../data-blocks/arg-val";
import { ParmList } from "../data-blocks/parm-list";
import {
  AudioAutomationInfo,
  AudioChannelInfo,
  AudioInfo,
  AudioPortInfo,
  DataClassType,
  DeviceFeature,
  DeviceInfo,
  HardwareInfo,
  MIDIFeature,
  MIDIInfo,
  MIDIPortInfo,
  decodeAutomationControlPortSupportFlags,
} from "../data-classes";
import { ErrorCode } from "../messages/ack";
import { getParmVal } from "../messages/get-parm-val";
import {
  decodeAMPOpConnection,
  decodeAMPOpMatch1x16,
  decodeAMPOpMatch2x8,
  decodeAMPOpMatchHeader,
  decodeAMPOpModify1x16,
  decodeAMPOpModify2x8,
  decodeAMPOpModifyHeader,
  decodeAudioChannelConnections,
  decodeAudioChannelTypeDetail,
  decodeAudioClockSupport,
  decodeAudioConfigSupport,
  decodeAudioControlValues,
  decodeAudioFrameWaitSupport,
  decodeAutomationControl,
  decodeCCProcessor,
  decodeControlButtonColours,
  decodeControlButtonConfig,
  decodeCtrlLocation,
  decodeDevMIDIPortInfo,
  decodeEthSwitchPortTypeLocation,
  decodeFailoverTrigger,
  decodeFailoverUSBPortStatus,
  decodeFilterChannel,
  decodeFilterSystem,
  decodeFirmwareVersion,
  decodeGobData,
  decodeHardwareVersion,
  decodeIPConfig,
  decodeIndexedData,
  decodeKeyboardReportGroup,
  decodeMACAddress,
  decodeMeterValues,
  decodeMIDIEventFlags,
  decodePortChannelCount,
  decodePortChannelCountSupport,
  decodePortMonitorDetailDisplay,
  decodeProgramSelector,
  decodeRemapChannel,
  decodeSystemEvent,
} from "../parameter-blocks";
import { AckError } from "../send-message";
import { Data, dataToAscii } from "../util/data";
import {
  decode16x3,
  decodeBitmapBAx2,
  decodeDb16x3,
  decodeIPv4,
  decodeMidiChannelMask,
  mergeNumber,
} from "../util/number";
import { HardwareContext } from "./device";

type Decoder = (data: Data) => unknown;

/** Validates and decodes a 7-bit ASCII string. */
const ascii: Decoder = (data) => {
  if ([...data].some((b) => b > 0x7f)) {
    throw new Error("String contains non 7-bit characters");
  }
  return dataToAscii(data);
};

/** Asserts that a value has the given length. */
const bytes =
  (length: number): Decoder =>
  (data) => {
    if (data.length !== length) {
      throw new Error(`Expected ${length} bytes, got ${data.length}`);
    }
    return [...data];
  };

const key = (dataClass: DataClassType, id: number) => `${dataClass}:${id}`;

/**
 * Decoders for every parameter whose value has a defined structure. Values
 * of the other parameters are single bytes or flags and aren't decoded.
 */
export const DECODERS = new Map<string, Decoder>([
  // DeviceInfo
  ...[
    DeviceInfo.ProductName,
    DeviceInfo.MfgName,
    DeviceInfo.ModelNumber,
    DeviceInfo.SerialNumber,
    DeviceInfo.DevName,
  ].map((id) => [key(DataClassType.DeviceInfo, id), ascii] as const),
  [
    key(DataClassType.DeviceInfo, DeviceInfo.FirmwareVersion),
    decodeFirmwareVersion,
  ],
  [
    key(DataClassType.DeviceInfo, DeviceInfo.HardwareVersion),
    decodeHardwareVersion,
  ],
  [key(DataClassType.DeviceInfo, DeviceInfo.DevInSizeMax), mergeNumber],
  [key(DataClassType.DeviceInfo, DeviceInfo.DevOutSizeMax), mergeNumber],
  [
    key(DataClassType.DeviceInfo, DeviceInfo.DevMIDIPortInfo),
    decodeDevMIDIPortInfo,
  ],
  [key(DataClassType.DeviceInfo, DeviceInfo.DevUserData), decodeIndexedData],
  [key(DataClassType.DeviceInfo, DeviceInfo.SystemEventSupportFlags), bytes(2)],

  // DeviceFeature
  [key(DataClassType.DeviceFeature, DeviceFeature.PresetName), ascii],
  [
    key(DataClassType.DeviceFeature, DeviceFeature.PresetUserData),
    decodeIndexedData,
  ],
  [
    key(DataClassType.DeviceFeature, DeviceFeature.FailoverUSBPortStatus),
    decodeFailoverUSBPortStatus,
  ],
  [
    key(DataClassType.DeviceFeature, DeviceFeature.FailoverAudioTrigger),
    decodeFailoverTrigger,
  ],
  [
    key(DataClassType.DeviceFeature, DeviceFeature.FailoverMIDITrigger),
    decodeFailoverTrigger,
  ],
  [
    key(DataClassType.DeviceFeature, DeviceFeature.FailoverToneVolumeMax),
    decodeDb16x3,
  ],
  ...[
    DeviceFeature.SysEvntHardwareCtrlInputActive,
    DeviceFeature.SysEvntHardwareCtrlInputInactive,
    DeviceFeature.SysEvntFailoverArm,
    DeviceFeature.SysEvntFailoverDisarm,
    DeviceFeature.SysEvntFailoverAlarmSet,
    DeviceFeature.SysEvntFailoverAlarmClear,
    DeviceFeature.SysEvntPresetLoad,
    DeviceFeature.SysEvntSceneActive,
    DeviceFeature.SysEvntControlButtonInactive,
    DeviceFeature.SysEvntControlButtonSglClick,
    DeviceFeature.SysEvntControlButtonDblClick,
    DeviceFeature.SysEvntAudioGlobalMuteActive,
    DeviceFeature.SysEvntAudioGlobalMuteInactive,
  ].map(
    (id) => [key(DataClassType.DeviceFeature, id), decodeSystemEvent] as const
  ),
  [key(DataClassType.DeviceFeature, DeviceFeature.KRGName), ascii],
  [
    key(DataClassType.DeviceFeature, DeviceFeature.KRGData),
    decodeKeyboardReportGroup,
  ],
  [
    key(DataClassType.DeviceFeature, DeviceFeature.ControlButtonConfigFlags),
    decodeControlButtonConfig,
  ],
  [
    key(DataClassType.DeviceFeature, DeviceFeature.ControlButtonColourFlags),
    decodeControlButtonColours,
  ],

  // HardwareInfo
  ...[
    HardwareInfo.HWPortName,
    HardwareInfo.USBHMIDIPortNameIn,
    HardwareInfo.USBHMIDIPortNameOut,
    HardwareInfo.USBHMIDIVName,
    HardwareInfo.USBHMIDIPName,
    HardwareInfo.USBHMIDISerialNum,
    HardwareInfo.EthDevName,
  ].map((id) => [key(DataClassType.HardwareInfo, id), ascii] as const),
  [key(DataClassType.HardwareInfo, HardwareInfo.USBHMIDIVID), decode16x3],
  [key(DataClassType.HardwareInfo, HardwareInfo.USBHMIDIPID), decode16x3],
  [
    key(DataClassType.HardwareInfo, HardwareInfo.EthMACAddress),
    decodeMACAddress,
  ],
  [key(DataClassType.HardwareInfo, HardwareInfo.EthCurrentIP), decodeIPConfig],
  [key(DataClassType.HardwareInfo, HardwareInfo.EthStaticIP), decodeIPConfig],
  [
    key(DataClassType.HardwareInfo, HardwareInfo.CtrlLocation),
    decodeCtrlLocation,
  ],
  [key(DataClassType.HardwareInfo, HardwareInfo.CtrlDbncHoldTime), mergeNumber],
  [
    key(DataClassType.HardwareInfo, HardwareInfo.EthSwitchPortTypeLocation),
    decodeEthSwitchPortTypeLocation,
  ],

  // MIDIInfo
  [
    key(DataClassType.MIDIInfo, MIDIInfo.AutomationControlPortSupportFlags),
    (d) => {
      bytes(2)(d);
      return decodeAutomationControlPortSupportFlags(d);
    },
  ],
  [key(DataClassType.MIDIInfo, MIDIInfo.PortMonitorIn), decodeBitmapBAx2],
  [key(DataClassType.MIDIInfo, MIDIInfo.PortMonitorOut), decodeBitmapBAx2],
  [
    key(DataClassType.MIDIInfo, MIDIInfo.PortMonitorDetailEnableIn),
    decodeMIDIEventFlags,
  ],
  [
    key(DataClassType.MIDIInfo, MIDIInfo.PortMonitorDetailEnableOut),
    decodeMIDIEventFlags,
  ],
  [
    key(DataClassType.MIDIInfo, MIDIInfo.PortMonitorDetailDisplayIn),
    decodePortMonitorDetailDisplay,
  ],
  [
    key(DataClassType.MIDIInfo, MIDIInfo.PortMonitorDetailDisplayOut),
    decodePortMonitorDetailDisplay,
  ],

  // MIDIPortInfo
  ...[
    MIDIPortInfo.PortNameIn,
    MIDIPortInfo.PortNameOut,
    MIDIPortInfo.USBDPortNameIn,
    MIDIPortInfo.USBDPortNameOut,
    MIDIPortInfo.USBHVName,
    MIDIPortInfo.USBHPName,
    MIDIPortInfo.USBHSerialNum,
    MIDIPortInfo.USBHVNameR,
    MIDIPortInfo.USBHPNameR,
    MIDIPortInfo.USBHSerialNumR,
    MIDIPortInfo.USBHPortNameIn,
    MIDIPortInfo.USBHPortNameOut,
    MIDIPortInfo.USBHPortNameInR,
    MIDIPortInfo.USBHPortNameOutR,
    MIDIPortInfo.EthSesnName,
    MIDIPortInfo.EthSesnNameN,
    MIDIPortInfo.EthSesnNameX,
    MIDIPortInfo.EthSesnNameR,
  ].map((id) => [key(DataClassType.MIDIPortInfo, id), ascii] as const),
  [key(DataClassType.MIDIPortInfo, MIDIPortInfo.PortIdentifier), bytes(2)],
  [
    key(DataClassType.MIDIPortInfo, MIDIPortInfo.PortRoutePreset),
    decodeBitmapBAx2,
  ],
  [
    key(DataClassType.MIDIPortInfo, MIDIPortInfo.PortRouteGlobal),
    decodeBitmapBAx2,
  ],
  [
    key(DataClassType.MIDIPortInfo, MIDIPortInfo.FilterSystemIn),
    decodeFilterSystem,
  ],
  [
    key(DataClassType.MIDIPortInfo, MIDIPortInfo.FilterSystemOut),
    decodeFilterSystem,
  ],
  [
    key(DataClassType.MIDIPortInfo, MIDIPortInfo.FilterChannelIn),
    decodeFilterChannel,
  ],
  [
    key(DataClassType.MIDIPortInfo, MIDIPortInfo.FilterChannelOut),
    decodeFilterChannel,
  ],
  [
    key(DataClassType.MIDIPortInfo, MIDIPortInfo.RemapChannelIn),
    decodeRemapChannel,
  ],
  [
    key(DataClassType.MIDIPortInfo, MIDIPortInfo.RemapChannelOut),
    decodeRemapChannel,
  ],
  [
    key(DataClassType.MIDIPortInfo, MIDIPortInfo.CCProcessorIn),
    decodeCCProcessor,
  ],
  [
    key(DataClassType.MIDIPortInfo, MIDIPortInfo.CCProcessorOut),
    decodeCCProcessor,
  ],
  [
    key(DataClassType.MIDIPortInfo, MIDIPortInfo.PortMonitorDetailIn),
    decodeMIDIEventFlags,
  ],
  [
    key(DataClassType.MIDIPortInfo, MIDIPortInfo.PortMonitorDetailOut),
    decodeMIDIEventFlags,
  ],
  ...[
    MIDIPortInfo.USBHVID,
    MIDIPortInfo.USBHPID,
    MIDIPortInfo.USBHVIDR,
    MIDIPortInfo.USBHPIDR,
    MIDIPortInfo.EthPortNumber,
    MIDIPortInfo.EthPortNumberX,
    MIDIPortInfo.EthPortNumberR,
  ].map((id) => [key(DataClassType.MIDIPortInfo, id), decode16x3] as const),
  [key(DataClassType.MIDIPortInfo, MIDIPortInfo.EthIPAddressX), decodeIPv4],
  [key(DataClassType.MIDIPortInfo, MIDIPortInfo.EthIPAddressR), decodeIPv4],
  ...[
    MIDIPortInfo.PresetSelector,
    MIDIPortInfo.SceneSelector,
    MIDIPortInfo.MixerSnapshotSelector,
  ].map(
    (id) =>
      [key(DataClassType.MIDIPortInfo, id), decodeProgramSelector] as const
  ),
  ...[
    MIDIPortInfo.FailoverArmControl,
    MIDIPortInfo.FailoverDisarmControl,
    MIDIPortInfo.FailoverClearAlarmControl,
    MIDIPortInfo.PanicControl,
    MIDIPortInfo.MIDIGobControl,
    MIDIPortInfo.HardwareOutputControl,
    MIDIPortInfo.KybdRptGrpControl,
    MIDIPortInfo.AudioGlobalMuteControl,
  ].map(
    (id) =>
      [key(DataClassType.MIDIPortInfo, id), decodeAutomationControl] as const
  ),

  // MIDIFeature
  [key(DataClassType.MIDIFeature, MIDIFeature.AMPAlgName), ascii],
  [
    key(DataClassType.MIDIFeature, MIDIFeature.AMPOpConnection),
    decodeAMPOpConnection,
  ],
  [
    key(DataClassType.MIDIFeature, MIDIFeature.AMPOpMatchHeader),
    decodeAMPOpMatchHeader,
  ],
  [
    key(DataClassType.MIDIFeature, MIDIFeature.AMPOpMatch2x8b2),
    decodeAMPOpMatch2x8,
  ],
  [
    key(DataClassType.MIDIFeature, MIDIFeature.AMPOpMatch2x8b3),
    decodeAMPOpMatch2x8,
  ],
  [
    key(DataClassType.MIDIFeature, MIDIFeature.AMPOpMatch1x16),
    decodeAMPOpMatch1x16,
  ],
  [
    key(DataClassType.MIDIFeature, MIDIFeature.AMPOpModifyHeaderBlock),
    decodeAMPOpModifyHeader,
  ],
  [
    key(DataClassType.MIDIFeature, MIDIFeature.AMPOpModify2x8b2),
    decodeAMPOpModify2x8,
  ],
  [
    key(DataClassType.MIDIFeature, MIDIFeature.AMPOpModify2x8b3),
    decodeAMPOpModify2x8,
  ],
  [
    key(DataClassType.MIDIFeature, MIDIFeature.AMPOpModify1x16),
    decodeAMPOpModify1x16,
  ],
  [key(DataClassType.MIDIFeature, MIDIFeature.AMPCRMRoute), decodeBitmapBAx2],
  [key(DataClassType.MIDIFeature, MIDIFeature.AMPLUTData1), decodeIndexedData],
  [key(DataClassType.MIDIFeature, MIDIFeature.AMPLUTData2), decodeIndexedData],
  [
    key(DataClassType.MIDIFeature, MIDIFeature.PanicChannels),
    decodeMidiChannelMask,
  ],
  [key(DataClassType.MIDIFeature, MIDIFeature.PanicRoute), decodeBitmapBAx2],
  [key(DataClassType.MIDIFeature, MIDIFeature.GobName), ascii],
  [
    key(DataClassType.MIDIFeature, MIDIFeature.GobData),
    (d) => decodeGobData(d),
  ],

  // AudioInfo
  [
    key(DataClassType.AudioInfo, AudioInfo.AudioConfigSupport),
    decodeAudioConfigSupport,
  ],
  [
    key(DataClassType.AudioInfo, AudioInfo.AudioClockSupport),
    decodeAudioClockSupport,
  ],
  [
    key(DataClassType.AudioInfo, AudioInfo.AudioChannelTypeDetail),
    decodeAudioChannelTypeDetail,
  ],
  [
    key(DataClassType.AudioInfo, AudioInfo.AudioFrameWaitSupport),
    decodeAudioFrameWaitSupport,
  ],

  // AudioPortInfo
  [
    key(DataClassType.AudioPortInfo, AudioPortInfo.PortChannelCountSupport),
    decodePortChannelCountSupport,
  ],
  [
    key(DataClassType.AudioPortInfo, AudioPortInfo.PortMeterDST),
    decodeMeterValues,
  ],
  [
    key(DataClassType.AudioPortInfo, AudioPortInfo.PortMeterSRC),
    decodeMeterValues,
  ],
  [
    key(DataClassType.AudioPortInfo, AudioPortInfo.PortChannelLink),
    decodeAudioChannelConnections,
  ],
  [
    key(
      DataClassType.AudioPortInfo,
      AudioPortInfo.PortChannelCountCurrentValue
    ),
    decodePortChannelCount,
  ],
  [
    key(
      DataClassType.AudioPortInfo,
      AudioPortInfo.PortChannelCountRestartValue
    ),
    decodePortChannelCount,
  ],
  [key(DataClassType.AudioPortInfo, AudioPortInfo.PortName), ascii],
  [
    key(DataClassType.AudioPortInfo, AudioPortInfo.PortPatchbay),
    decodeAudioChannelConnections,
  ],
  [key(DataClassType.AudioPortInfo, AudioPortInfo.MixerSnapshotName), ascii],

  // AudioChannelInfo
  ...[
    AudioChannelInfo.ChannelNameDST,
    AudioChannelInfo.ChannelNameSRC,
    AudioChannelInfo.USBDChannelNameDST,
    AudioChannelInfo.USBDChannelNameSRC,
  ].map((id) => [key(DataClassType.AudioChannelInfo, id), ascii] as const),
  [
    key(
      DataClassType.AudioChannelInfo,
      AudioChannelInfo.ChannelControlValueDST
    ),
    decodeAudioControlValues,
  ],
  [
    key(
      DataClassType.AudioChannelInfo,
      AudioChannelInfo.ChannelControlValueSRC
    ),
    decodeAudioControlValues,
  ],
  [
    key(DataClassType.AudioChannelInfo, AudioChannelInfo.ChannelPatchbay),
    decodeAudioChannelConnections,
  ],
  [
    key(DataClassType.AudioChannelInfo, AudioChannelInfo.ChannelLink),
    decodeAudioChannelConnections,
  ],

  // AudioAutomationInfo
  [
    key(DataClassType.AudioAutomationInfo, AudioAutomationInfo.AudioStream),
    bytes(2),
  ],
  [
    key(
      DataClassType.AudioAutomationInfo,
      AudioAutomationInfo.AudioChannelBitmap
    ),
    decodeBitmapBAx2,
  ],
  [
    key(
      DataClassType.AudioAutomationInfo,
      AudioAutomationInfo.AudioControlMinValue
    ),
    decode16x3,
  ],
  [
    key(
      DataClassType.AudioAutomationInfo,
      AudioAutomationInfo.AudioControlMaxValue
    ),
    decode16x3,
  ],
  [
    key(DataClassType.AudioAutomationInfo, AudioAutomationInfo.MIDIChannels),
    decodeMidiChannelMask,
  ],
]);

/** Decodes a parameter value with its decoder, if it has one. */
export const decodeValue = (
  dataClass: DataClassType,
  id: number,
  data: Data
) => {
  const decoder = DECODERS.get(key(dataClass, id));
  return decoder ? decoder(data) : [...data];
};

/** Ack error codes that mean a parameter doesn't apply to the given arguments. */
export const NOT_APPLICABLE = [
  ErrorCode.ParameterIdInvalid,
  ErrorCode.ArgumentValueInvalid,
  ErrorCode.ArgumentIdInvalid,
  ErrorCode.ArgValNotFound,
];

export type ReadResult =
  | { status: "ok"; data: number[]; decoded: unknown }
  | { status: "not-applicable"; errorCode: ErrorCode }
  /**
   * The device returned an empty ParmVal block. Devices do this for parameters
   * that aren't implemented (e.g. MIDIPortInfo:PortRouteProcessBlockID) or
   * don't apply in the current mode (e.g. AMP 1x16 blocks of 2x8 operators).
   */
  | { status: "empty" };

/**
 * Reads a single parameter and decodes its value. Each argument set is tried
 * in order: if the device reports a missing argument (ArgValNotFound), the
 * next (more specific) set is used. Ack errors in {@link NOT_APPLICABLE} are
 * returned as results, everything else (timeouts, parse and decode errors)
 * is thrown.
 */
export const readParameter = async (
  ctx: HardwareContext,
  dataClass: DataClassType,
  id: number,
  argSets: ArgumentValue[][] = [[]]
): Promise<ReadResult> => {
  let lastError: ErrorCode | undefined;

  for (const args of argSets) {
    try {
      const res = await getParmVal({
        device: ctx.device,
        dataType: dataClass as any,
        parmList: new ParmList([id]),
        argVal: args.length ? new ArgVal(args) : undefined,
      });

      if (res.dataClass !== dataClass) {
        throw new Error(
          `Response has data class ${res.dataClass}, expected ${dataClass}`
        );
      }

      const data = res.getValue(id as any);
      if (!data) {
        if (res.parmVals.every((p) => p.values.length === 0)) {
          return { status: "empty" };
        }
        throw new Error(
          `Response doesn't contain parameter 0x${id.toString(16)}`
        );
      }

      try {
        return {
          status: "ok",
          data: [...data],
          decoded: decodeValue(dataClass, id, data),
        };
      } catch (e: any) {
        throw new Error(
          `Can't decode ${DataClassType[dataClass]} 0x${id.toString(16)} ` +
            `(${[...data]
              .map((b) => b.toString(16).padStart(2, "0"))
              .join(" ")}): ${e.message}`
        );
      }
    } catch (e) {
      if (e instanceof AckError && NOT_APPLICABLE.includes(e.ack.errorCode)) {
        lastError = e.ack.errorCode;
        if (e.ack.errorCode === ErrorCode.ArgValNotFound) {
          continue;
        }
        return { status: "not-applicable", errorCode: e.ack.errorCode };
      }
      if (e instanceof TimeoutError) {
        throw new Error(
          `${DataClassType[dataClass]} 0x${id.toString(
            16
          )} timed out (args: ${JSON.stringify(args)})`
        );
      }
      throw e;
    }
  }

  return {
    status: "not-applicable",
    errorCode: lastError ?? ErrorCode.ArgValNotFound,
  };
};

/** Shortcut to build an argument list. */
export const args = (
  ...values: Array<[ArgValId, number] | false | undefined>
): ArgumentValue[] =>
  values
    .filter((v): v is [ArgValId, number] => Array.isArray(v))
    .map(([id, value]) => ({ id, value }));
