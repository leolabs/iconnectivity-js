import { Message, MessageClass } from ".";
import { DataBlockType } from "../data-blocks";
import { ParmDef } from "../data-blocks/parm-def";
import { DataClassType } from "../data-classes";
import { Data } from "../util/data";
import { parseContentBlocks } from "./blocks";

/**
 * RetParmDef messages are sent from a device to a host in response
 * to a GetParmDef message (returns a list of parameters from a device).
 */
export class RetParmDef extends Message {
  type = MessageClass.RetParmDef;

  constructor(public dataClass: DataClassType, public parmDefs: ParmDef[]) {
    super();
  }

  static fromData(content: Data) {
    const blocks = parseContentBlocks(content, MessageClass.RetParmDef, {
      [DataBlockType.ParmDef]: ParmDef.fromData,
    });
    return new RetParmDef(content[1], blocks);
  }

  getInternalData(): Data {
    return [this.parmDefs.length, ...this.parmDefs.flatMap((v) => v.toData())];
  }
}
