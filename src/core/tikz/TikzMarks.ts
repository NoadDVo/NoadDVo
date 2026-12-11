import type { Point2D, PointObject } from "../geometry";
import { formatNumber, formatPoint } from "./TikzFormatter";
import type { TikzExportContext } from "./TikzTypes";

/**
 * Standard geometric marks, written the way mathematical TikZ figures write them:
 *
 *   right angle       \pic[draw, angle radius=2.5mm] {right angle=A--H--B};
 *   angle arc         \pic[draw, angle radius=4mm] {angle=A--O--B};
 *   equal angles      the same number of arcs at the same radius
 *   equal segments    \path[tick1] (B) -- (M);   (tick1 = one stroke at the midpoint)
 *
 * Mark sizes are physical (mm) so they stay the same size when the figure is scaled.
 */

export const RIGHT_ANGLE_SIZE_MM = 2.5;
export const ANGLE_RADIUS_MM = 4;
/** The two halves of a bisected angle: arcs at different radii, as on the canvas. */
export const BISECTOR_INNER_MM = 3;
export const BISECTOR_OUTER_MM = 4;
const ARC_STEP_MM = 0.7;

function pointOf(id: string, context: TikzExportContext): PointObject | null {
  const object = context.scene.objects[id];

  return object?.type === "point" ? object : null;
}

function nameOf(id: string, context: TikzExportContext): string | null {
  return context.nameRegistry.getPointName(id);
}

function cross(o: Point2D, a: Point2D, b: Point2D): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function mm(value: number): string {
  return `${formatNumber(value, 1)}mm`;
}

function colorOption(color: string | undefined, context: TikzExportContext): string | null {
  if (!color || !context.options.preserveColors) {
    return null;
  }

  return context.colorRegistry.getColorName(color);
}

/** Right-angle square at `vertexId` between rays to `aId` and `bId`. */
export function emitRightAngle(
  context: TikzExportContext,
  aId: string,
  vertexId: string,
  bId: string,
  color?: string,
): void {
  const a = nameOf(aId, context);
  const v = nameOf(vertexId, context);
  const b = nameOf(bId, context);
  const pa = pointOf(aId, context);
  const pv = pointOf(vertexId, context);
  const pb = pointOf(bId, context);

  if (!pa || !pv || !pb) {
    return;
  }

  if (Math.hypot(pa.x - pv.x, pa.y - pv.y) < 1e-9 || Math.hypot(pb.x - pv.x, pb.y - pv.y) < 1e-9) {
    return;
  }

  const options = ["draw", colorOption(color, context), `angle radius=${mm(RIGHT_ANGLE_SIZE_MM)}`].filter(Boolean);

  if (a && v && b) {
    context.libraries.add("angles");
    context.scene.sections.marks.push(`\\pic[${options.join(", ")}] {right angle=${a}--${v}--${b}};`);
    return;
  }

  // Fallback for unnamed points: an explicit square in world units.
  const size = RIGHT_ANGLE_SIZE_MM / 10;
  const ua = { x: (pa.x - pv.x) / Math.hypot(pa.x - pv.x, pa.y - pv.y), y: (pa.y - pv.y) / Math.hypot(pa.x - pv.x, pa.y - pv.y) };
  const ub = { x: (pb.x - pv.x) / Math.hypot(pb.x - pv.x, pb.y - pv.y), y: (pb.y - pv.y) / Math.hypot(pb.x - pv.x, pb.y - pv.y) };
  const p1 = { x: pv.x + ua.x * size, y: pv.y + ua.y * size };
  const p2 = { x: p1.x + ub.x * size, y: p1.y + ub.y * size };
  const p3 = { x: pv.x + ub.x * size, y: pv.y + ub.y * size };
  const cp = 3;
  context.scene.sections.marks.push(
    `\\draw[thin${options[1] ? `, ${options[1]}` : ""}] ${formatPoint(p1, cp)} -- ${formatPoint(p2, cp)} -- ${formatPoint(p3, cp)};`,
  );
}

export type AngleMarkOptions = {
  readonly arcs?: number;
  readonly radiusMm?: number;
  readonly label?: string | null;
  readonly color?: string;
  readonly fill?: string | null;
  readonly fillOpacity?: number;
  /** false: label only (e.g. a named right angle already marked by its square). */
  readonly drawArc?: boolean;
  /** Radial strokes across the arc (1–3), the usual mark for the two equal halves of a bisected angle. */
  readonly ticks?: number;
};

