import { DataBlock, DataBlockType } from ".";
import { Command } from "../commands";
import { Data, assertBlockSize, splitSizedBlocks, toArray } from "../util/data";

export interface CommandDefinition {
  /** Command ID. */
  id: Command;
  /** Command values supported for this command ID. */
  data: Data;
}

export const commandDefinitionToBytes = (value: CommandDefinition) => {
  const size = assertBlockSize(value.data.length + 2, `Command ${value.id}`);
  return [size, value.id, ...toArray(value.data)];
};

export const bytesToCommandDefinition = (bytes: Data): CommandDefinition => {
  return { id: bytes[1], data: bytes.slice(2) };
};

/**
 * This data block is used to define which
 * command IDs and command values a device supports.
 */
export class CmdDef extends DataBlock {
  type = DataBlockType.CmdDef;

  constructor(public definitions: CommandDefinition[]) {
    super();
  }

  static fromData(data: Data) {
    const values = splitSizedBlocks(data.slice(3), 2).map(
      bytesToCommandDefinition
    );
    return new CmdDef(values);
  }

  getInternalData() {
    return [
      this.definitions.length,
      ...this.definitions.flatMap(commandDefinitionToBytes),
    ];
  }
}
