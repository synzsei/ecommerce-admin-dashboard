/** A number of things, such as "1,250". */
export const formatCount = (count: number) => count.toLocaleString("en-US");

/** How much a number of things changed by, such as "+3" or "-1,250". */
export const formatDifference = (difference: number) =>
  difference.toLocaleString("en-US", { signDisplay: "exceptZero" });
