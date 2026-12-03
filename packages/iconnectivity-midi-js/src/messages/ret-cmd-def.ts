import { Message, MessageClass } from ".";
import { DataBlockType } from "../data-blocks";
import { CmdDef } from "../data-blocks/cmd-def";
import { DataClassType } from "../data-classes";
import { Data } from "../util/data";
import { parseContentBlocks } from "./blocks";

/**
 * RetCmdDef messages are sent from a device to a host in response to a GetCmdDef message
 * (returns a list of command IDs and command values that the device supports).
 */
export class RetCmdDef extends Message {
  type = MessageClass.RetCmdDef;
  dataClass = DataClassType.Null;

  constructor(public cmdDefs: CmdDef[]) {
    super();
  }

  static fromData(content: Data) {
    return new RetCmdDef(
      parseContentBlocks(content, MessageClass.RetCmdDef, {
        [DataBlockType.CmdDef]: CmdDef.fromData,
      })
    );
  }

  getInternalData(): Data {
    return [this.cmdDefs.length, ...this.cmdDefs.flatMap((v) => v.toData())];
  }
}
