import type { LineObject, Point2D, PointObject } from "../../geometry";
import { intersectLinearObjects } from "../../geometry/constructions/ConstructionAlgorithms";
import { midpoint, normalize, vectorFromPoints } from "../../geometry/math";
import { formatPoint, strokeOptions } from "../TikzFormatter";
import { linearPathText, partwayExpression } from "../TikzLinear";
import { getBoundedLineEndpoints } from "../../geometry/derivedGeometry";
import { creationIndex, emitArcsByDirections, emitEqualTicks, emitRightAngle, emitRightAngleAt } from "../TikzMarks";
import { BISECTOR_INNER_MM, BISECTOR_OUTER_MM } from "../TikzMarks";
import type { TikzExportContext, TikzObjectExporter } from "../TikzTypes";
import { exportPathLabel } from "../TikzPathLabel";

function getPoint(objectId: string | undefined, context: TikzExportContext): PointObject | null {
  if (!objectId) {
    return null;
  }

  const object = context.scene.objects[objectId];

  return object?.type === "point" ? object : null;
}

function lineKindIndex(line: LineObject, context: TikzExportContext): number {
  return creationIndex(
    context,
    line.id,
    (candidate) => candidate.type === "line" && (candidate as unknown as LineObject).lineKind === line.lineKind,
  );
}

