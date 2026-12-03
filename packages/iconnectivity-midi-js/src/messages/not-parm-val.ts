import { MessageClass } from ".";
import { DataClassMap } from "../data-classes";
import { Data } from "../util/data";
import { ParameterValueMessage, parseParmValBlocks } from "./parameter-message";

/**
 * NotParmVal messages are sent from a device to a host when parameters are changed on a device
 * that the host did not initiate, but only if the host has registered for automatic updates using
 * the Notification command.
 */
export class NotParmVal<
  T extends keyof DataClassMap
> extends ParameterValueMessage<T> {
  type = MessageClass.NotParmVal as const;

  static fromData<T extends keyof DataClassMap>(content: Data) {
    return new NotParmVal<T>(
      content[1] as T,
      parseParmValBlocks<T>(content, MessageClass.NotParmVal)
    );
  }
}
