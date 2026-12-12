import type { Point2D, PointObject } from "../../geometry";
import { unicodeMathToTex } from "../TikzUnicode";
import { resolveLabelAngle } from "../../geometry/labelPlacement";
import { exactIfCurrent } from "../../geometry/exactNumber";
import { formatAngle, formatNumber, formatPoint } from "../TikzFormatter";
import { creationIndex, emitEqualTicks } from "../TikzMarks";
import type { TikzExportContext, TikzObjectExporter } from "../TikzTypes";

const MATCH_EPSILON = 1e-6;

type Candidate = {
  /** Coordinate expression, e.g. `($(A)!0.5!(B)$)`. */
  readonly expression: string;
  /** Where the expression evaluates to, used to verify it against the stored point. */
  readonly evaluates: Point2D;
  readonly needsCalc: boolean;
};

function pointOf(id: string | undefined, context: TikzExportContext): PointObject | null {
  if (!id) {
    return null;
  }

  const object = context.scene.objects[id];

  return object?.type === "point" ? object : null;
}

function nameOf(id: string | undefined, context: TikzExportContext): string | null {
  return id ? context.nameRegistry.getPointName(id) : null;
}

function lineEndpointIds(objectId: string, context: TikzExportContext): [string, string] | null {
  const object = context.scene.objects[objectId] as Record<string, unknown> | undefined;

  if (!object) {
    return null;
  }

  const a = (object.pointAId ?? object.startPointId) as string | undefined;
  const b = (object.pointBId ?? object.endPointId ?? object.throughPointId) as string | undefined;

  return a && b ? [a, b] : null;
}

function rotate(point: Point2D, center: Point2D, degrees: number, factor = 1): Point2D {
  const rad = (degrees * Math.PI) / 180;
  const dx = (point.x - center.x) * factor;
  const dy = (point.y - center.y) * factor;

  return {
    x: center.x + dx * Math.cos(rad) - dy * Math.sin(rad),
    y: center.y + dx * Math.sin(rad) + dy * Math.cos(rad),
  };
}

function signedAngle(center: Point2D, from: Point2D, to: Point2D): number {
  const a = Math.atan2(from.y - center.y, from.x - center.x);
  const b = Math.atan2(to.y - center.y, to.x - center.x);
  let delta = ((b - a) * 180) / Math.PI;

  while (delta <= -180) delta += 360;
  while (delta > 180) delta -= 360;

  return delta;
}

function project(point: Point2D, a: Point2D, b: Point2D): Point2D {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy);

  return { x: a.x + t * dx, y: a.y + t * dy };
}

function ratio(from: Point2D, to: Point2D, point: Point2D): number | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSq = dx * dx + dy * dy;

  if (lengthSq < 1e-18) {
    return null;
  }

  return ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSq;
}

/** Nice ratio text: 0.5, 1/3 style values rounded to 4 decimals. */
/** Ratio for `($(A)!t!(B)$)`: a simple fraction ("1/3") when exact, else 4 decimals. */
function ratioText(value: number): string {
  for (let q = 2; q <= 12; q += 1) {
    const p = Math.round(value * q);

    if (Math.abs(value - p / q) < 1e-9 && p % q !== 0) {
      const g = gcdInt(p, q);
      return `${p / g}/${q / g}`;
    }
  }

  return formatNumber(value, 4);
}

function gcdInt(a: number, b: number): number {
  return b === 0 ? Math.abs(a) : gcdInt(b, a % b);
}

/** Numeric value of a ratioText string (handles "1/3"). */
function ratioValue(text: string): number {
  const [p, q] = text.split("/");
  return q === undefined ? Number(p) : Number(p) / Number(q);
}

/**
 * Semantic coordinate for constructed points. Each candidate is checked against the
 * point's actual position, so a construction we misread can never move a point; we
 * then fall back to plain numbers.
 */
