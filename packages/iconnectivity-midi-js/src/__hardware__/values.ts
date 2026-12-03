import { describe, expect, it } from "vitest";
import { ArgValId, ArgumentValue } from "../data-blocks/arg-val";
import {
  AudioChannelInfo,
  AudioInfo,
  AudioPortInfo,
  AudioPortType,
  DataClassType,
  DeviceFeature,
  DeviceInfo,
  HardwarePortType,
  HardwareInfo,
  MIDIFeature,
  MIDIInfo,
  MIDIPortInfo,
  MIDIPortType,
} from "../data-classes";
import { ErrorCode } from "../messages/ack";
import { Product } from "../types/product";
import { decode32x5 } from "../util/number";
import { HardwareContext } from "./device";
import { DeviceDefinitions, PARAMETER_ENUMS } from "./definitions";
import { ReadResult, args, readParameter } from "./parameters";

/** Values read from the device, shared with the following suites. */
export interface DeviceSnapshot {
  deviceInfo: Map<number, unknown>;
  audioInfo: Map<number, unknown>;
  midiInfo: Map<number, unknown>;
  /** Audio port ID → port type. */
  audioPorts: Map<number, AudioPortType>;
  /** Audio port ID → port flags. */
  audioPortFlags: Map<number, number>;
  /** MIDI port type → first MIDI port ID of that type. */
  midiPorts: Map<MIDIPortType, number>;
}

export const createSnapshot = (): DeviceSnapshot => ({
  deviceInfo: new Map(),
  audioInfo: new Map(),
  midiInfo: new Map(),
  audioPorts: new Map(),
  audioPortFlags: new Map(),
  midiPorts: new Map(),
});

interface Read {
  parameter: string;
  args: string;
  result: ReadResult;
}

/** Collects read results and prints a summary of parameters that didn't apply. */
class ReadLog {
  reads: Read[] = [];

  constructor(private dataClass: DataClassType) {}

  async read(
    ctx: HardwareContext,
    id: number,
    argSets: ArgumentValue[][] = [[]],
    label = ""
  ) {
    const result = await readParameter(ctx, this.dataClass, id, argSets);
    const name =
      PARAMETER_ENUMS[this.dataClass]?.[id] ?? `0x${id.toString(16)}`;
    this.reads.push({ parameter: name, args: label, result });
    return result;
  }

  get ok() {
    return this.reads.filter((r) => r.result.status === "ok");
  }

  /** Reads the device rejected (empty responses are fine). */
  get rejected() {
    return this.reads.filter((r) => r.result.status === "not-applicable");
  }

  print() {
    const notApplicable = this.reads
      .filter((r) => r.result.status !== "ok")
      .map((r) => ({
        parameter: r.parameter,
        args: r.args,
        result:
          r.result.status === "not-applicable"
            ? ErrorCode[r.result.errorCode]
            : "empty response",
      }));

    console.log(
      `${DataClassType[this.dataClass]}: ${this.ok.length} of ${
        this.reads.length
      } reads succeeded`
    );
    if (notApplicable.length) {
      console.table(notApplicable);
    }
  }
}

/** Parameter IDs to read for a data class: the device's definitions or all known IDs. */
const parameterIds = (
  definitions: DeviceDefinitions,
  dataClass: DataClassType
) => {
  const defs = definitions.get(dataClass);
  if (defs) {
    return defs.map((d) => d.id);
  }
  // The device couldn't send its definitions, probe all parameters the library knows
  return Object.values(PARAMETER_ENUMS[dataClass] ?? {}).filter(
    (v): v is number => typeof v === "number"
  );
};

/**
 * Builds argument sets that are tried in order, adding more arguments when
 * the device reports a missing one (scene, mixer snapshot, the other channel).
 */
const progressive = (...steps: ArgumentValue[][]) => {
  const sets: ArgumentValue[][] = [];
  let current: ArgumentValue[] = [];
  for (const step of steps) {
    current = [...current, ...step];
    sets.push(current);
  }
  return sets;
};

/** The MIDI port type a MIDIPortInfo parameter is specific to, if any. */
const midiPortParameterType = (id: number): MIDIPortType | undefined => {
  if (id === MIDIPortInfo.USBDPortNameIn || id === MIDIPortInfo.USBDPortNameOut)
    return MIDIPortType.USBDevice;
  if ((id >= 0x20 && id <= 0x2f) || (id >= 0x3c && id <= 0x3f))
    return MIDIPortType.USBHostController;
  if (id >= 0x30 && id <= 0x39) return MIDIPortType.Ethernet;
  if (id >= 0x40 && id <= 0x4a) return MIDIPortType.Control;
  return undefined;
};

