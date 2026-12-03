import { Message, MessageClass } from ".";
import { BulkHdr } from "../data-blocks/bulk-hdr";
import { DataClassType } from "../data-classes";
import { Data, toArray } from "../util/data";
import { assertMessageClass } from "./blocks";

/**
 * BulkTransfer messages are sent between a device and a host (or another device)
 * to perform bulk data transfer operations (i.e. backup and restore).
 *
 * Every message starts with a {@link BulkHdr} data block. Any additional data
 * (e.g. page data) is kept as raw bytes, since the host doesn't need to parse it.
 */
export class BulkTransfer extends Message {
  type = MessageClass.BulkTransfer;
  dataClass = DataClassType.BulkData;

  constructor(
    public header: BulkHdr,
    /** Raw bytes of all data blocks following the BulkHdr block. */
    public payload: Data = [],
    /** Number of data blocks contained in the payload. */
    public payloadBlockCount = 0
  ) {
    super();
  }

  static fromData(content: Data) {
    assertMessageClass(content, MessageClass.BulkTransfer);
    const bytes = toArray(content);
    const headerSize = bytes[3];

    if (bytes.length < 4 || !headerSize || bytes.length < 3 + headerSize) {
      throw new Error("BulkTransfer message doesn't contain a BulkHdr block");
    }

    return new BulkTransfer(
      BulkHdr.fromData(bytes.slice(3, 3 + headerSize)),
      bytes.slice(3 + headerSize),
      Math.max(bytes[2] - 1, 0)
    );
  }

  getInternalData(): Data {
    return [
      1 + this.payloadBlockCount,
      ...this.header.toData(),
      ...toArray(this.payload),
    ];
  }
}
