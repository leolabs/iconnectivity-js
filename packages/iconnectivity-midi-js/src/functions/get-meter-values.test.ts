import { describe, expect, it } from "vitest";
import * as fixtures from "../__fixtures__/playaudio2d";
import { ArgValId } from "../data-blocks/arg-val";
import { AudioPortInfo } from "../data-classes";
import { GetParmVal } from "../messages/get-parm-val";
import { Data } from "../util/data";
import { parseFrame } from "../util/message";
import { getMeterValues } from "./get-meter-values";

const mockDevice = (response: Data) => {
  const sent: Data[] = [];
  return {
    sent,
    send: () => undefined,
    onMessage: () => () => undefined,
    sendMessage: async (message: Data) => {
      sent.push(message);
      return response;
    },
  };
};

describe("getMeterValues", () => {
  it("returns the meter values of a real PlayAUDIO2D mixer", async () => {
    const device = mockDevice(fixtures.DC_09_BLOCKS_2_ARGS_1);
    const result = await getMeterValues({ device, portId: 5 });

    expect(result).toEqual({
      portId: 5,
      direction: "SRC",
      channels: [
        { channel: 1, valueRaw: 0, valueDb: -Infinity },
        { channel: 2, valueRaw: 0, valueDb: -Infinity },
      ],
    });

    const request = GetParmVal.fromData(parseFrame(device.sent[0]).content);
    expect(request.argVal?.values).toEqual([
      { id: ArgValId.AudioPortID, value: 5 },
    ]);
    expect(request.parameterBlocks[0].parameters).toEqual([
      AudioPortInfo.PortMeterSRC,
    ]);
  });

  it("requests DST meters for a mixer output channel", async () => {
    const device = mockDevice(fixtures.DC_09_BLOCKS_2_ARGS_1);
    await getMeterValues({
      device,
      portId: 5,
      direction: "DST",
      channel: 2,
    }).catch(
      () => undefined // the fixture contains SRC meters only
    );

    const request = GetParmVal.fromData(parseFrame(device.sent[0]).content);
    expect(request.argVal?.values).toEqual([
      { id: ArgValId.AudioPortID, value: 5 },
      { id: ArgValId.AudioChannelNumberSRC, value: 2 },
    ]);
    expect(request.parameterBlocks[0].parameters).toEqual([
      AudioPortInfo.PortMeterDST,
    ]);
  });
});
