import type { DashStyle } from "../geometry/types";

/** SVG dash pattern for a dash style (undefined = solid). */
export function dashArray(dash: DashStyle | undefined): string | undefined {
  switch (dash) {
    case "dashed":
      return "10 8";
    case "dotted":
      return "2 7";
    case "dashdot":
      return "10 5 2 5";
    case "densely-dashed":
      return "6 3";
    case "loosely-dashed":
      return "12 12";
    default:
      return undefined;
  }
}
