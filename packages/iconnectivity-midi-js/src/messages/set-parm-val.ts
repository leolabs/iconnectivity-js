import { MessageClass } from ".";
import { ArgVal } from "../data-blocks/arg-val";
import { ParmVal } from "../data-blocks/parm-val";
import { DataClassMap } from "../data-classes";
import { Data, isTruthy } from "../util";
import { Ack } from "./ack";
import { MessageOptions, getResponseBody, sendMessage } from "../send-message";
import { ParameterValueMessage, parseParmValBlocks } from "./parameter-message";

/**
 * SetParmVal messages are sent from a host to a device to set parameter values in a device.
 * The device will return an Ack message.
 */
export class SetParmVal<
  T extends keyof DataClassMap
> extends ParameterValueMessage<T> {
  type = MessageClass.SetParmVal as const;

  static fromData<T extends keyof DataClassMap>(content: Data) {
    return new SetParmVal<T>(
      content[1] as T,
      parseParmValBlocks<T>(content, MessageClass.SetParmVal)
    );
  }
}

/**
 * Helper function to set data on the device. Sends a {@link SetParmVal}
 * message and parses the response body as a {@link Ack} object.
 * Throws an `AckError` if the device returns an error.
 */
export const setParmVal = async <T extends keyof DataClassMap>({
  dataType,
  parmVal,
  argVal,
  ...params
}: MessageOptions & {
  dataType: T;
  parmVal: ParmVal<T> | ParmVal<T>[];
  argVal?: ArgVal;
}) => {
  const vals = Array.isArray(parmVal) ? parmVal : [parmVal];
  const res = await sendMessage({
    ...params,
    message: new SetParmVal(dataType, [argVal, ...vals].filter(isTruthy)),
  });

  return Ack.fromData(getResponseBody(res));
};
