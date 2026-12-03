import { describe, expect, it } from "vitest";
import { ArgVal, ArgValId, ArgumentValue } from "../data-blocks/arg-val";
import { ParmList } from "../data-blocks/parm-list";
import { ParmVal } from "../data-blocks/parm-val";
import {
  AudioChannelInfo,
  AudioPortType,
  DataClassType,
  DeviceFeature,
  DeviceInfo,
  MIDIPortInfo,
  MIDIPortType,
} from "../data-classes";
import { ErrorCode } from "../messages/ack";
import { getParmVal } from "../messages/get-parm-val";
import { setParmVal } from "../messages/set-parm-val";
import {
  decodeAutomationControl,
  decodeFailoverTrigger,
  encodeAutomationControl,
  encodeFailoverTrigger,
} from "../parameter-blocks";
import { asciiToData, dataToAscii } from "../util/data";
import { ALLOW_WRITES, HardwareContext } from "./device";
import { DeviceDefinitions } from "./definitions";
import { DeviceSnapshot } from "./values";

// All writes go to RAM only (no SaveLoadInit commands) and use the shadow area
// if the device has one, so the device's active configuration isn't touched.
// Every value is restored to its original bytes afterwards.

const read = async (
  ctx: HardwareContext,
  dataClass: DataClassType,
  id: number,
  args: ArgumentValue[]
) => {
  const res = await getParmVal({
    device: ctx.device,
    dataType: dataClass as any,
    parmList: new ParmList([id]),
    argVal: new ArgVal(args),
  });
  const value = res.getValue(id as any);
  if (!value)
    throw new Error(
      `No value for ${DataClassType[dataClass]} 0x${id.toString(16)}`
    );
  return [...value];
};

const write = (
  ctx: HardwareContext,
  dataClass: DataClassType,
  id: number,
  args: ArgumentValue[],
  data: number[]
) =>
  setParmVal({
    device: ctx.device,
    dataType: dataClass as any,
    argVal: new ArgVal(args),
    parmVal: new ParmVal([{ id: id as any, data }]),
  });

/**
 * Reads a parameter, writes a modified value, checks it was stored and
 * restores the original value. Returns the original and changed values.
 */
const roundTrip = async (
  ctx: HardwareContext,
  dataClass: DataClassType,
  id: number,
  args: ArgumentValue[],
  modify: (original: number[]) => number[]
) => {
  const original = await read(ctx, dataClass, id, args);
  const changed = modify(original);
  expect(changed).not.toEqual(original);

  try {
    const ack = await write(ctx, dataClass, id, args, changed);
    expect(ack.errorCode).toBe(ErrorCode.NoError);
    expect(await read(ctx, dataClass, id, args)).toEqual(changed);
  } finally {
    await write(ctx, dataClass, id, args, original);
  }

  expect(await read(ctx, dataClass, id, args)).toEqual(original);
  return { original, changed };
};

export const writesSuite = (
  ctx: () => HardwareContext,
  definitions: DeviceDefinitions,
  snapshot: DeviceSnapshot
) =>
  describe.skipIf(!ALLOW_WRITES)("reversible writes", () => {
    const area = () =>
      ((snapshot.deviceInfo.get(DeviceInfo.ShadowAreaMax) as number[])?.[0] ??
        0) > 0
        ? 1
        : 0;

    /** True if the device defines the parameter as writable without reboot. */
    const writable = (dataClass: DataClassType, id: number) => {
      const defs = definitions.get(dataClass);
      if (!defs) return true; // unknown, the write test will tell
      const def = defs.find((d) => d.id === id);
      return Boolean(def && !def.readOnly && def.type === "normal");
    };

    it("writes the device name", async () => {
      expect(writable(DataClassType.DeviceInfo, DeviceInfo.DevName)).toBe(true);
      const args = [{ id: ArgValId.AreaID, value: area() }];
      const workArea = await read(
        ctx(),
        DataClassType.DeviceInfo,
        DeviceInfo.DevName,
        []
      );

      const { original, changed } = await roundTrip(
        ctx(),
        DataClassType.DeviceInfo,
        DeviceInfo.DevName,
        args,
        () => asciiToData("icjs hardware test")
      );
      console.log(
        `DevName (area ${area()}): "${dataToAscii(original)}" -> "${dataToAscii(
          changed
        )}" -> restored`
      );

      // Writing to the shadow area must not affect the active configuration
      expect(
        await read(ctx(), DataClassType.DeviceInfo, DeviceInfo.DevName, [])
      ).toEqual(workArea);
    });

    it("writes an audio channel name (with arguments)", async () => {
      const port = [...snapshot.audioPorts].find(
        ([, type]) => type === AudioPortType.Analog
      )?.[0];
      if (!port) return;
      expect(
        writable(
          DataClassType.AudioChannelInfo,
          AudioChannelInfo.ChannelNameDST
        )
      ).toBe(true);

      const args = [
        { id: ArgValId.AreaID, value: area() },
        { id: ArgValId.AudioPortID, value: port },
        { id: ArgValId.AudioChannelNumberDST, value: 1 },
      ];
      await roundTrip(
        ctx(),
        DataClassType.AudioChannelInfo,
        AudioChannelInfo.ChannelNameDST,
        args,
        () => asciiToData("icjs test")
      );
    });

    it("writes a failover trigger (parameter block)", async () => {
      if (
        !writable(
          DataClassType.DeviceFeature,
          DeviceFeature.FailoverAudioTrigger
        )
      )
        return;

      const args = [{ id: ArgValId.AreaID, value: area() }];
      const { original, changed } = await roundTrip(
        ctx(),
        DataClassType.DeviceFeature,
        DeviceFeature.FailoverAudioTrigger,
        args,
        (data) => {
          const trigger = decodeFailoverTrigger(data);
          const timeout = trigger.timeout ?? 100;
          return encodeFailoverTrigger({
            ...trigger,
            timeout: timeout >= 16000 ? timeout - 1 : timeout + 1,
          });
        }
      );
      expect(decodeFailoverTrigger(changed).timeout).not.toBe(
        decodeFailoverTrigger(original).timeout
      );
    });

    it("writes an automation control (parameter block)", async () => {
      const port = snapshot.midiPorts.get(MIDIPortType.Control);
      if (!port) return;

      const args = [
        { id: ArgValId.AreaID, value: area() },
        { id: ArgValId.MIDIPortID, value: port },
      ];
      await roundTrip(
        ctx(),
        DataClassType.MIDIPortInfo,
        MIDIPortInfo.FailoverArmControl,
        args,
        (data) => {
          const control = decodeAutomationControl(data);
          return encodeAutomationControl({
            ...control,
            ccId: ((control.ccId ?? 0) + 1) % 128,
          });
        }
      );
    });
  });
