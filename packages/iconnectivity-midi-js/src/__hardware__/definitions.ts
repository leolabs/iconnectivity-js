import { describe, expect, it } from "vitest";
import * as commands from "../commands";
import { Command } from "../commands";
import { ParameterDefinition } from "../data-blocks/parm-def";
import * as dataClasses from "../data-classes";
import { DataClassType } from "../data-classes";
import { ErrorCode } from "../messages/ack";
import { GetCmdDef } from "../messages/get-cmd-def";
import { GetParmDef } from "../messages/get-parm-def";
import { RetCmdDef } from "../messages/ret-cmd-def";
import { RetParmDef } from "../messages/ret-parm-def";
import { TimeoutError } from "../connection";
import { AckError, getResponseBody, sendMessage } from "../send-message";
import { Product } from "../types/product";
import { HardwareContext } from "./device";

/** The library's parameter enum for every data class with parameters. */
export const PARAMETER_ENUMS: Partial<
  Record<DataClassType, Record<string, any>>
> = {
  [DataClassType.DeviceInfo]: dataClasses.DeviceInfo,
  [DataClassType.DeviceFeature]: dataClasses.DeviceFeature,
  [DataClassType.HardwareInfo]: dataClasses.HardwareInfo,
  [DataClassType.MIDIInfo]: dataClasses.MIDIInfo,
  [DataClassType.MIDIPortInfo]: dataClasses.MIDIPortInfo,
  [DataClassType.MIDIFeature]: dataClasses.MIDIFeature,
  [DataClassType.AudioInfo]: dataClasses.AudioInfo,
  [DataClassType.AudioPortInfo]: dataClasses.AudioPortInfo,
  [DataClassType.AudioChannelInfo]: dataClasses.AudioChannelInfo,
  [DataClassType.AudioAutomationInfo]: dataClasses.AudioAutomationInfo,
};

/** The value enum of every command. */
const COMMAND_VALUE_ENUMS: Record<Command, Record<string, any>> = {
  [Command.DeviceMode]: commands.DeviceModeCommand,
  [Command.SaveLoadInit]: commands.SaveLoadInitCommand,
  [Command.SetGroup]: commands.SetGroupCommand,
  [Command.BulkRequest]: commands.BulkRequestCommand,
  [Command.Notification]: commands.NotificationCommand,
  [Command.MIDIOperation]: commands.MIDIOperationCommand,
  [Command.DeviceOperation]: commands.DeviceOperationCommand,
};

/**
 * Parameters devices define that aren't part of the TNG reference (revision 5).
 * They're reported but don't fail the tests.
 */
export const UNDOCUMENTED_PARAMETERS: Partial<Record<DataClassType, number[]>> =
  {
    // PlayAUDIO1U: WNGT, 1 byte (value 0). Follows the display parameters 0x42 – 0x45.
    [DataClassType.DeviceInfo]: [0x46],
  };

/**
 * Data classes whose RetParmDef response a device can't send correctly. The
 * PlayAUDIO1U (firmware tested: see the test output) defines 67 MIDIPortInfo
 * parameters and puts them into a single ParmDef block of 137 bytes. Its size
 * byte (0x89) isn't a valid SysEx data byte, so the OS's MIDI parser ends the
 * SysEx message there and the response never arrives. Devices should split
 * the definitions into several blocks of at most 127 bytes.
 */
export const BROKEN_PARAMETER_DEFINITIONS: Partial<
  Record<Product, DataClassType[]>
> = {
  [Product.PlayAUDIO1U]: [DataClassType.MIDIPortInfo],
};

const isUndocumented = (dataClass: DataClassType, id: number) =>
  UNDOCUMENTED_PARAMETERS[dataClass]?.includes(id) ?? false;

/** Parameter definitions of every data class the device supports, filled by the suite. */
export type DeviceDefinitions = Map<DataClassType, ParameterDefinition[]>;

/**
 * Fetches the parameter definitions of a data class. Returns `null` if the data
 * class isn't supported and `"broken"` if the device is known to send a response
 * that can't be received (see {@link BROKEN_PARAMETER_DEFINITIONS}).
 */
export const getParameterDefinitions = async (
  ctx: HardwareContext,
  dataClass: DataClassType
): Promise<ParameterDefinition[] | null | "broken"> => {
  const knownBroken =
    BROKEN_PARAMETER_DEFINITIONS[ctx.device.productId]?.includes(dataClass) ??
    false;

  try {
    const response = await sendMessage({
      device: ctx.device,
      message: new GetParmDef(dataClass),
    });
    return RetParmDef.fromData(getResponseBody(response)).parmDefs.flatMap(
      (p) => p.definitions
    );
  } catch (e) {
    if (
      e instanceof AckError &&
      e.ack.errorCode === ErrorCode.DataClassNotSupported
    ) {
      return null;
    }
    if (e instanceof TimeoutError && knownBroken) {
      return "broken";
    }
    throw e;
  }
};

export const definitionsSuite = (
  ctx: () => HardwareContext,
  definitions: DeviceDefinitions
) =>
  describe("definitions", () => {
    it("returns command definitions known to the library", async () => {
      const response = await sendMessage({
        device: ctx().device,
        message: new GetCmdDef(),
      });
      const content = getResponseBody(response);
      const defs = RetCmdDef.fromData(content).cmdDefs.flatMap(
        (c) => c.definitions
      );

      const summary = defs.map((d) => ({
        command: Command[d.id] ?? `unknown 0x${d.id.toString(16)}`,
        values: [...d.data]
          .map(
            (v) =>
              COMMAND_VALUE_ENUMS[d.id as Command]?.[v] ??
              `unknown 0x${v.toString(16)}`
          )
          .join(", "),
      }));
      console.table(summary);

      expect(defs.length).toBeGreaterThan(0);
      for (const def of defs) {
        expect(
          Command[def.id],
          `command 0x${def.id.toString(16)}`
        ).toBeDefined();
        for (const value of def.data) {
          expect(
            COMMAND_VALUE_ENUMS[def.id as Command][value],
            `value 0x${value.toString(16)} of ${Command[def.id]}`
          ).toBeDefined();
        }
      }
    });

    it("returns parameter definitions known to the library", async () => {
      const summary: Record<string, unknown>[] = [];
      const unknownParameters: string[] = [];

      for (const [dataClass, parameterEnum] of Object.entries(
        PARAMETER_ENUMS
      )) {
        const type = Number(dataClass) as DataClassType;
        const defs = await getParameterDefinitions(ctx(), type);

        if (!defs) {
          summary.push({ dataClass: DataClassType[type], supported: false });
          continue;
        }

        if (defs === "broken") {
          summary.push({
            dataClass: DataClassType[type],
            supported: true,
            parameters: "response too large (device bug)",
          });
          continue;
        }

        definitions.set(type, defs);
        const unknown = defs.filter((d) => parameterEnum?.[d.id] === undefined);
        summary.push({
          dataClass: DataClassType[type],
          supported: true,
          parameters: defs.length,
          writable: defs.filter((d) => !d.readOnly).length,
          undocumented: unknown.map((d) => `0x${d.id.toString(16)}`).join(", "),
        });

        unknownParameters.push(
          ...unknown
            .filter((d) => !isUndocumented(type, d.id))
            .map((d) => `${DataClassType[type]} 0x${d.id.toString(16)}`)
        );
      }

      console.table(summary);
      expect(unknownParameters, "parameters the library doesn't know").toEqual(
        []
      );
      expect(definitions.get(DataClassType.DeviceInfo)?.length).toBeGreaterThan(
        0
      );
    });
  });
