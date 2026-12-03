import { Message, MessageClass } from ".";
import { DataBlockType } from "../data-blocks";
import { ArgVal } from "../data-blocks/arg-val";
import { ParmList } from "../data-blocks/parm-list";
import { ParmVal } from "../data-blocks/parm-val";
import { DataClassMap, DataClassType } from "../data-classes";
import { Data } from "../util/data";
import { groupByArgVal, parseContentBlocks } from "./blocks";

/**
 * Base class for messages that contain ArgVal blocks followed by
 * ParmList or ParmVal blocks for a specific data class. A message
 * can contain several ArgVal blocks, each one applying to the
 * blocks that follow it.
 */
export abstract class ParameterMessage<
  T extends keyof DataClassMap,
  B extends ParmList<T> | ParmVal<T>
> extends Message {
  constructor(public dataClass: T, public blocks: Array<ArgVal | B>) {
    super();
  }

  /** The first ArgVal block of this message, if any. */
  get argVal() {
    return (this.blocks.find((b) => b instanceof ArgVal) as ArgVal) ?? null;
  }

  /** All ParmList / ParmVal blocks, without their arguments. */
  get parameterBlocks() {
    return this.blocks.filter((b): b is B => !(b instanceof ArgVal));
  }

  /** All ParmList / ParmVal blocks along with the ArgVal block that applies to them. */
  get groups() {
    return groupByArgVal<B>(this.blocks);
  }

  getInternalData(): Data {
    return [this.blocks.length, ...this.blocks.flatMap((b) => b.toData())];
  }
}

/** Base class for messages that contain ArgVal and ParmVal blocks. */
export abstract class ParameterValueMessage<
  T extends keyof DataClassMap
> extends ParameterMessage<T, ParmVal<T>> {
  /** All ParmVal blocks of this message. */
  get parmVals() {
    return this.parameterBlocks;
  }

  /**
   * Returns the value of the given parameter from the first
   * ParmVal block that contains it, if it exists.
   */
  getValue(id: DataClassMap[T]) {
    for (const block of this.parameterBlocks) {
      const value = block.get(id);
      if (value) {
        return value;
      }
    }
    return undefined;
  }
}

/** Parses the ArgVal and ParmVal blocks of a message. */
export const parseParmValBlocks = <T extends keyof DataClassMap>(
  content: Data,
  messageClass: MessageClass
) =>
  parseContentBlocks<ArgVal | ParmVal<T>>(content, messageClass, {
    [DataBlockType.ArgVal]: ArgVal.fromData,
    [DataBlockType.ParmVal]: (d) => ParmVal.fromData<T>(d),
  });

/** Parses the ArgVal and ParmList blocks of a message. */
export const parseParmListBlocks = <T extends keyof DataClassMap>(
  content: Data,
  messageClass: MessageClass
) =>
  parseContentBlocks<ArgVal | ParmList<T>>(content, messageClass, {
    [DataBlockType.ArgVal]: ArgVal.fromData,
    [DataBlockType.ParmList]: (d) => ParmList.fromData<T>(d),
  });

/** Helper type for the data class of a message. */
export type AnyDataClass = keyof DataClassMap | DataClassType;
