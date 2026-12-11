import type { PointObject, SegmentObject } from "../../geometry";
import { formatPoint, getTikzPointReference, hasArrows, strokeOptions } from "../TikzFormatter";
import { exportPathLabel } from "../TikzPathLabel";
import { BISECTOR_INNER_MM, BISECTOR_OUTER_MM } from "../TikzMarks";
import { creationIndex, emitAngleArcs, emitEqualTicks, emitRightAngle } from "../TikzMarks";
import type { TikzExportContext, TikzObjectExporter } from "../TikzTypes";

function pointOf(id: string | undefined, context: TikzExportContext): PointObject | null {
  if (!id) {
    return null;
  }

  const object = context.scene.objects[id];

  return object?.type === "point" ? object : null;
}

function endpointsOf(objectId: string | undefined, context: TikzExportContext): [string, string] | null {
  if (!objectId) {
    return null;
  }

  const object = context.scene.objects[objectId] as Record<string, unknown> | undefined;

  if (!object) {
    return null;
  }

  const a = (object.pointAId ?? object.startPointId) as string | undefined;
  const b = (object.pointBId ?? object.endPointId ?? object.throughPointId ?? object.directionPointId) as string | undefined;

  return a && b ? [a, b] : null;
}

function sameSpecialKindIndex(segment: SegmentObject, context: TikzExportContext): number {
  return creationIndex(
    context,
    segment.id,
    (candidate) => candidate.type === "segment" && (candidate as unknown as SegmentObject).specialLineKind === segment.specialLineKind,
  );
}

const PROJECTION_KINDS = new Set(["special-line-projection", "line-projection-point", "perpendicular-intersection-point"]);

/** Altitude: right-angle mark at the foot, between the altitude and the base. */
function exportAltitudeMarks(segment: SegmentObject, context: TikzExportContext): void {
  const start = pointOf(segment.startPointId, context);
  const end = pointOf(segment.endPointId, context);
  const startIsFoot = Boolean(start?.construction && PROJECTION_KINDS.has(start.construction.type));
  const foot = startIsFoot ? start : end;
  const vertexId = startIsFoot ? segment.endPointId : segment.startPointId;
  const construction = foot?.construction as Record<string, unknown> | undefined;

  if (!foot || !construction) {
    return;
  }

  const baseObjectId = (construction.segmentId ?? construction.lineId ?? construction.parentLineId) as string | undefined;
  const base = endpointsOf(baseObjectId, context);

  if (!base) {
    return;
  }

  // The right angle sits where the altitude meets the base line.
  const atVertex = construction.type === "perpendicular-intersection-point";
  const cornerId = atVertex ? vertexId : foot.id;
  const offLineId = atVertex ? foot.id : vertexId;
  const corner = pointOf(cornerId, context);
  const baseId = base.find((id) => {
    const point = pointOf(id, context);

    return point && corner && Math.hypot(point.x - corner.x, point.y - corner.y) > 1e-6;
  });

  if (baseId) {
    emitRightAngle(context, offLineId, cornerId, baseId, segment.style.stroke);
  }
}

/** Median: equal-length marks on both halves of the opposite side. */
function exportMedianMarks(segment: SegmentObject, context: TikzExportContext): void {
  const midpoint = pointOf(segment.endPointId, context);
  const construction = midpoint?.construction;

  if (!midpoint || construction?.type !== "special-line-midpoint") {
    return;
  }

  const side = endpointsOf(construction.segmentId, context);

  if (!side) {
    return;
  }

  const count = sameSpecialKindIndex(segment, context);
  emitEqualTicks(context, side[0], midpoint.id, count);
  emitEqualTicks(context, midpoint.id, side[1], count);
}

/** Angle bisector: the two half-angles get the same number of arcs at the same radius. */
function exportBisectorMarks(segment: SegmentObject, context: TikzExportContext): void {
  const endpoint = pointOf(segment.endPointId, context);
  const construction = endpoint?.construction;
  let sideA: string | undefined;
  let sideC: string | undefined;

  if (construction?.type === "special-line-bisector") {
    const side = endpointsOf(construction.segmentId, context);
    sideA = side?.[0];
    sideC = side?.[1];
  } else if (construction?.type === "angle-bisector-endpoint") {
    sideA = construction.pointAId;
    sideC = construction.pointCId;
  }

  if (!endpoint || !sideA || !sideC) {
    return;
  }

  // Same mark as on the canvas: one arc on each half, with 1–3 strokes across it.
  const ticks = Math.min(3, sameSpecialKindIndex(segment, context));
  // Two radii (3 mm, 4 mm) like the canvas, the strokes on each arc.
  emitAngleArcs(context, sideA, segment.startPointId, endpoint.id, { arcs: 1, color: segment.style.stroke, radiusMm: BISECTOR_INNER_MM, ticks });
  emitAngleArcs(context, endpoint.id, segment.startPointId, sideC, { arcs: 1, color: segment.style.stroke, radiusMm: BISECTOR_OUTER_MM, ticks });
}

/** Perpendicular bisector: right angle at the midpoint and equal marks on both halves. */
function exportPerpendicularBisectorMarks(segment: SegmentObject, context: TikzExportContext): void {
  const midpoint = pointOf(segment.startPointId, context);

  if (!midpoint || midpoint.construction?.type !== "midpoint") {
    return;
  }

  const { pointAId, pointBId } = midpoint.construction;
  const count = sameSpecialKindIndex(segment, context);
  emitRightAngle(context, segment.endPointId, midpoint.id, pointAId, segment.style.stroke);
  emitEqualTicks(context, pointAId, midpoint.id, count);
  emitEqualTicks(context, midpoint.id, pointBId, count);
}

export const SegmentExporter: TikzObjectExporter<SegmentObject> = {
  exportObject: (object, context) => {
    const startName = getTikzPointReference(object.startPointId, context);
    const endName = getTikzPointReference(object.endPointId, context);

    if (!startName || !endName) {
      context.warnings.push({
        code: "TIKZ_INVALID_SEGMENT",
        message: "Segment could not be exported because one or both endpoints are unavailable.",
        objectId: object.id,
      });
      return;
    }

    const style = strokeOptions(object.style, context).join(", ");
    const startNamed = context.nameRegistry.getPointName(object.startPointId);
    const endNamed = context.nameRegistry.getPointName(object.endPointId);

    if (startNamed && endNamed && !hasArrows(object.style)) {
      context.edges.push({ from: startNamed, order: context.edges.length, style, to: endNamed });
    } else {
      // Segments with arrow tips are drawn on their own (a merged polyline would put tips only at its ends).
      const start = startNamed ? `(${startNamed})` : formatPoint(pointOf(object.startPointId, context)!, context.options.coordinatePrecision);
      const end = endNamed ? `(${endNamed})` : formatPoint(pointOf(object.endPointId, context)!, context.options.coordinatePrecision);
      context.scene.sections.shapes.push(`\\draw${style ? `[${style}]` : ""} ${start} -- ${end};`);
    }

    exportPathLabel(object.pathLabel, object.startPointId, object.endPointId, context);

    if (object.equalMark) {
      emitEqualTicks(context, object.startPointId, object.endPointId, object.equalMark);
    }

    switch (object.specialLineKind) {
      case "altitude":
        exportAltitudeMarks(object, context);
        break;
      case "median":
        exportMedianMarks(object, context);
        break;
      case "angle-bisector":
        exportBisectorMarks(object, context);
        break;
      case "perpendicular-bisector-3step":
        exportPerpendicularBisectorMarks(object, context);
        break;
      default:
        break;
    }
  },
  objectType: "segment",
};
