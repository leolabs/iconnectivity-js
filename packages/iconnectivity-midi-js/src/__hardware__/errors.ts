import { describe, expect, it } from "vitest";
import { TimeoutError } from "../connection";
import { ParmList } from "../data-blocks/parm-list";
import { DataClassType, DeviceInfo, HardwareInfo } from "../data-classes";
import { ErrorCode } from "../messages/ack";
import { GetParmVal, getParmVal } from "../messages/get-parm-val";
import { Ping } from "../messages/ping";
import { AckError, sendMessage } from "../send-message";
import { HardwareContext } from "./device";

const expectAckError = async (promise: Promise<unknown>, code: ErrorCode) => {
  const error = await promise.then(
    () => undefined,
    (e) => e
  );
  expect(error).toBeInstanceOf(AckError);
  expect(ErrorCode[(error as AckError).ack.errorCode]).toBe(ErrorCode[code]);
};

export const errorsSuite = (ctx: () => HardwareContext) =>
  describe("error handling", () => {
    it("returns no value for unknown parameters", async () => {
      // The reference describes a ParameterIdInvalid Ack, but the PlayAUDIO1U
      // returns a RetParmVal message with an empty ParmVal block instead.
      // Parameters that don't apply to a port type do return ParameterIdInvalid.
      const res = await getParmVal({
        device: ctx().device,
        dataType: DataClassType.DeviceInfo,
        parmList: new ParmList([0x7f as DeviceInfo]),
      }).catch((e) => e);

      if (res instanceof AckError) {
        expect(ErrorCode[res.ack.errorCode]).toBe(
          ErrorCode[ErrorCode.ParameterIdInvalid]
        );
      } else {
        expect(res.getValue(0x7f as DeviceInfo)).toBeUndefined();
      }
    });

    it("reports unsupported data classes", async () => {
      await expectAckError(
        sendMessage({
          device: ctx().device,
          message: new GetParmVal(0x0c as DataClassType.DeviceInfo, [
            new ParmList([0x01]),
          ]),
        }),
        ErrorCode.DataClassNotSupported
      );
    });

    it("reports missing arguments", async () => {
      await expectAckError(
        getParmVal({
          device: ctx().device,
          dataType: DataClassType.HardwareInfo,
          parmList: new ParmList([HardwareInfo.HWPortName]),
        }),
        ErrorCode.ArgValNotFound
      );
    });

    it("doesn't answer messages for other serial numbers", async () => {
      const error = await sendMessage({
        device: ctx().device,
        message: new Ping(),
        serialNumber: [0x0f, 0x7f, 0x7f, 0x7f, 0x7e],
        timeout: 300,
      }).then(
        () => undefined,
        (e) => e
      );
      expect(error).toBeInstanceOf(TimeoutError);
    });
  });
