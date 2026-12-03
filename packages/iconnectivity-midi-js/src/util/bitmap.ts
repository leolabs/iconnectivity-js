/**
 * Creates a bitmap from a list of values.
 * Any truthy value is treated as a 1, the rest as 0.
 */
export const makeBitmap = (...values: Array<boolean | null | undefined>) => {
  let bitmap = 0;
  for (let i = 0; i < values.length; i++) {
    bitmap |= (values[i] ? 1 : 0) << (values.length - i - 1);
  }
  return bitmap;
};

/** Converts a bitmap back to an array of values */
export const bitmapToArray = (bitmap: number, maxLength = 8) => {
  const array = [];
  for (let i = maxLength - 1; i >= 0; i--) {
    array.push(!!(bitmap & (1 << i)));
  }
  return array;
};

/** Returns true if all bits of `flag` are set in `value`. */
export const hasFlag = (value: number, flag: number) => (value & flag) === flag;

/** Combines a list of bit flags into a single value. */
export const combineFlags = (...flags: number[]) =>
  flags.reduce((acc, flag) => acc | flag, 0);

/** Returns every flag of the given enum that is set in `value`. */
export const listFlags = <T extends number>(
  value: number,
  flags: Record<string, T | string>
): T[] =>
  Object.values(flags).filter(
    (flag): flag is T =>
      typeof flag === "number" && flag !== 0 && hasFlag(value, flag)
  );
