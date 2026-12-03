import { Message, MessageClass } from ".";
import { DataBlockType } from "../data-blocks";
import { ParmVal } from "../data-blocks/parm-val";
import { DataClassType } from "../data-classes";
import { Data } from "../util/data";
import { parseContentBlocks } from "./blocks";

/**
 * HstSesnVal messages are sent from a host to a device to exchange session information.
 * The device will return either a DevSesnVal message or an Ack message with an error code.
 */
export class HstSesnVal extends Message {
  type = MessageClass.HstSesnVal;
  dataClass = DataClassType.SessionInfo;

  constructor(public parmVals: ParmVal<DataClassType.SessionInfo>[]) {
    super();
  }

  static fromData(content: Data) {
    return new HstSesnVal(
      parseContentBlocks(content, MessageClass.HstSesnVal, {
        [DataBlockType.ParmVal]: (d) =>
          ParmVal.fromData<DataClassType.SessionInfo>(d),
      })
    );
  }

  getInternalData(): Data {
    return [this.parmVals.length, ...this.parmVals.flatMap((d) => d.toData())];
  }
}
