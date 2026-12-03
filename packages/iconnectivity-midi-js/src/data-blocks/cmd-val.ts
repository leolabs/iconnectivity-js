import { DataBlock, DataBlockType } from ".";
import { Command } from "../commands";
import { Data, assertBlockSize, splitSizedBlocks, toArray } from "../util/data";

export interface CommandValue {
  /** Command ID. */
  id: Command;
  /** Command value, specific to the command ID. */
  value: number;
  /** Command arguments, specific to the command ID and value. */
  args?: Data;
}

export const commandValueToBytes = (value: CommandValue) => {
  const args = toArray(value.args ?? []);
  const size = assertBlockSize(args.length + 3, `Command ${value.id}`);
  return [size, value.id, value.value, ...args];
};

export const bytesToCommandValue = (bytes: Data): CommandValue => {
  return { id: bytes[1], value: bytes[2], args: bytes.slice(3) };
};

/**
 * This data block is sent from a
 * host to a device to execute commands.
 */
export class CmdVal extends DataBlock {
  type = DataBlockType.CmdVal;

  constructor(public values: CommandValue[]) {
    super();
  }

  static fromData(data: Data) {
    // Command value blocks are at least 3 bytes long (size, ID and value)
    const values = splitSizedBlocks(data.slice(3), 3).map(bytesToCommandValue);
    return new CmdVal(values);
  }

  getInternalData() {
    return [this.values.length, ...this.values.flatMap(commandValueToBytes)];
  }
}