function directionDeg(from: Point2D, to: Point2D): number {
  return (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
}

function normalizeDelta(delta: number): number {
  let value = delta;

  while (value <= -180) value += 360;
  while (value > 180) value -= 360;

  return value;
}

/**
 * Equal half-angle arcs for a bisector from `vertex` through `onBisector`, between
 * sides towards `sideA` and `sideC`. Same radius and same arc count on both halves.
 */
function emitBisectorArcs(
  context: TikzExportContext,
  vertexId: string,
  sideAId: string,
  onBisector: Point2D,
  sideCId: string,
  arcs: number,
  color: string,
): void {
  const vertex = getPoint(vertexId, context);
  const sideA = getPoint(sideAId, context);
  const sideC = getPoint(sideCId, context);

  if (!vertex || !sideA || !sideC) {
    return;
  }

  const a = directionDeg(vertex, sideA);
  const c = directionDeg(vertex, sideC);
  let half = normalizeDelta(c - a) / 2;
  let bisector = a + half;
  const towardsLine = directionDeg(vertex, onBisector);

  // Use the interior bisector even if the line's second point lies on the other side.
  if (Math.abs(normalizeDelta(towardsLine - bisector)) > 90) {
    bisector = towardsLine + 180;
  }

  half = Math.abs(half);
  // Same mark as on the canvas: one arc per half with 1–3 strokes across it.
  const ticks = Math.min(3, arcs);
  emitArcsByDirections(context, vertexId, bisector - half, bisector, 1, color, ticks, BISECTOR_INNER_MM);
  emitArcsByDirections(context, vertexId, bisector, bisector + half, 1, color, ticks, BISECTOR_OUTER_MM);
}

function exportMarks(object: LineObject, context: TikzExportContext, pointA: PointObject, pointB: PointObject): void {
  const color = object.style.stroke;
  const index = lineKindIndex(object, context);

  if (object.lineKind === "angle-bisector-4step") {
    const construction = pointB.construction;

    if (construction?.type === "angle-bisector-endpoint") {
      emitBisectorArcs(context, object.pointAId, construction.pointAId, pointB, construction.pointCId, index, color);
    }
    return;
  }

  if (object.lineKind === "angle-bisector" && object.vertexPointId && object.anglePointAId && object.anglePointBId) {
    const other = object.pointAId === object.vertexPointId ? pointB : pointA;
    emitBisectorArcs(context, object.vertexPointId, object.anglePointAId, other, object.anglePointBId, index, color);
    return;
  }

  if (object.lineKind === "perpendicular-bisector-3step" && pointA.construction?.type === "midpoint") {
    const { pointAId, pointBId } = pointA.construction;
    emitRightAngle(context, object.pointBId, object.pointAId, pointAId, color);
    emitEqualTicks(context, pointAId, object.pointAId, index);
    emitEqualTicks(context, object.pointAId, pointBId, index);
    return;
  }

  if (object.lineKind === "perpendicular-bisector" && object.sourceSegmentAId && object.sourceSegmentBId) {
    const segA = getPoint(object.sourceSegmentAId, context);
    const segB = getPoint(object.sourceSegmentBId, context);

    if (segA && segB) {
      const mid = midpoint(segA, segB);
      emitRightAngleAt(context, mid, normalize(vectorFromPoints(mid, segA)), normalize(vectorFromPoints(pointA, pointB)), color);
      emitEqualTicks(context, object.sourceSegmentAId, mid, index);
      emitEqualTicks(context, mid, object.sourceSegmentBId, index);
    }
    return;
  }

  if (object.lineKind === "perpendicular" && object.sourceLineId) {
    const source = context.scene.objects[object.sourceLineId];

    if (source && (source.type === "line" || source.type === "segment" || source.type === "ray")) {
      const foot = intersectLinearObjects(object, source as never, context.scene.objects)[0] as Point2D | undefined;
      const record = source as unknown as Record<string, string | undefined>;
      const sourceA = getPoint(record.pointAId ?? record.startPointId, context);
      const sourceB = getPoint(record.pointBId ?? record.endPointId ?? record.throughPointId, context);

      if (foot && sourceA && sourceB) {
        const along = Math.hypot(sourceA.x - foot.x, sourceA.y - foot.y) > 1e-6 ? sourceA : sourceB;
        const offLine = Math.hypot(pointA.x - foot.x, pointA.y - foot.y) > 1e-6 ? pointA : pointB;
        const footPoint = Object.values(context.scene.objects).find(
          (candidate) => candidate.type === "point" && Math.hypot(candidate.x - foot.x, candidate.y - foot.y) < 1e-6,
        );

        if (footPoint && context.nameRegistry.getPointName(footPoint.id)) {
          emitRightAngle(context, offLine.id, footPoint.id, along.id, color);
        } else {
          emitRightAngleAt(context, foot, normalize(vectorFromPoints(foot, along)), normalize(vectorFromPoints(foot, offLine)), color);
        }
      }
    }
  }
}

export const LineExporter: TikzObjectExporter<LineObject> = {
  exportObject: (object, context) => {
    const pointA = getPoint(object.pointAId, context);
    const pointB = getPoint(object.pointBId, context);

    if (!pointA || !pointB) {
      context.warnings.push({
        code: "TIKZ_INVALID_LINE",
        message: "Không xuất được đường thẳng: thiếu điểm xác định.",
        objectId: object.id,
      });
      return;
    }

    const options = strokeOptions(object.style, context);
    const optionText = options.length ? `[${options.join(", ")}]` : "";
    const nameA = context.nameRegistry.getPointName(pointA.id);
    const nameB = context.nameRegistry.getPointName(pointB.id);
    const isHalfLine = object.lineKind === "angle-bisector-4step" || object.lineKind === "perpendicular-bisector-3step";

    // A perpendicular through a point: the same finite extent as on the canvas (both sides of the
    // point and of the foot), not clipped to the whole picture.
    const bounded = pointB.construction?.type === "perpendicular-line-point" ? getBoundedLineEndpoints(object, context.scene.objects) : null;
    const length2 = (pointB.x - pointA.x) ** 2 + (pointB.y - pointA.y) ** 2;

    if (bounded && length2 > 1e-12) {
      const along = (end: Point2D) => ((end.x - pointA.x) * (pointB.x - pointA.x) + (end.y - pointA.y) * (pointB.y - pointA.y)) / length2;
      const [startPoint, endPoint] = bounded;
      const precision = context.options.coordinatePrecision;
      const start = nameA && nameB ? partwayExpression(nameA, nameB, along(startPoint)) : formatPoint(startPoint, precision);
      const end = nameA && nameB ? partwayExpression(nameA, nameB, along(endPoint)) : formatPoint(endPoint, precision);
      if (start.startsWith("($") || end.startsWith("($")) context.libraries.add("calc");
      context.scene.sections.shapes.push(`\\draw${optionText} ${start} -- ${end};`);
    } else if (isHalfLine) {
      // These constructions draw a finite part of the line from the vertex/midpoint.
      const start = nameA ? `(${nameA})` : formatPoint(pointA, context.options.coordinatePrecision);
      const end = nameB ? `(${nameB})` : formatPoint(pointB, context.options.coordinatePrecision);
      context.scene.sections.shapes.push(`\\draw${optionText} ${start} -- ${end};`);
    } else {
      const path = linearPathText(context, pointA, pointB, nameA, nameB, false);

      if (!path) {
        context.warnings.push({
          code: "TIKZ_INVALID_LINE",
          message: "Không xuất được đường thẳng: độ dài bằng 0.",
          objectId: object.id,
        });
        return;
      }

      context.scene.sections.shapes.push(`\\draw${optionText} ${path};`);
    }

    exportMarks(object, context, pointA, pointB);

    exportPathLabel(object.pathLabel, object.pointAId, object.pointBId, context);
  },
  objectType: "line",
};
