import { DataBlockType } from ".";
import { Data } from "../util/data";
import { ArgVal } from "./arg-val";
import { BulkHdr } from "./bulk-hdr";
import { CmdDef } from "./cmd-def";
import { CmdVal } from "./cmd-val";
import { ParmDef } from "./parm-def";
import { ParmList } from "./parm-list";
import { ParmVal } from "./parm-val";
import { RawDataBlock } from "./raw-data-block";

/**
 * Parses a single data block. Blocks of unknown types
 * are returned as a {@link RawDataBlock}.
 */
export const parseDataBlock = (input: Data) => {
  if (input.length < 2) {
    throw new Error("Data block is too short");
  }

  switch (input[1]) {
    case DataBlockType.ParmList:
      return ParmList.fromData(input);
    case DataBlockType.ParmDef:
      return ParmDef.fromData(input);
    case DataBlockType.ParmVal:
      return ParmVal.fromData(input);
    case DataBlockType.ArgVal:
      return ArgVal.fromData(input);
    case DataBlockType.CmdDef:
      return CmdDef.fromData(input);
    case DataBlockType.CmdVal:
      return CmdVal.fromData(input);
    case DataBlockType.BulkHdr:
      return BulkHdr.fromData(input);
    default:
      return RawDataBlock.fromData(input);
  }
};

export type AnyDataBlock = ReturnType<typeof parseDataBlock>;
