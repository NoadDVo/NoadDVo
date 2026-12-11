import type { Point2D } from "../geometry";
import { formatNumber, formatPoint } from "./TikzFormatter";
import type { TikzExportContext } from "./TikzTypes";

/**
 * Parameter range [tMin, tMax] of the line P(t) = A + t(B - A) inside the figure
 * bounds (Liang–Barsky clipping). Always contains [0, 1] so both defining points
 * stay on the drawn part.
 */
export function clipLineParameters(a: Point2D, b: Point2D, bounds: TikzExportContext["scene"]["bounds"]): [number, number] | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;

  if (Math.hypot(dx, dy) < 1e-12) {
    return null;
  }

  let tMin = -Infinity;
  let tMax = Infinity;
  const clip = (p: number, q: number) => {
    if (Math.abs(p) < 1e-12) {
      return q >= 0;
    }

    const t = q / p;

    if (p < 0) {
      tMin = Math.max(tMin, t);
    } else {
      tMax = Math.min(tMax, t);
    }

    return true;
  };

  if (
    !clip(-dx, a.x - bounds.minX) ||
    !clip(dx, bounds.maxX - a.x) ||
    !clip(-dy, a.y - bounds.minY) ||
    !clip(dy, bounds.maxY - a.y)
  ) {
    return [0, 1];
  }

  return [Math.min(0, tMin), Math.max(1, tMax)];
}

/** `($(A)!t!(B)$)`, or simply `(A)` / `(B)` for t = 0 / 1. */
export function partwayExpression(nameA: string, nameB: string, t: number): string {
  const text = formatNumber(t, 2);

  if (text === "0") {
    return `(${nameA})`;
  }

  if (text === "1") {
    return `(${nameB})`;
  }

  return `($(${nameA})!${text}!(${nameB})$)`;
}

/**
 * Path text for an infinite line (`ray = false`) or a ray from A through B, clipped
 * to the figure. With named points the result keeps the construction readable:
 *   ($(A)!-0.4!(B)$) -- ($(A)!1.6!(B)$)
 */
export function linearPathText(
  context: TikzExportContext,
  a: Point2D,
  b: Point2D,
  nameA: string | null,
  nameB: string | null,
  ray: boolean,
): string | null {
  const range = clipLineParameters(a, b, context.scene.bounds);

  if (!range) {
    return null;
  }

  const tStart = ray ? 0 : range[0];
  const tEnd = range[1];

  if (nameA && nameB) {
    const start = partwayExpression(nameA, nameB, tStart);
    const end = partwayExpression(nameA, nameB, tEnd);

    if (start.startsWith("($") || end.startsWith("($")) {
      context.libraries.add("calc");
    }

    return `${start} -- ${end}`;
  }

  const at = (t: number) => ({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
  const precision = context.options.coordinatePrecision;

  return `${formatPoint(at(tStart), precision)} -- ${formatPoint(at(tEnd), precision)}`;
}
