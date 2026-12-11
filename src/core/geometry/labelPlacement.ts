import { getCircleGeometry } from "./derivedGeometry";
import type {
  GeometryObject,
  GeometryObjectRecord,
  LabelPosition,
  Point2D,
  PointObject,
} from "./types";

/**
 * Label placement shared by the canvas renderer and the TikZ exporter.
 *
 * Angles are in degrees, measured counter-clockwise in world (math) coordinates,
 * which is the same convention TikZ uses for polar offsets such as `+(45:3mm)`.
 */

const FIXED_LABEL_ANGLES: Record<Exclude<LabelPosition, "auto">, number> = {
  right: 0,
  "above-right": 45,
  above: 90,
  "above-left": 135,
  left: 180,
  "below-left": 225,
  below: 270,
  "below-right": 315,
};

const DEFAULT_AUTO_ANGLE = 45;
const ANGLE_STEP = 15;

function normalizeDegrees(angle: number): number {
  const wrapped = angle % 360;

  return wrapped < 0 ? wrapped + 360 : wrapped;
}

function directionTo(from: Point2D, to: Point2D): number | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;

  if (Math.hypot(dx, dy) < 1e-9) {
    return null;
  }

  return normalizeDegrees((Math.atan2(dy, dx) * 180) / Math.PI);
}

function pointById(objects: GeometryObjectRecord, id: string | undefined): PointObject | null {
  if (!id) {
    return null;
  }

  const object = objects[id];

  return object?.type === "point" ? object : null;
}

/**
 * Directions (degrees) from `point` towards every visible object that touches it:
 * the other endpoint of segments/lines/rays/vectors, adjacent polygon vertices and
 * the centre of circles passing through the point. A label should avoid all of them.
 */
export function collectIncidentDirections(
  point: PointObject,
  objects: GeometryObjectRecord,
): number[] {
  const directions: number[] = [];
  const push = (target: Point2D | null) => {
    if (!target) {
      return;
    }

    const angle = directionTo(point, target);

    if (angle !== null) {
      directions.push(angle);
    }
  };

  Object.values(objects).forEach((object: GeometryObject) => {
    if (!object.visible || object.id === point.id) {
      return;
    }

    switch (object.type) {
      case "segment":
      case "vector": {
        if (object.startPointId === point.id) push(pointById(objects, object.endPointId));
        if (object.endPointId === point.id) push(pointById(objects, object.startPointId));
        break;
      }
      case "ray": {
        if (object.startPointId === point.id) push(pointById(objects, object.throughPointId));
        if (object.throughPointId === point.id) {
          const start = pointById(objects, object.startPointId);
          push(start);
          if (start) push({ x: 2 * point.x - start.x, y: 2 * point.y - start.y });
        }
        break;
      }
      case "line": {
        const other =
          object.pointAId === point.id
            ? pointById(objects, object.pointBId)
            : object.pointBId === point.id
              ? pointById(objects, object.pointAId)
              : null;

        if (other) {
          push(other);
          push({ x: 2 * point.x - other.x, y: 2 * point.y - other.y });
        }
        break;
      }
      case "polygon": {
        const index = object.pointIds.indexOf(point.id);

        if (index >= 0) {
          const count = object.pointIds.length;
          push(pointById(objects, object.pointIds[(index + count - 1) % count]));
          push(pointById(objects, object.pointIds[(index + 1) % count]));
        }
        break;
      }
      case "circle": {
        const geometry = getCircleGeometry(object, objects);

        if (geometry && Math.abs(Math.hypot(point.x - geometry.center.x, point.y - geometry.center.y) - geometry.radius) < 1e-6) {
          // The tangent directions are occupied by the circle itself; the centre side is "inside".
          const toCenter = directionTo(point, geometry.center);

          if (toCenter !== null) {
            directions.push(toCenter, normalizeDegrees(toCenter + 90), normalizeDegrees(toCenter - 90));
          }
        }
        break;
      }
      default:
        break;
    }
  });

  return directions;
}

function sceneCentroid(objects: GeometryObjectRecord, exclude: string): Point2D | null {
  let sumX = 0;
  let sumY = 0;
  let count = 0;

  Object.values(objects).forEach((object) => {
    if (object.type === "point" && object.visible && object.id !== exclude) {
      sumX += object.x;
      sumY += object.y;
      count += 1;
    }
  });

  return count > 0 ? { x: sumX / count, y: sumY / count } : null;
}

function bisectorOfLargestGap(directions: readonly number[]): number {
  const sorted = [...directions].sort((a, b) => a - b);
  let bestGap = -1;
  let bestAngle = DEFAULT_AUTO_ANGLE;

  sorted.forEach((angle, index) => {
    const next = index === sorted.length - 1 ? (sorted[0] ?? angle) + 360 : (sorted[index + 1] ?? angle);
    const gap = next - angle;

    if (gap > bestGap + 1e-9) {
      bestGap = gap;
      bestAngle = angle + gap / 2;
    }
  });

  return normalizeDegrees(bestAngle);
}

function snap(angle: number): number {
  return normalizeDegrees(Math.round(angle / ANGLE_STEP) * ANGLE_STEP);
}

/** Best label direction for a point, avoiding every object that touches it. */
export function computeAutoLabelAngle(point: PointObject, objects: GeometryObjectRecord): number {
  const directions = collectIncidentDirections(point, objects);

  if (directions.length === 0) {
    const centroid = sceneCentroid(objects, point.id);
    const away = centroid ? directionTo(centroid, point) : null;

    return away === null ? DEFAULT_AUTO_ANGLE : snap(away);
  }

  if (directions.length === 1) {
    return snap((directions[0] ?? 0) + 180);
  }

  return snap(bisectorOfLargestGap(directions));
}

/** Resolve a point's label direction (degrees, world coordinates). */
export function resolveLabelAngle(point: PointObject, objects: GeometryObjectRecord): number {
  const position = point.style.labelPosition;

  if (position === "auto" || !(position in FIXED_LABEL_ANGLES)) {
    return computeAutoLabelAngle(point, objects);
  }

  return FIXED_LABEL_ANGLES[position as Exclude<LabelPosition, "auto">];
}

/** TikZ placement keyword (`above left`, ...) for the eight compass directions. */
export function labelPositionToTikzAnchor(position: LabelPosition | string | undefined): string {
  switch (position) {
    case "above":
      return "above";
    case "below":
      return "below";
    case "left":
      return "left";
    case "right":
      return "right";
    case "above-left":
      return "above left";
    case "below-left":
      return "below left";
    case "below-right":
      return "below right";
    case "above-right":
      return "above right";
    default:
      return "above";
  }
}
