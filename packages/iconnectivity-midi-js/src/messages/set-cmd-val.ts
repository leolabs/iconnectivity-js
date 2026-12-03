import { Message, MessageClass } from ".";
import { DataBlockType } from "../data-blocks";
import { CmdVal, CommandValue } from "../data-blocks/cmd-val";
import { DataClassType } from "../data-classes";
import { Data } from "../util/data";
import { Ack } from "./ack";
import { MessageOptions, getResponseBody, sendMessage } from "../send-message";
import { parseContentBlocks } from "./blocks";

/**
 * SetCmdVal messages are sent from a host to a device to execute a command.
 * The device will return an Ack message.
 */
export class SetCmdVal extends Message {
  type = MessageClass.SetCmdVal;
  dataClass = DataClassType.Null;

  constructor(public cmdVals: CmdVal[]) {
    super();
  }

  static fromData(content: Data) {
    return new SetCmdVal(
      parseContentBlocks(content, MessageClass.SetCmdVal, {
        [DataBlockType.CmdVal]: CmdVal.fromData,
      })
    );
  }

  getInternalData(): Data {
    return [this.cmdVals.length, ...this.cmdVals.flatMap((v) => v.toData())];
  }
}

/**
 * Helper function to execute commands on the device. Sends a {@link SetCmdVal}
 * message and parses the response body as a {@link Ack} object.
 * Throws an `AckError` if the device returns an error.
 */
export const setCmdVal = async ({
  commands,
  ...params
}: MessageOptions & {
  commands: CommandValue | CommandValue[];
}) => {
  const values = Array.isArray(commands) ? commands : [commands];
  const res = await sendMessage({
    ...params,
    message: new SetCmdVal([new CmdVal(values)]),
  });

  return Ack.fromData(getResponseBody(res));
};