function constructionCandidate(point: PointObject, context: TikzExportContext): Candidate | null {
  const construction = point.construction;

  if (!construction) {
    return null;
  }

  switch (construction.type) {
    case "midpoint": {
      const a = pointOf(construction.pointAId, context);
      const b = pointOf(construction.pointBId, context);
      const na = nameOf(construction.pointAId, context);
      const nb = nameOf(construction.pointBId, context);

      return a && b && na && nb
        ? { evaluates: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, expression: `($(${na})!0.5!(${nb})$)`, needsCalc: true }
        : null;
    }
    case "projection-point":
    case "line-projection-point":
    case "special-line-projection": {
      let sourceId: string | undefined;
      let ends: [string, string] | null = null;

      if (construction.type === "projection-point") {
        sourceId = construction.pointId;
        ends = [construction.linePointAId, construction.linePointBId];
      } else if (construction.type === "line-projection-point") {
        sourceId = construction.pointId;
        ends = lineEndpointIds(construction.lineId, context);
      } else {
        sourceId = construction.vertexId;
        ends = lineEndpointIds(construction.segmentId, context);
      }

      const source = pointOf(sourceId, context);
      const a = pointOf(ends?.[0], context);
      const b = pointOf(ends?.[1], context);
      const ns = nameOf(sourceId, context);
      const na = nameOf(ends?.[0], context);
      const nb = nameOf(ends?.[1], context);

      return source && a && b && ns && na && nb
        ? { evaluates: project(source, a, b), expression: `($(${na})!(${ns})!(${nb})$)`, needsCalc: true }
        : null;
    }
    case "special-line-midpoint": {
      const ends = lineEndpointIds(construction.segmentId, context);
      const a = pointOf(ends?.[0], context);
      const b = pointOf(ends?.[1], context);
      const na = nameOf(ends?.[0], context);
      const nb = nameOf(ends?.[1], context);

      return a && b && na && nb
        ? { evaluates: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, expression: `($(${na})!0.5!(${nb})$)`, needsCalc: true }
        : null;
    }
    case "reflect-point-point": {
      const source = pointOf(construction.pointId, context);
      const center = pointOf(construction.centerPointId, context);
      const ns = nameOf(construction.pointId, context);
      const nc = nameOf(construction.centerPointId, context);

      return source && center && ns && nc
        ? { evaluates: { x: 2 * center.x - source.x, y: 2 * center.y - source.y }, expression: `($(${nc})!-1!(${ns})$)`, needsCalc: true }
        : null;
    }
    case "reflect-line-point": {
      const source = pointOf(construction.pointId, context);
      const ends = lineEndpointIds(construction.lineId, context);
      const a = pointOf(ends?.[0], context);
      const b = pointOf(ends?.[1], context);
      const ns = nameOf(construction.pointId, context);
      const na = nameOf(ends?.[0], context);
      const nb = nameOf(ends?.[1], context);

      if (!source || !a || !b || !ns || !na || !nb) {
        return null;
      }

      const foot = project(source, a, b);

      return {
        evaluates: { x: 2 * foot.x - source.x, y: 2 * foot.y - source.y },
        expression: `($(${ns})!2!($(${na})!(${ns})!(${nb})$)$)`,
        needsCalc: true,
      };
    }
    case "rotate-point":
    case "angle-given-size-point": {
      const sourceId = construction.type === "rotate-point" ? construction.pointId : construction.anchorPointId;
      const centerId = construction.type === "rotate-point" ? construction.centerPointId : construction.vertexPointId;
      const source = pointOf(sourceId, context);
      const center = pointOf(centerId, context);
      const ns = nameOf(sourceId, context);
      const nc = nameOf(centerId, context);

      if (!source || !center || !ns || !nc) {
        return null;
      }

      const sourceRadius = Math.hypot(source.x - center.x, source.y - center.y);
      const pointRadius = Math.hypot(point.x - center.x, point.y - center.y);

      if (sourceRadius < 1e-9) {
        return null;
      }

      // The rotation is read from the actual positions, so the sign convention of
      // the stored construction cannot produce a mirrored point.
      const angle = Number(formatAngle(signedAngle(center, source, point)));
      const factor = ratioValue(ratioText(pointRadius / sourceRadius));
      const factorText = factor === 1 ? "1" : ratioText(factor);

      return {
        evaluates: rotate(source, center, angle, factor),
        expression: `($(${nc})!${factorText}!${formatAngle(angle)}:(${ns})$)`,
        needsCalc: true,
      };
    }
    case "dilate-point": {
      const source = pointOf(construction.pointId, context);
      const center = pointOf(construction.centerPointId, context);
      const ns = nameOf(construction.pointId, context);
      const nc = nameOf(construction.centerPointId, context);
      const k = source && center ? ratio(center, source, point) : null;

      return source && center && ns && nc && k !== null
        ? {
            evaluates: { x: center.x + ratioValue(ratioText(k)) * (source.x - center.x), y: center.y + ratioValue(ratioText(k)) * (source.y - center.y) },
            expression: `($(${nc})!${ratioText(k)}!(${ns})$)`,
            needsCalc: true,
          }
        : null;
    }
    case "translate-vector-point": {
      const source = pointOf(construction.pointId, context);
      const vector = context.scene.objects[construction.vectorId];

      if (!source || vector?.type !== "vector") {
        return null;
      }

      const start = pointOf(vector.startPointId, context);
      const end = pointOf(vector.endPointId, context);
      const ns = nameOf(construction.pointId, context);
      const nStart = nameOf(vector.startPointId, context);
      const nEnd = nameOf(vector.endPointId, context);

      return source && start && end && ns && nStart && nEnd
        ? {
            evaluates: { x: source.x + end.x - start.x, y: source.y + end.y - start.y },
            expression: `($(${ns})+(${nEnd})-(${nStart})$)`,
            needsCalc: true,
          }
        : null;
    }
    case "point-by-distance": {
      const from = pointOf(construction.fromPointId, context);
      const to = pointOf(construction.toPointId, context);
      const nf = nameOf(construction.fromPointId, context);
      const nt = nameOf(construction.toPointId, context);
      const t = from && to ? ratio(from, to, point) : null;

      return from && to && nf && nt && t !== null
        ? {
            evaluates: { x: from.x + ratioValue(ratioText(t)) * (to.x - from.x), y: from.y + ratioValue(ratioText(t)) * (to.y - from.y) },
            expression: `($(${nf})!${ratioText(t)}!(${nt})$)`,
            needsCalc: true,
          }
        : null;
    }
    case "centroid-point": {
      const a = pointOf(construction.pointAId, context);
      const b = pointOf(construction.pointBId, context);
      const c = pointOf(construction.pointCId, context);
      const na = nameOf(construction.pointAId, context);
      const nb = nameOf(construction.pointBId, context);
      const nc = nameOf(construction.pointCId, context);

      // G lies on the median from A, two thirds of the way to the midpoint of BC.
      return a && b && c && na && nb && nc
        ? {
            evaluates: { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 },
            expression: `($(${na})!2/3!($(${nb})!0.5!(${nc})$)$)`,
            needsCalc: true,
          }
        : null;
    }
    default:
      return null;
  }
}

