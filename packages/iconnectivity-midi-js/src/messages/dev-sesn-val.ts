import { Message, MessageClass } from ".";
import { DataBlockType } from "../data-blocks";
import { ParmVal } from "../data-blocks/parm-val";
import { DataClassType } from "../data-classes";
import { Data } from "../util/data";
import { parseContentBlocks } from "./blocks";

/**
 * DevSesnVal messages are sent from a device to a host in response
 * to an HstSesnVal message (exchange session information).
 */
export class DevSesnVal extends Message {
  type = MessageClass.DevSesnVal;
  dataClass = DataClassType.SessionInfo;

  constructor(public parmVals: ParmVal<DataClassType.SessionInfo>[]) {
    super();
  }

  static fromData(content: Data) {
    return new DevSesnVal(
      parseContentBlocks(content, MessageClass.DevSesnVal, {
        [DataBlockType.ParmVal]: (d) =>
          ParmVal.fromData<DataClassType.SessionInfo>(d),
      })
    );
  }

  getInternalData(): Data {
    return [this.parmVals.length, ...this.parmVals.flatMap((v) => v.toData())];
  }
}
