import { DataBlock, DataBlockType } from ".";
import { DataClassMap } from "../data-classes";
import { Data } from "../util/data";

/**
 * This data block is used to hold a list of parameters
 * to be retrieved from a device for a specific data class.
 */
export class ParmList<T extends keyof DataClassMap> extends DataBlock {
  type = DataBlockType.ParmList;

  constructor(public parameters: Array<DataClassMap[T]>) {
    super();
  }

  static fromData<T extends keyof DataClassMap>(data: Data) {
    const count = data[2] ?? 0;
    return new ParmList<T>([...data.slice(3, 3 + count)] as any);
  }

  getInternalData() {
    return [this.parameters.length, ...(this.parameters as number[])];
  }
}