/** `(x,y)` using exact values where the user typed them: `({sqrt(3)},1)`. */
function literalCoordinate(point: PointObject, context: TikzExportContext): string {
  const precision = context.options.coordinatePrecision;
  const exactX = exactIfCurrent(point.exactX, point.x);
  const exactY = exactIfCurrent(point.exactY, point.y);

  if (!exactX && !exactY) {
    return formatPoint(point, precision);
  }

  const x = exactX ? `{${exactX}}` : formatNumber(point.x, precision);
  const y = exactY ? `{${exactY}}` : formatNumber(point.y, precision);

  return `(${x},${y})`;
}

function coordinateExpression(point: PointObject, context: TikzExportContext): string {
  const literal = literalCoordinate(point, context);
  const candidate = constructionCandidate(point, context);

  if (!candidate) {
    return literal;
  }

  const error = Math.hypot(candidate.evaluates.x - point.x, candidate.evaluates.y - point.y);
  const tolerance = Math.max(MATCH_EPSILON, 10 ** -context.options.coordinatePrecision / 2);

  if (error > tolerance) {
    return literal;
  }

  if (candidate.needsCalc) {
    context.libraries.add("calc");
  }

  return candidate.expression;
}

/** Point label: user text in math mode. `$...$` delimiters typed by the user are removed. */
export function mathLabel(content: string): string {
  const trimmed = content.trim();

  return trimmed.startsWith("$") && trimmed.endsWith("$") && trimmed.length > 1 ? trimmed.slice(1, -1) : unicodeMathToTex(trimmed);
}

