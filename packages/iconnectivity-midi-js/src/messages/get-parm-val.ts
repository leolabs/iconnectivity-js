import { MessageClass } from ".";
import { ArgVal } from "../data-blocks/arg-val";
import { ParmList } from "../data-blocks/parm-list";
import { DataClassMap } from "../data-classes";
import { Data, isTruthy } from "../util";
import { RetParmVal } from "./ret-parm-val";
import { MessageOptions, getResponseBody, sendMessage } from "../send-message";
import { ParameterMessage, parseParmListBlocks } from "./parameter-message";

/**
 * GetParmVal messages are sent from a host to a device to retrieve parameter values from a device.
 * The device will return either a RetParmVal message or an Ack message with an error code.
 */
export class GetParmVal<T extends keyof DataClassMap> extends ParameterMessage<
  T,
  ParmList<T>
> {
  type = MessageClass.GetParmVal as const;

  static fromData<T extends keyof DataClassMap>(content: Data) {
    return new GetParmVal<T>(
      content[1] as T,
      parseParmListBlocks<T>(content, MessageClass.GetParmVal)
    );
  }
}

/**
 * Helper function to fetch data from the device. Sends a {@link GetParmVal}
 * message and parses the response body as a {@link RetParmVal} object.
 */
export const getParmVal = async <T extends keyof DataClassMap>({
  dataType,
  parmList,
  argVal,
  ...params
}: MessageOptions & {
  dataType: T;
  parmList: ParmList<T> | ParmList<T>[];
  argVal?: ArgVal;
}) => {
  const lists = Array.isArray(parmList) ? parmList : [parmList];
  const response = await sendMessage({
    ...params,
    message: new GetParmVal(dataType, [argVal, ...lists].filter(isTruthy)),
  });

  return RetParmVal.fromData<T>(getResponseBody(response));
};
