import { DataBlock, DataBlockType } from ".";
import { DataClassMap } from "../data-classes";
import { Data, assertBlockSize, splitSizedBlocks, toArray } from "../util/data";

export interface ParameterValue<T extends keyof DataClassMap> {
  id: DataClassMap[T];
  data: Data;
}

export const parameterValueToBytes = <T extends keyof DataClassMap>(
  value: ParameterValue<T>
) => {
  const size = assertBlockSize(value.data.length + 2, `Parameter ${value.id}`);
  return [size, value.id as number, ...toArray(value.data)];
};

export const bytesToParameterValue = (bytes: Data) => {
  return { id: bytes[1], data: bytes.slice(2) };
};

/**
 * This data block is used to define parameter values when reading from
 * a device or writing to a device for a specific data class.
 */
export class ParmVal<T extends keyof DataClassMap> extends DataBlock {
  type = DataBlockType.ParmVal;

  constructor(public values: ParameterValue<T>[]) {
    super();
  }

  static fromData<T extends keyof DataClassMap>(data: Data) {
    // Parameter value blocks are at least 2 bytes long (size and ID). The
    // number of blocks (byte 3) isn't trusted because the blocks are sized.
    const values = splitSizedBlocks(data.slice(3), 2).map(
      bytesToParameterValue
    );
    return new ParmVal<T>(values as ParameterValue<T>[]);
  }

  /** Returns the value of the parameter with the given ID, if it exists. */
  get(id: DataClassMap[T]) {
    return this.values.find((v) => v.id === id)?.data;
  }

  getInternalData() {
    return [this.values.length, ...this.values.flatMap(parameterValueToBytes)];
  }
}
