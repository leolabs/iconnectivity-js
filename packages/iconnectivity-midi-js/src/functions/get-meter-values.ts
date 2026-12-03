import { ArgVal, ArgValId } from "../data-blocks/arg-val";
import { ParmList } from "../data-blocks/parm-list";
import { AudioPortInfo, DataClassType } from "../data-classes";
import { getParmVal } from "../messages/get-parm-val";
import { MeterValue, decodeMeterValues } from "../parameter-blocks/audio";
import { MessageOptions } from "../send-message";

export type { MeterValue } from "../parameter-blocks/audio";

/** Direction of audio channels: destination (DST) or source (SRC). */
export type AudioDirection = "DST" | "SRC";

export interface AudioPortMeterValue {
  portId: number;
  direction: AudioDirection;
  /** One meter value per channel of the given direction. */
  channels: MeterValue[];
}

export type MeterValueParams = MessageOptions & {
  portId: number;
  /**
   * The channels to get the meter values for (default: SRC). For analog ports,
   * SRC channels are the physical inputs and DST channels the outputs. For
   * mixers, DST channels are the mixer inputs and SRC channels the outputs.
   */
  direction?: AudioDirection;
  /**
   * Some ports (i.e. mixers) need the channel of the other direction to get
   * meter values, see `AudioPortInfo:PortFlags`. For example, the DST (input)
   * meters of a mixer require the SRC (output) channel.
   */
  channel?: number;
};

/**
 * Returns the meter values of all channels of the given audio port and
 * direction. Meter values are converted to dB using `20 * log10(value / 8192)`.
 */
export const getMeterValues = async ({
  portId,
  direction = "SRC",
  channel,
  ...params
}: MeterValueParams): Promise<AudioPortMeterValue> => {
  const parameter =
    direction === "DST"
      ? AudioPortInfo.PortMeterDST
      : AudioPortInfo.PortMeterSRC;

  const args = [{ id: ArgValId.AudioPortID, value: portId }];
  if (channel !== undefined) {
    args.push({
      id:
        direction === "DST"
          ? ArgValId.AudioChannelNumberSRC
          : ArgValId.AudioChannelNumberDST,
      value: channel,
    });
  }

  const res = await getParmVal({
    ...params,
    dataType: DataClassType.AudioPortInfo,
    parmList: new ParmList([parameter]),
    argVal: new ArgVal(args),
  });

  const values = res.getValue(parameter);
  if (!values) {
    throw new Error(`Device didn't return ${AudioPortInfo[parameter]}`);
  }

  return { portId, direction, channels: decodeMeterValues(values) };
};
