import { DataBlock, DataBlockType } from ".";
import { Data, toArray } from "../util/data";

/**
 * A data block of an unknown type. The reference allows additional
 * data blocks (e.g. page data in BulkTransfer messages) whose contents
 * don't need to be parsed by the host, so they're kept as raw bytes.
 */
export class RawDataBlock extends DataBlock {
  constructor(public type: DataBlockType, public content: Data) {
    super();
  }

  static fromData(data: Data) {
    return new RawDataBlock(data[1], toArray(data).slice(2));
  }

  getInternalData() {
    return this.content;
  }
}