const value = <T = number>(result: ReadResult | undefined) =>
  (result?.status === "ok" ? result.decoded : undefined) as T | undefined;

const byte = (result: ReadResult | undefined) =>
  result?.status === "ok" ? result.data[0] : undefined;

export const valuesSuite = (
  ctx: () => HardwareContext,
  definitions: DeviceDefinitions,
  snapshot: DeviceSnapshot
) =>
  describe("parameter values", () => {
    it("reads all DeviceInfo parameters", async () => {
      const log = new ReadLog(DataClassType.DeviceInfo);
      for (const id of parameterIds(definitions, DataClassType.DeviceInfo)) {
        const result = await log.read(ctx(), id);
        if (result.status === "ok") snapshot.deviceInfo.set(id, result.decoded);
      }
      log.print();

      const { device } = ctx();
      const info = snapshot.deviceInfo;
      console.log({
        productName: info.get(DeviceInfo.ProductName),
        serialNumber: info.get(DeviceInfo.SerialNumber),
        firmware: info.get(DeviceInfo.FirmwareVersion),
        devName: info.get(DeviceInfo.DevName),
      });

      expect(log.rejected).toEqual([]);
      expect(String(info.get(DeviceInfo.ProductName)).toLowerCase()).toBe(
        Product[device.productId].toLowerCase()
      );
      expect(info.get(DeviceInfo.SerialNumber)).toBe(
        decode32x5(device.serialNumber)
          .toString(16)
          .toUpperCase()
          .padStart(8, "0")
      );
      expect(info.get(DeviceInfo.DevInSizeMax)).toBe(
        device.session?.devInSizeMax
      );
      expect(info.get(DeviceInfo.FirmwareVersion)).toMatchObject({
        major: expect.any(Number),
      });
    });

    it("reads all DeviceFeature parameters", async () => {
      const log = new ReadLog(DataClassType.DeviceFeature);
      const scene: ArgumentValue[] = args([ArgValId.SceneID, 1]);

      for (const id of parameterIds(definitions, DataClassType.DeviceFeature)) {
        let base: ArgumentValue[] = [];
        if (
          id === DeviceFeature.SysEvntHardwareCtrlInputActive ||
          id === DeviceFeature.SysEvntHardwareCtrlInputInactive
        ) {
          base = args([ArgValId.HWPortID, 1]);
        } else if (
          id >= DeviceFeature.SysEvntControlButtonInactive &&
          id <= DeviceFeature.SysEvntControlButtonDblClick
        ) {
          base = args([ArgValId.ControlButtonID, 1]);
        } else if (id >= DeviceFeature.KRGName && id <= DeviceFeature.KRGNext) {
          base = args([ArgValId.KybdRptGrpID, 1]);
        } else if (
          id >= DeviceFeature.ControlButtonConfigFlags &&
          id <= DeviceFeature.ControlButtonState
        ) {
          base = args([ArgValId.ControlButtonID, 1]);
        }
        await log.read(ctx(), id, progressive(base, scene));
      }
      log.print();

      expect(log.ok.length).toBeGreaterThan(0);
      // Every parameter the device defines should be readable with the right arguments
      expect(log.rejected).toEqual([]);
    });

    it("reads all HardwareInfo parameters of every port type", async () => {
      const log = new ReadLog(DataClassType.HardwareInfo);
      const info = snapshot.deviceInfo;
      const count = (id: DeviceInfo) =>
        (info.get(id) as number[] | undefined)?.[0] ?? 0;

      const portTypes: Array<[HardwarePortType, number]> = [
        [HardwarePortType.DINIn, count(DeviceInfo.DINInPortCount)],
        [HardwarePortType.DINOut, count(DeviceInfo.DINOutPortCount)],
        [HardwarePortType.USBDevice, count(DeviceInfo.USBDPortCount)],
        [HardwarePortType.USBHostController, count(DeviceInfo.USBHPortCount)],
        [HardwarePortType.Ethernet, count(DeviceInfo.EthPortCount)],
        [HardwarePortType.Control, count(DeviceInfo.CtrlPortCount)],
        [HardwarePortType.AnalogAudio, count(DeviceInfo.AnalogAudioPortCount)],
        [HardwarePortType.EthernetSwitch, count(DeviceInfo.EthSwitchPortCount)],
        [HardwarePortType.AudioOverIP, count(DeviceInfo.AOIPPortCount)],
      ];

      // Parameter ID ranges that apply to each port type
      const ranges: Partial<Record<HardwarePortType, [number, number]>> = {
        [HardwarePortType.USBDevice]: [0x10, 0x1f],
        [HardwarePortType.USBHostController]: [0x20, 0x2f],
        [HardwarePortType.Ethernet]: [0x30, 0x3f],
        [HardwarePortType.Control]: [0x40, 0x4f],
        [HardwarePortType.EthernetSwitch]: [0x50, 0x5f],
      };

      const ids = parameterIds(definitions, DataClassType.HardwareInfo);

      for (const [type, ports] of portTypes) {
        if (!ports) continue;
        const range = ranges[type];
        const port = args([ArgValId.HWPortType, type], [ArgValId.HWPortID, 1]);

        for (const id of ids) {
          const applies =
            id === HardwareInfo.HWPortName ||
            (range && id >= range[0] && id <= range[1]);
          if (!applies) continue;

          const usbhMidi =
            id >= HardwareInfo.USBHMIDIPortNameIn &&
            id <= HardwareInfo.USBHMIDIIdentifier;

          await log.read(
            ctx(),
            id,
            progressive(
              usbhMidi ? [...port, ...args([ArgValId.USBHMIDIID, 1])] : port,
              args([ArgValId.MIDIPortID, 1])
            ),
            HardwarePortType[type]
          );
        }
      }
      log.print();

      expect(log.ok.length).toBeGreaterThan(0);
      // Only parameters of hosted USB-MIDI devices may be missing (none connected)
      const failed = log.rejected.filter(
        (r) => !r.parameter.startsWith("USBHMIDI")
      );
      expect(failed).toEqual([]);
    });

    it("reads all MIDIInfo parameters", async () => {
      const log = new ReadLog(DataClassType.MIDIInfo);
      for (const id of parameterIds(definitions, DataClassType.MIDIInfo)) {
        const needsEvent =
          id === MIDIInfo.PortMonitorDetailDisplayIn ||
          id === MIDIInfo.PortMonitorDetailDisplayOut;
        const result = await log.read(ctx(), id, [
          needsEvent ? args([ArgValId.MIDIMonitorEventID, 1]) : [],
        ]);
        if (result.status === "ok") snapshot.midiInfo.set(id, result.decoded);
      }
      log.print();

      const m = snapshot.midiInfo;
      const n = (id: MIDIInfo) => (m.get(id) as number[] | undefined)?.[0] ?? 0;
      expect(log.rejected).toEqual([]);
      expect(n(MIDIInfo.PortCount)).toBe(
        n(MIDIInfo.DINPortCount) +
          n(MIDIInfo.CtrlPortCount) +
          n(MIDIInfo.USBDPortCount) +
          n(MIDIInfo.USBHPortCount) +
          n(MIDIInfo.EthPortCount)
      );
      for (const port of (m.get(MIDIInfo.PortMonitorIn) as number[]) ?? []) {
        expect(port).toBeLessThanOrEqual(n(MIDIInfo.PortCount));
      }
    });

    it("reads all MIDIPortInfo parameters of one port of each type", async () => {
      const portCount =
        (
          snapshot.midiInfo.get(MIDIInfo.PortCount) as number[] | undefined
        )?.[0] ?? 0;
      expect(portCount).toBeGreaterThan(0);

      // Find the first MIDI port of each type
      const typeLog = new ReadLog(DataClassType.MIDIPortInfo);
      for (let port = 1; port <= portCount; port++) {
        const type = byte(
          await typeLog.read(ctx(), MIDIPortInfo.PortType, [
            args([ArgValId.MIDIPortID, port]),
          ])
        ) as MIDIPortType | undefined;
        if (type !== undefined && !snapshot.midiPorts.has(type)) {
          snapshot.midiPorts.set(type, port);
        }
      }
      expect(typeLog.ok.length).toBe(portCount);

      const log = new ReadLog(DataClassType.MIDIPortInfo);
      const ids = parameterIds(definitions, DataClassType.MIDIPortInfo);

      for (const [type, port] of snapshot.midiPorts) {
        for (const id of ids) {
          const base = args([ArgValId.MIDIPortID, port]);
          const extra = args(
            [
              MIDIPortInfo.FilterChannelIn,
              MIDIPortInfo.FilterChannelOut,
              MIDIPortInfo.RemapChannelIn,
              MIDIPortInfo.RemapChannelOut,
            ].includes(id) && [ArgValId.MIDIChannel, 1],
            [MIDIPortInfo.CCProcessorIn, MIDIPortInfo.CCProcessorOut].includes(
              id
            ) && [ArgValId.MIDICCProcessorID, 1],
            id === MIDIPortInfo.MIDIGobControl && [ArgValId.MIDIGobID, 1],
            id === MIDIPortInfo.HardwareOutputControl && [ArgValId.HWPortID, 1],
            id === MIDIPortInfo.KybdRptGrpControl && [ArgValId.KybdRptGrpID, 1]
          );
          await log.read(
            ctx(),
            id,
            progressive([...base, ...extra], args([ArgValId.SceneID, 1])),
            `${MIDIPortType[type]} (port ${port})`
          );
        }
      }
      log.print();

      // The parameters that apply to all port types must work for every type
      const general = [
        MIDIPortInfo.PortType,
        MIDIPortInfo.PortIdentifier,
        MIDIPortInfo.PortConnectFlags,
        MIDIPortInfo.PortActiveFlags,
        MIDIPortInfo.PortSupportFlags,
        MIDIPortInfo.PortEnableFlags,
      ].map((id) => MIDIPortInfo[id]);
      const failedGeneral = log.reads.filter(
        (r) => general.includes(r.parameter) && r.result.status !== "ok"
      );
      expect(log.ok.length).toBeGreaterThan(
        general.length * snapshot.midiPorts.size
      );
      expect(failedGeneral).toEqual([]);

      // Every rejected parameter must belong to another port type
      const misplaced = log.rejected.filter((r) => {
        const id = MIDIPortInfo[r.parameter as keyof typeof MIDIPortInfo];
        const owner = midiPortParameterType(id);
        return owner === undefined || r.args.startsWith(MIDIPortType[owner]);
      });
      expect(misplaced).toEqual([]);
    });

    it("reads all MIDIFeature parameters", async () => {
      const log = new ReadLog(DataClassType.MIDIFeature);
      for (const id of parameterIds(definitions, DataClassType.MIDIFeature)) {
        const isGob = id >= MIDIFeature.GobName && id <= MIDIFeature.GobNext;
        const isPanic =
          id >= MIDIFeature.PanicEnable && id <= MIDIFeature.PanicRoute;
        const base = isGob
          ? args([ArgValId.MIDIGobID, 1])
          : isPanic
          ? []
          : args([ArgValId.AMPID, 1]);
        await log.read(
          ctx(),
          id,
          progressive(base, args([ArgValId.SceneID, 1]))
        );
      }
      log.print();
      expect(log.rejected).toEqual([]);
    });

    it("reads all AudioInfo parameters and channel types", async () => {
      const log = new ReadLog(DataClassType.AudioInfo);
      for (const id of parameterIds(definitions, DataClassType.AudioInfo)) {
        if (id === AudioInfo.AudioChannelTypeDetail) continue;
        const result = await log.read(ctx(), id);
        if (result.status === "ok") snapshot.audioInfo.set(id, result.decoded);
      }

      const typeCount =
        (
          snapshot.audioInfo.get(AudioInfo.AudioChannelTypeCount) as
            | number[]
            | undefined
        )?.[0] ?? 0;
      const channelTypes: Record<number, unknown> = {};
      for (let type = 1; type <= typeCount; type++) {
        channelTypes[type] = value(
          await log.read(
            ctx(),
            AudioInfo.AudioChannelTypeDetail,
            [args([ArgValId.AudioChannelType, type])],
            `type ${type}`
          )
        );
      }
      log.print();
      console.log(
        "Audio channel types:",
        JSON.stringify(channelTypes, null, 1)
      );

      const a = snapshot.audioInfo;
      const n = (id: AudioInfo) =>
        (a.get(id) as number[] | undefined)?.[0] ?? 0;
      expect(log.rejected).toEqual([]);
      expect(n(AudioInfo.PortCount)).toBe(
        n(AudioInfo.USBDPortCount) +
          n(AudioInfo.AnalogPortCount) +
          n(AudioInfo.MixerPortCount) +
          n(AudioInfo.ToneGeneratorPortCount) +
          n(AudioInfo.AOIPPortCount)
      );
      expect((a.get(AudioInfo.AudioConfigSupport) as unknown[]).length).toBe(
        n(AudioInfo.AudioConfigCount)
      );
      expect((a.get(AudioInfo.AudioClockSupport) as unknown[]).length).toBe(
        n(AudioInfo.AudioClockCount)
      );
    });

    it("reads all AudioPortInfo parameters of every port", async () => {
      const portCount =
        (
          snapshot.audioInfo.get(AudioInfo.PortCount) as number[] | undefined
        )?.[0] ?? 0;
      const log = new ReadLog(DataClassType.AudioPortInfo);

      for (let port = 1; port <= portCount; port++) {
        const base = args([ArgValId.AudioPortID, port]);
        const type = byte(
          await log.read(ctx(), AudioPortInfo.PortType, [base], `port ${port}`)
        );
        const flags = byte(
          await log.read(ctx(), AudioPortInfo.PortFlags, [base], `port ${port}`)
        );
        snapshot.audioPorts.set(port, type as AudioPortType);
        snapshot.audioPortFlags.set(port, flags ?? 0);

        for (const id of parameterIds(
          definitions,
          DataClassType.AudioPortInfo
        )) {
          if (id === AudioPortInfo.PortType || id === AudioPortInfo.PortFlags)
            continue;
          await log.read(
            ctx(),
            id,
            progressive(
              base,
              args([ArgValId.SceneID, 1]),
              args([ArgValId.AudioMixerSnapshotID, 1]),
              args(
                id === AudioPortInfo.PortMeterDST
                  ? [ArgValId.AudioChannelNumberSRC, 1]
                  : [ArgValId.AudioChannelNumberDST, 1]
              )
            ),
            `${AudioPortType[type as number]} (port ${port})`
          );
        }
      }
      log.print();
      console.log(
        "Audio ports:",
        Object.fromEntries(
          [...snapshot.audioPorts].map(([p, t]) => [p, AudioPortType[t]])
        )
      );

      expect(snapshot.audioPorts.size).toBe(portCount);
      // Mixer snapshots only apply to mixer ports
      const failed = log.rejected.filter(
        (r) =>
          !(
            r.parameter.startsWith("MixerSnapshot") &&
            !r.args.startsWith("Mixer")
          )
      );
      expect(failed).toEqual([]);
    });

    it("reads all AudioChannelInfo parameters of the first channel of every port", async () => {
      const log = new ReadLog(DataClassType.AudioChannelInfo);
      const ids = parameterIds(definitions, DataClassType.AudioChannelInfo);

      for (const [port, type] of snapshot.audioPorts) {
        for (const id of ids) {
          const name = AudioChannelInfo[id] ?? "";
          const isSRC = name.endsWith("SRC");
          const channel = args([
            isSRC
              ? ArgValId.AudioChannelNumberSRC
              : ArgValId.AudioChannelNumberDST,
            1,
          ]);
          await log.read(
            ctx(),
            id,
            progressive(
              [...args([ArgValId.AudioPortID, port]), ...channel],
              args([
                isSRC
                  ? ArgValId.AudioChannelNumberDST
                  : ArgValId.AudioChannelNumberSRC,
                1,
              ]),
              args([ArgValId.SceneID, 1]),
              args([ArgValId.AudioMixerSnapshotID, 1])
            ),
            `${AudioPortType[type]} (port ${port})`
          );
        }
      }
      log.print();

      expect(log.ok.length).toBeGreaterThan(0);
      // Control values must be readable for every port that has controls
      const controls = log.reads.filter(
        (r) =>
          r.parameter.startsWith("ChannelControlValue") &&
          r.result.status === "ok"
      );
      expect(controls.length).toBeGreaterThan(0);
    });

    it("reads all AudioAutomationInfo parameters", async () => {
      const max =
        (
          snapshot.audioInfo.get(AudioInfo.AudioAutomationControlMax) as
            | number[]
            | undefined
        )?.[0] ?? 0;
      if (!max) return;

      const log = new ReadLog(DataClassType.AudioAutomationInfo);
      for (const id of parameterIds(
        definitions,
        DataClassType.AudioAutomationInfo
      )) {
        await log.read(ctx(), id, [args([ArgValId.ACAID, 1])]);
      }
      log.print();
      expect(log.rejected).toEqual([]);
    });
  });