/**
 * 1–3 short radial strokes across an arc of radius `radiusMm` centred on the
 * vertex, around the direction `midDeg`: \draw (A) ++(30:3.2mm) -- ++(30:1.6mm);
 */
function emitArcTicks(context: TikzExportContext, vertex: string, midDeg: number, radiusMm: number, count: number, color: string | null): void {
  const ticks = Math.max(1, Math.min(3, count));
  const stepDeg = (0.7 / radiusMm) * (180 / Math.PI); // ~0.7 mm apart along the arc
  const inner = mm(radiusMm - 0.8);
  const length = mm(1.6);
  const strokes: string[] = [];

  for (let index = 0; index < ticks; index += 1) {
    const angle = formatNumber(midDeg + (index - (ticks - 1) / 2) * stepDeg, 1);
    strokes.push(`${vertex} ++(${angle}:${inner}) -- ++(${angle}:${length})`);
  }

  context.scene.sections.marks.push(`\\draw${color ? `[${color}]` : ""} ${strokes.join(" ")};`);
}

function directionDeg(from: Point2D, to: Point2D): number {
  return (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
}

/**
 * Arc(s) marking the (non-reflex) angle a–vertex–b. `angle` pics always run
 * counter-clockwise from the first to the last point, so the points are ordered to
 * mark the interior angle (< 180°).
 */
export function emitAngleArcs(
  context: TikzExportContext,
  aId: string,
  vertexId: string,
  bId: string,
  markOptions: AngleMarkOptions = {},
): void {
  const pa = pointOf(aId, context);
  const pv = pointOf(vertexId, context);
  const pb = pointOf(bId, context);
  let a = nameOf(aId, context);
  const v = nameOf(vertexId, context);
  let b = nameOf(bId, context);

  if (!pa || !pv || !pb || !a || !v || !b) {
    return;
  }

  if (cross(pv, pa, pb) < 0) {
    [a, b] = [b, a];
  }

  const arcs = markOptions.drawArc === false ? 1 : Math.max(1, Math.min(3, markOptions.arcs ?? 1));
  const radius = markOptions.radiusMm ?? ANGLE_RADIUS_MM;
  const color = colorOption(markOptions.color, context);
  context.libraries.add("angles");

  for (let index = 0; index < arcs; index += 1) {
    const options: string[] = markOptions.drawArc === false ? [] : ["draw"];

    if (color && markOptions.drawArc !== false) {
      options.push(color);
    }

    if (index === 0 && markOptions.fill && markOptions.drawArc !== false) {
      options.push(`fill=${markOptions.fill}`);

      if (markOptions.fillOpacity !== undefined && markOptions.fillOpacity < 0.9) {
        options.push(`fill opacity=${formatNumber(markOptions.fillOpacity, 2)}`);
      }
    }

    options.push(`angle radius=${mm(radius + index * ARC_STEP_MM)}`);


    if (index === 0 && markOptions.label) {
      context.libraries.add("quotes");
      options.push(`"$${markOptions.label}$"`, "angle eccentricity=1.6");
    }

    context.scene.sections.marks.push(`\\pic[${options.join(", ")}] {angle=${a}--${v}--${b}};`);
  }

  if (markOptions.ticks && markOptions.drawArc !== false) {
    // Middle of the interior arc: the pic runs counter-clockwise from the first ray.
    const first = cross(pv, pa, pb) < 0 ? pb : pa;
    const last = first === pa ? pb : pa;
    let sweep = directionDeg(pv, last) - directionDeg(pv, first);
    while (sweep < 0) sweep += 360;
    while (sweep >= 360) sweep -= 360;
    emitArcTicks(context, `(${v})`, directionDeg(pv, first) + sweep / 2, radius, markOptions.ticks, color);
  }
}

const TICK_STYLES: Record<number, string> = {
  1: "\\draw (0,-2pt) -- (0,2pt);",
  2: "\\draw (-1pt,-2pt) -- (-1pt,2pt) (1pt,-2pt) -- (1pt,2pt);",
  3: "\\draw (-2pt,-2pt) -- (-2pt,2pt) (0,-2pt) -- (0,2pt) (2pt,-2pt) -- (2pt,2pt);",
};

type PointRef = string | Point2D;

function refText(ref: PointRef, context: TikzExportContext): string | null {
  if (typeof ref !== "string") {
    return formatPoint(ref, context.options.coordinatePrecision);
  }

  const name = context.nameRegistry.getPointName(ref);

  if (name) {
    return `(${name})`;
  }

  const point = pointOf(ref, context);

  return point ? formatPoint(point, context.options.coordinatePrecision) : null;
}

/** Equal-length marks (1–3 strokes) at the midpoint of the segment between two points. */
export function emitEqualTicks(context: TikzExportContext, from: PointRef, to: PointRef, count: number): void {
  const start = refText(from, context);
  const end = refText(to, context);

  if (!start || !end) {
    return;
  }

  const ticks = Math.max(1, Math.min(3, count));
  const styleName = `tick${ticks}`;
  context.libraries.add("decorations.markings");
  context.pictureStyles.set(
    styleName,
    `postaction=decorate, decoration={markings, mark=at position 0.5 with {${TICK_STYLES[ticks]}}}`,
  );
  context.scene.sections.marks.push(`\\path[${styleName}] ${start} -- ${end};`);
}

/** Right-angle square at a world position, given unit directions of its two legs. */
export function emitRightAngleAt(
  context: TikzExportContext,
  corner: Point2D,
  u: Point2D,
  v: Point2D,
  color?: string,
): void {
  const existing = Object.values(context.scene.objects).find(
    (object) => object.type === "point" && Math.hypot(object.x - corner.x, object.y - corner.y) < 1e-6 && context.nameRegistry.getPointName(object.id),
  );
  const size = RIGHT_ANGLE_SIZE_MM;
  const colorText = colorOption(color, context);
  const options = colorText ? `[${colorText}]` : "";
  const ux = formatNumber(u.x * size, 2);
  const uy = formatNumber(u.y * size, 2);
  const vx = formatNumber(v.x * size, 2);
  const vy = formatNumber(v.y * size, 2);
  const start = existing ? `(${context.nameRegistry.getPointName(existing.id)})` : formatPoint(corner, context.options.coordinatePrecision);

  // ++ moves are in mm so the square keeps its printed size under `scale`.
  context.scene.sections.marks.push(
    `\\draw${options} ${start} ++(${ux}mm,${uy}mm) -- ++(${vx}mm,${vy}mm) -- ++(${formatNumber(-u.x * size, 2)}mm,${formatNumber(-u.y * size, 2)}mm);`,
  );
}

/** Arc(s) at a vertex between two directions (degrees, counter-clockwise from start to end). */
export function emitArcsByDirections(
  context: TikzExportContext,
  vertexId: string,
  startDeg: number,
  endDeg: number,
  arcs: number,
  color?: string,
  ticks = 0,
  baseRadiusMm = ANGLE_RADIUS_MM,
): void {
  const vertex = refText(vertexId, context);

  if (!vertex) {
    return;
  }

  const colorText = colorOption(color, context);

  for (let index = 0; index < Math.max(1, Math.min(3, arcs)); index += 1) {
    const radius = mm(baseRadiusMm + index * ARC_STEP_MM);
    const options = colorText ? `[${colorText}]` : "";
    context.scene.sections.marks.push(
      `\\draw${options} ${vertex} ++(${formatNumber(startDeg, 1)}:${radius}) arc[start angle=${formatNumber(startDeg, 1)}, end angle=${formatNumber(endDeg, 1)}, radius=${radius}];`,
    );
  }

  if (ticks > 0) {
    emitArcTicks(context, vertex, (startDeg + endDeg) / 2, baseRadiusMm, ticks, colorText);
  }
}

/** 1-based creation order of `id` among objects matching `predicate` (for 1/2/3 tick marks). */
export function creationIndex(
  context: TikzExportContext,
  id: string,
  predicate: (object: { readonly id: string; readonly type: string; readonly createdAt: number } & Record<string, unknown>) => boolean,
): number {
  const matches = Object.values(context.scene.objects)
    .filter((object) => predicate(object as never))
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  const index = matches.findIndex((object) => object.id === id);

  return index === -1 ? 1 : index + 1;
}
