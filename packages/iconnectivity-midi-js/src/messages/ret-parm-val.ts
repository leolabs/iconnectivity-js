import { MessageClass } from ".";
import { DataClassMap } from "../data-classes";
import { Data } from "../util/data";
import { ParameterValueMessage, parseParmValBlocks } from "./parameter-message";

/**
 * RetParmVal messages are sent from a device to a host in response
 * to a GetParmVal message (return parameter values from a device).
 */
export class RetParmVal<
  T extends keyof DataClassMap
> extends ParameterValueMessage<T> {
  type = MessageClass.RetParmVal as const;

  static fromData<T extends keyof DataClassMap>(content: Data) {
    return new RetParmVal<T>(
      content[1] as T,
      parseParmValBlocks<T>(content, MessageClass.RetParmVal)
    );
  }
}
