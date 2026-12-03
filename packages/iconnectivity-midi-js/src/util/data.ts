/** Represents a chunk of data, either as a Uint8Array or as an array of numbers. */
export type Data = Uint8Array | number[];

/** Converts the given data to an array of numbers if necessary. */
export const toArray = (data: Data): number[] => {
  if (data instanceof Uint8Array) {
    return [...data];
  }
  return data;
};

/** Formats an array of Uint8 values to a readable string. */
export const formatData = <T extends Data | null>(
  input: T
): T extends null ? null : string => {
  if (!input) {
    return null as any;
  }

  return toArray(input)
    .map((d) => d.toString(16).padStart(2, "0").toUpperCase())
    .join(" ") as any;
};

/** Converts a given string of hex values to an array of data */
export const stringToData = (input: string): Data => {
  if (!input) {
    return [];
  }

  return input.split(" ").map((d) => parseInt(d, 16));
};

/**
 * Splits an array of size-prefixed blocks, where the first byte of every
 * block contains the size of the block (including the size byte itself).
 * Throws if a block has an invalid size, instead of looping forever.
 */
export const splitSizedBlocks = (data: Data, minSize = 1): Data[] => {
  const blocks: Data[] = [];
  let pointer = 0;

  while (pointer < data.length) {
    const size = data[pointer];

    if (size < minSize || pointer + size > data.length) {
      throw new Error(
        `Invalid block size ${size} at offset ${pointer} (${data.length} bytes available)`
      );
    }

    blocks.push(data.slice(pointer, pointer + size));
    pointer += size;
  }

  return blocks;
};

/**
 * Takes the data blocks of a message (preceded by the number of blocks,
 * NumDataBlock) and maps every block using the given callback. The number
 * of blocks isn't trusted because every block contains its own size.
 */
export const parseBlocksFromData = <T>(
  data: Data,
  cb: (data: Data) => T
): T[] => {
  // Data blocks are at least 2 bytes long (size and type)
  return splitSizedBlocks(data.slice(1), 2).map(cb);
};

/** The largest size a data block, parameter or command can have. */
export const MAX_BLOCK_SIZE = 0x7f;

/** Throws if the given size doesn't fit into a single 7-bit size byte. */
export const assertBlockSize = (size: number, name: string) => {
  if (size > MAX_BLOCK_SIZE) {
    throw new Error(
      `${name} is ${size} bytes long, but can be at most ${MAX_BLOCK_SIZE} bytes`
    );
  }
  return size;
};

/** Converts a given array of char codes into a string */
export const dataToAscii = (input: Data) => {
  return [...input].map((c) => String.fromCharCode(c)).join("");
};

/**
 * Converts a string into 7-bit ASCII char codes. Throws if the string contains
 * characters outside of the 7-bit ASCII range or is longer than `maxLength`.
 */
export const asciiToData = (input: string, maxLength?: number) => {
  if (maxLength !== undefined && input.length > maxLength) {
    throw new Error(
      `String "${input}" is longer than the allowed ${maxLength} characters`
    );
  }

  return [...input].map((c) => {
    const code = c.charCodeAt(0);
    if (code > 0x7f) {
      throw new Error(`Character "${c}" is not 7-bit ASCII`);
    }
    return code;
  });
};
