import { DataBlockType } from "../data-blocks";
import { ArgVal } from "../data-blocks/arg-val";
import { MessageClass } from ".";
import { Data, parseBlocksFromData } from "../util/data";

/** A function that parses a single data block. */
type BlockParser<B> = (data: Data) => B;

/** Throws if the given message content doesn't belong to the expected message class. */
export const assertMessageClass = (content: Data, expected: MessageClass) => {
  if (content.length < 2) {
    throw new Error(
      `${MessageClass[expected]} message content must be at least 2 bytes long`
    );
  }
  if (content[0] !== expected) {
    throw new Error(
      `Expected a ${
        MessageClass[expected]
      } message, but got message class 0x${content[0]
        .toString(16)
        .padStart(2, "0")}`
    );
  }
};

/**
 * Parses the data blocks of the given message content (starting with the message class)
 * using one parser per allowed data block type. Throws on unexpected block types.
 */
export const parseContentBlocks = <B>(
  content: Data,
  expected: MessageClass,
  parsers: Partial<Record<DataBlockType, BlockParser<B>>>
): B[] => {
  assertMessageClass(content, expected);

  if (content.length === 2) {
    return [];
  }

  return parseBlocksFromData(content.slice(2), (block) => {
    const parser = parsers[block[1] as DataBlockType];
    if (!parser) {
      throw new Error(
        `${MessageClass[expected]} messages can't contain ${
          DataBlockType[block[1]] ?? `unknown (0x${block[1].toString(16)})`
        } data blocks`
      );
    }
    return parser(block);
  });
};

/** A parameter block along with the arguments that apply to it. */
export interface ParameterGroup<B> {
  /**
   * The arguments that apply to this block, merged from all preceding
   * ArgVal blocks. `null` if no ArgVal block precedes this block.
   */
  argVal: ArgVal | null;
  block: B;
}

/**
 * Groups ParmList / ParmVal blocks with the arguments that apply to them.
 * Messages can contain several ArgVal blocks, each applying to the blocks
 * that follow it (e.g. one block per audio channel). Devices only repeat the
 * arguments that change, so arguments accumulate: a later ArgVal block
 * overrides or extends the arguments of earlier ones.
 */
export const groupByArgVal = <B>(blocks: Array<ArgVal | B>) => {
  const groups: ParameterGroup<B>[] = [];
  const args = new Map<number, number>();
  let hasArgs = false;

  for (const block of blocks) {
    if (block instanceof ArgVal) {
      hasArgs = true;
      block.values.forEach((v) => args.set(v.id, v.value));
    } else {
      const argVal = hasArgs
        ? new ArgVal([...args].map(([id, value]) => ({ id, value })))
        : null;
      groups.push({ argVal, block });
    }
  }

  return groups;
};
