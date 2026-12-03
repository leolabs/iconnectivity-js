import { ParmVal } from "../data-blocks/parm-val";
import { OpMode, SessionInfo } from "../data-classes";
import { DevSesnVal } from "../messages/dev-sesn-val";
import { HstSesnVal } from "../messages/hst-sesn-val";
import {
  DevMIDIPortInfo,
  decodeDevMIDIPortInfo,
} from "../parameter-blocks/midi-port";
import { MessageOptions, sendMessage } from "../send-message";
import { mergeNumber, parseFrame, splitNumber } from "../util";

/** The default maximum length of messages the host accepts (HstInSizeMax). */
export const DEFAULT_HST_IN_SIZE_MAX = 256;

/** Information returned by a device during discovery. */
export interface DiscoveredDevice {
  /** The device's product ID. */
  productId: number;
  /** The device's serial number (5 bytes, 32x5). */
  serial: number[];
  /** Maximum length of messages sent to the device (DevInSizeMax). */
  devInSizeMax?: number;
  /** Maximum length of messages the device sends to the host (DevOutSizeMax). */
  devOutSizeMax?: number;
  /** The device's current operating mode (DevOpMode). */
  opMode?: OpMode;
  /** Info about the MIDI port the response was sent on (DevMIDIPortInfo). */
  midiPortInfo?: DevMIDIPortInfo;
}

/**
 * Sends a HstSesnVal message to discover a device on the given connection and
 * returns its device ID along with the session parameters from the DevSesnVal
 * response.
 */
export const discoverDevice = async ({
  hstInSizeMax = DEFAULT_HST_IN_SIZE_MAX,
  ...params
}: MessageOptions & {
  /** Maximum length of messages the host accepts (HstInSizeMax). */
  hstInSizeMax?: number;
}): Promise<DiscoveredDevice> => {
  const response = await sendMessage({
    ...params,
    message: new HstSesnVal([
      new ParmVal([
        { id: SessionInfo.HstInSizeMax, data: splitNumber(hstInSizeMax) },
      ]),
    ]),
  });

  const frame = parseFrame(response);

  if (frame.serialNumber.length !== 5) {
    throw new Error("Serial isn't in a correct format");
  }

  const session = DevSesnVal.fromData(frame.content);
  const get = (id: SessionInfo) =>
    session.parmVals.map((p) => p.get(id)).find(Boolean);

  const devInSizeMax = get(SessionInfo.DevInSizeMax);
  const devOutSizeMax = get(SessionInfo.DevOutSizeMax);
  const opMode = get(SessionInfo.DevOpMode);
  const midiPortInfo = get(SessionInfo.DevMIDIPortInfo);

  return {
    productId: frame.productId,
    serial: frame.serialNumber,
    devInSizeMax: devInSizeMax ? mergeNumber(devInSizeMax) : undefined,
    devOutSizeMax: devOutSizeMax ? mergeNumber(devOutSizeMax) : undefined,
    opMode: opMode ? (opMode[0] as OpMode) : undefined,
    midiPortInfo: midiPortInfo
      ? decodeDevMIDIPortInfo(midiPortInfo)
      : undefined,
  };
};