function dotStyle(point: PointObject, context: TikzExportContext): string {
  const color = context.options.preserveColors ? context.colorRegistry.getColorName(point.style.stroke) : null;
  const isDerivedDefault = point.pointKind === "derived" && point.style.fill === "transparent";
  const effectiveFillOpacity = point.style.fill === "transparent" ? 1 : point.style.fillOpacity;
  const hollow = isDerivedDefault || effectiveFillOpacity < 0.5;

  if (!context.options.preserveStyle) {
    return "";
  }

  if (hollow) {
    return color ? `draw=${color}, fill=white` : "fill=white";
  }

  return color ?? "";
}

export const PointExporter: TikzObjectExporter<PointObject> = {
  exportObject: (object, context) => {
    const name =
      context.nameRegistry.getPointName(object.id) ??
      context.nameRegistry.registerPoint(object, context.scene.points.indexOf(object), context.options.usePointNames);

    let expression = coordinateExpression(object, context);

    // Point bound to a slider: keep the parameter editable in the TikZ source.
    if (object.construction?.type === "point-on-object" && object.construction.bindSliderId) {
      const slider = context.scene.objects[object.construction.bindSliderId];
      const parent = context.scene.objects[object.construction.objectId];

      if (slider?.type === "slider" && parent && (parent.type === "segment" || parent.type === "line" || parent.type === "ray")) {
        const ends = lineEndpointIds(parent.id, context);
        const na = nameOf(ends?.[0], context);
        const nb = nameOf(ends?.[1], context);

        if (na && nb) {
          const macro = `\\t${name}`;
          context.scene.sections.coordinates.push(`\\pgfmathsetmacro{${macro}}{${formatNumber(slider.value, 4)}}`);
          context.libraries.add("calc");
          expression = `($(${na})!${macro}!(${nb})$)`;
        }
      }
    }

    context.scene.sections.coordinates.push(`\\coordinate (${name}) at ${expression};`);

    const isVisible = context.scene.points.some((point) => point.id === object.id);

    if (!isVisible) {
      return;
    }

    const showDot = context.options.exportPoints;
    const showLabel = context.options.exportLabels && object.style.labelVisible && Boolean(object.name);

    if (showDot || showLabel) {
      context.pointMarks.push({
        dot: showDot ? dotStyle(object, context) : null,
        label: showLabel && object.name ? mathLabel(object.name) : null,
        labelAngle: resolveLabelAngle(object, context.scene.objects),
        name,
      });
    }

    if (object.showEqualityTicks && object.construction?.type === "midpoint") {
      const count = creationIndex(
        context,
        object.id,
        (candidate) =>
          candidate.type === "point" &&
          (candidate as unknown as PointObject).construction?.type === "midpoint" &&
          Boolean((candidate as unknown as PointObject).showEqualityTicks),
      );

      emitEqualTicks(context, object.construction.pointAId, object.id, count);
      emitEqualTicks(context, object.id, object.construction.pointBId, count);
    }
  },
  objectType: "point",
};
