import { describe, expect, it } from "vitest";
import { discoverDevice } from "./discover-device";
import { MIDIPortType, OpMode, SessionInfo } from "../data-classes";
import { HstSesnVal } from "../messages/hst-sesn-val";
import { buildMessage, mergeNumber, parseFrame } from "../util";
import { Data } from "../util/data";

// DevSesnVal example from the reference
const DEV_SESN_VAL = buildMessage([
  ...[0x00, 0x05], // product ID
  ...[0x01, 0x02, 0x03, 0x04, 0x05], // serial number
  ...[0x00, 0x00, 0x00, 0x00], // session ID
  ...[0x00, 0x00, 0x00, 0x00], // transaction ID
  ...[0x00, 0x17], // message length (23)
  ...[0x41, 0x01, 0x01, 0x14, 0x03, 0x04],
  ...[0x04, 0x10, 0x02, 0x00], // DevInSizeMax: 256
  ...[0x04, 0x11, 0x02, 0x00], // DevOutSizeMax: 256
  ...[0x03, 0x12, 0x01], // DevOpMode: application
  ...[0x06, 0x13, 0x01, 0x02, 0x03, 0x04], // DevMIDIPortInfo
]);

describe("discoverDevice", () => {
  it("sends HstInSizeMax and parses the DevSesnVal response", async () => {
    const sent: Data[] = [];
    const device = {
      send: () => undefined,
      onMessage: () => () => undefined,
      sendMessage: async (message: Data) => {
        sent.push(message);
        return DEV_SESN_VAL;
      },
    };

    const result = await discoverDevice({ device, hstInSizeMax: 512 });

    expect(result).toEqual({
      productId: 5,
      serial: [0x01, 0x02, 0x03, 0x04, 0x05],
      devInSizeMax: 256,
      devOutSizeMax: 256,
      opMode: OpMode.Application,
      midiPortInfo: {
        portId: 1,
        type: MIDIPortType.USBDevice,
        usbDevicePort: 3,
        midiPort: 4,
      },
    });

    const request = HstSesnVal.fromData(parseFrame(sent[0]).content);
    const hstInSizeMax = request.parmVals[0].get(SessionInfo.HstInSizeMax);
    expect(mergeNumber(hstInSizeMax ?? [])).toBe(512);
  });
});
