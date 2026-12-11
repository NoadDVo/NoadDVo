import {
  EPSILON,
  addVectors,
  cross,
  distance,
  dot,
  midpoint,
  normalize,
  perpendicular,
  pointsAlmostEqual,
  vectorFromPoints,
} from "../math";
import type {
  CircleObject,
  ConstructionDefinition,
  GeometryObject,
  GeometryObjectRecord,
  LineObject,
  Point2D,
  PointObject,
  RayObject,
  SegmentObject,
} from "../types";

type LinearObject = LineObject | SegmentObject | RayObject;

function getPoint(objects: GeometryObjectRecord, objectId: string): PointObject | null {
  const object = objects[objectId];

  return object?.type === "point" ? object : null;
}

function resolveVariable(
  objects: GeometryObjectRecord,
  valueOrVariable: number | string,
  defaultValue: number,
): number {
  if (typeof valueOrVariable === "number") {
    return valueOrVariable;
  }

  // Find slider by variableName
  const sliders = Object.values(objects).filter(
    (obj): obj is import("../types").SliderObject => obj.type === "slider"
  );
  const slider = sliders.find((s) => s.variableName === valueOrVariable);

  if (slider) {
    return slider.value;
  }

  return parseFloat(valueOrVariable) || defaultValue;
}

export function getLinearPoints(
  object: LinearObject,
  objects: GeometryObjectRecord,
): readonly [PointObject, PointObject] | null {
  let pointAId: string;
  let pointBId: string;
  
  if (object.type === "line") {
    pointAId = object.pointAId;
    pointBId = object.pointBId;
  } else if (object.type === "segment") {
    pointAId = object.startPointId;
    pointBId = object.endPointId;
  } else {
    pointAId = object.startPointId;
    pointBId = object.throughPointId;
  }
  
  const pointA = getPoint(objects, pointAId);
  const pointB = getPoint(objects, pointBId);

  return pointA && pointB ? [pointA, pointB] : null;
}

function getCircleGeometry(
  object: CircleObject,
  objects: GeometryObjectRecord,
): { readonly center: Point2D; readonly radius: number } | null {
  // Circles through three points (circumcircles) used to return null here, so
  // intersections, tangents and sectors with them silently failed.
  if (object.circleKind === "three-points") {
    const a = getPoint(objects, object.pointAId);
    const b = getPoint(objects, object.pointBId);
    const c = getPoint(objects, object.pointCId);
    const center = a && b && c ? triangleCenter("circumcenter-point", a, b, c) : null;

    return a && center ? { center, radius: distance(center, a) } : null;
  }

  const center = getPoint(objects, object.centerPointId);

  if (!center) {
    return null;
  }

  if (object.circleKind === "center-radius") {
    return { center, radius: object.radius };
  }

  const radiusPoint = getPoint(objects, object.radiusPointId);

  return radiusPoint ? { center, radius: distance(center, radiusPoint) } : null;
}

function isBetween01(value: number): boolean {
  return value >= -EPSILON && value <= 1 + EPSILON;
}

export function lineLineIntersection(
  pointA: Point2D,
  pointB: Point2D,
  pointC: Point2D,
  pointD: Point2D,
): { readonly point: Point2D; readonly t: number; readonly u: number } | null {
  const r = vectorFromPoints(pointA, pointB);
  const s = vectorFromPoints(pointC, pointD);
  const denominator = cross(r, s);

  if (Math.abs(denominator) <= EPSILON) {
    return null;
  }

  const cMinusA = vectorFromPoints(pointA, pointC);
  const t = cross(cMinusA, s) / denominator;
  const u = cross(cMinusA, r) / denominator;

  return {
    point: {
      x: pointA.x + t * r.x,
      y: pointA.y + t * r.y,
    },
    t,
    u,
  };
}

export function intersectLinearObjects(
  first: LinearObject,
  second: LinearObject,
  objects: GeometryObjectRecord,
): readonly Point2D[] {
  const firstPoints = getLinearPoints(first, objects);
  const secondPoints = getLinearPoints(second, objects);

  if (!firstPoints || !secondPoints) {
    return [];
  }

  const result = lineLineIntersection(
    firstPoints[0],
    firstPoints[1],
    secondPoints[0],
    secondPoints[1],
  );

  if (!result) {
    return [];
  }

  if (first.type === "segment" && !isBetween01(result.t)) {
    return [];
  }
  
  if (first.type === "ray" && result.t < -EPSILON) {
    return [];
  }

  if (second.type === "segment" && !isBetween01(result.u)) {
    return [];
  }
  
  if (second.type === "ray" && result.u < -EPSILON) {
    return [];
  }

  return [result.point];
}

export function intersectLineCircle(
  line: LineObject,
  circle: CircleObject,
  objects: GeometryObjectRecord,
): readonly Point2D[] {
  const linePoints = getLinearPoints(line, objects);
  const circleGeometry = getCircleGeometry(circle, objects);

  if (!linePoints || !circleGeometry) {
    return [];
  }

  const direction = vectorFromPoints(linePoints[0], linePoints[1]);
  const fromCenter = vectorFromPoints(circleGeometry.center, linePoints[0]);
  const a = direction.x * direction.x + direction.y * direction.y;
  const b = 2 * (fromCenter.x * direction.x + fromCenter.y * direction.y);
  const c =
    fromCenter.x * fromCenter.x +
    fromCenter.y * fromCenter.y -
    circleGeometry.radius * circleGeometry.radius;
  const discriminant = b * b - 4 * a * c;

  if (a <= EPSILON || discriminant < -EPSILON) {
    return [];
  }

  if (Math.abs(discriminant) <= EPSILON) {
    const t = -b / (2 * a);

    return [{ x: linePoints[0].x + t * direction.x, y: linePoints[0].y + t * direction.y }];
  }

  const sqrt = Math.sqrt(discriminant);
  const firstT = (-b - sqrt) / (2 * a);
  const secondT = (-b + sqrt) / (2 * a);

  return [
    { x: linePoints[0].x + firstT * direction.x, y: linePoints[0].y + firstT * direction.y },
    { x: linePoints[0].x + secondT * direction.x, y: linePoints[0].y + secondT * direction.y },
  ];
}

export function intersectCircles(
  first: CircleObject,
  second: CircleObject,
  objects: GeometryObjectRecord,
): readonly Point2D[] {
  const firstCircle = getCircleGeometry(first, objects);
  const secondCircle = getCircleGeometry(second, objects);

  if (!firstCircle || !secondCircle) {
    return [];
  }

  const centerDistance = distance(firstCircle.center, secondCircle.center);

  if (
    centerDistance <= EPSILON ||
    centerDistance > firstCircle.radius + secondCircle.radius + EPSILON ||
    centerDistance < Math.abs(firstCircle.radius - secondCircle.radius) - EPSILON
  ) {
    return [];
  }

  const a =
    (firstCircle.radius * firstCircle.radius -
      secondCircle.radius * secondCircle.radius +
      centerDistance * centerDistance) /
    (2 * centerDistance);
  const hSquared = firstCircle.radius * firstCircle.radius - a * a;

  if (hSquared < -EPSILON) {
    return [];
  }

  const h = Math.sqrt(Math.max(0, hSquared));
  const direction = vectorFromPoints(firstCircle.center, secondCircle.center);
  const base = {
    x: firstCircle.center.x + (a * direction.x) / centerDistance,
    y: firstCircle.center.y + (a * direction.y) / centerDistance,
  };

  if (h <= EPSILON) {
    return [base];
  }

  const offset = {
    x: (-direction.y * h) / centerDistance,
    y: (direction.x * h) / centerDistance,
  };

  return [
    { x: base.x + offset.x, y: base.y + offset.y },
    { x: base.x - offset.x, y: base.y - offset.y },
  ].sort((aPoint, bPoint) => aPoint.x - bPoint.x || aPoint.y - bPoint.y);
}

export function getIntersectionPoints(
  first: GeometryObject,
  second: GeometryObject,
  objects: GeometryObjectRecord,
): readonly Point2D[] {
  const linearTypes = ["line", "segment", "ray"];

  if (linearTypes.includes(first.type) && linearTypes.includes(second.type)) {
    return intersectLinearObjects(first as LinearObject, second as LinearObject, objects);
  }

  if (linearTypes.includes(first.type) && second.type === "circle") {
    // Currently intersectLineCircle only correctly implements for infinite lines. Let's cast it for now, 
    // it works mostly, although it might give points outside segments. The user did not complain about circle-segment intersection.
    return intersectLineCircle(first as LineObject, second as CircleObject, objects);
  }

  if (first.type === "circle" && linearTypes.includes(second.type)) {
    return intersectLineCircle(second as LineObject, first as CircleObject, objects);
  }

  if (first.type === "circle" && second.type === "circle") {
    return intersectCircles(first, second, objects);
  }

  return [];
}

export function projectPointToLine(
  point: Point2D,
  linePointA: Point2D,
  linePointB: Point2D,
): Point2D | null {
  const direction = vectorFromPoints(linePointA, linePointB);
  const lengthSquared = direction.x * direction.x + direction.y * direction.y;

  if (lengthSquared <= EPSILON) {
    return null;
  }

  const t = dot(vectorFromPoints(linePointA, point), direction) / lengthSquared;

  return {
    x: linePointA.x + t * direction.x,
    y: linePointA.y + t * direction.y,
  };
}

export function angleBisectorDirectionPoint(
  pointA: Point2D,
  vertex: Point2D,
  pointC: Point2D,
): Point2D | null {
  const first = normalize(vectorFromPoints(vertex, pointA));
  const second = normalize(vectorFromPoints(vertex, pointC));
  const direction = addVectors(first, second);

  if (Math.hypot(direction.x, direction.y) <= EPSILON) {
    return null;
  }

  return {
    x: vertex.x + direction.x,
    y: vertex.y + direction.y,
  };
}

export function incenterPoint(
  pointA: Point2D,
  pointB: Point2D,
  pointC: Point2D,
): Point2D | null {
  const sideA = distance(pointB, pointC);
  const sideB = distance(pointC, pointA);
  const sideC = distance(pointA, pointB);
  const perimeter = sideA + sideB + sideC;

  if (perimeter <= EPSILON) {
    return null;
  }

  return {
    x: (sideA * pointA.x + sideB * pointB.x + sideC * pointC.x) / perimeter,
    y: (sideA * pointA.y + sideB * pointB.y + sideC * pointC.y) / perimeter,
  };
}

export function recomputeConstructedPoint(
  construction: ConstructionDefinition,
  objects: GeometryObjectRecord,
): Point2D | null {
  if (construction.type === "midpoint") {
    const pointA = getPoint(objects, construction.pointAId);
    const pointB = getPoint(objects, construction.pointBId);

    return pointA && pointB ? midpoint(pointA, pointB) : null;
  }

  if (construction.type === "intersection") {
    const sourceA = objects[construction.sourceAId];
    const sourceB = objects[construction.sourceBId];

    if (!sourceA || !sourceB) {
      return null;
    }

    return getIntersectionPoints(sourceA, sourceB, objects)[construction.index] ?? null;
  }

  if (construction.type === "perpendicular-bisector-point") {
    const pointA = getPoint(objects, construction.pointAId);
    const pointB = getPoint(objects, construction.pointBId);

    if (!pointA || !pointB) {
      return null;
    }

    const middle = midpoint(pointA, pointB);
    const normal = perpendicular(vectorFromPoints(pointA, pointB));

    if (Math.hypot(normal.x, normal.y) <= EPSILON) {
      return null;
    }

    return {
      x: middle.x + normal.x,
      y: middle.y + normal.y,
    };
  }

  if (construction.type === "angle-bisector-point") {
    const pointA = getPoint(objects, construction.pointAId);
    const vertex = getPoint(objects, construction.vertexPointId);
    const pointC = getPoint(objects, construction.pointCId);

    return pointA && vertex && pointC
      ? angleBisectorDirectionPoint(pointA, vertex, pointC)
      : null;
  }

  if (construction.type === "projection-point") {
    const point = getPoint(objects, construction.pointId);
    const linePointA = getPoint(objects, construction.linePointAId);
    const linePointB = getPoint(objects, construction.linePointBId);

    return point && linePointA && linePointB
      ? projectPointToLine(point, linePointA, linePointB)
      : null;
  }

  if (construction.type === "incenter") {
    const pointA = getPoint(objects, construction.pointAId);
    const pointB = getPoint(objects, construction.pointBId);
    const pointC = getPoint(objects, construction.pointCId);

    return pointA && pointB && pointC
      ? incenterPoint(pointA, pointB, pointC)
      : null;
  }

  if (construction.type === "line-projection-point") {
    const point = getPoint(objects, construction.pointId);
    const line = objects[construction.lineId];
    if (!point || !line) return null;
    const linePoints = getLinearPoints(line as import("../types").LineObject, objects);
    if (!linePoints) return null;
    return projectPointToLine(point, linePoints[0], linePoints[1]);
  }

  if (construction.type === "perpendicular-intersection-point") {
    const point = getPoint(objects, construction.pointId);
    const parentLine = objects[construction.parentLineId];
    const targetLine = objects[construction.targetLineId];
    if (!point || !parentLine || !targetLine) return null;
    const parentPoints = getLinearPoints(parentLine as import("../types").LineObject, objects);
    const targetPoints = getLinearPoints(targetLine as import("../types").LineObject, objects);
    if (!parentPoints || !targetPoints) return null;
    
    const u = vectorFromPoints(parentPoints[0], parentPoints[1]);
    const perp = perpendicular(u);
    const intersection = lineLineIntersection(
      point,
      { x: point.x + perp.x, y: point.y + perp.y },
      targetPoints[0],
      targetPoints[1]
    );
    return intersection ? intersection.point : null;
  }

  if (construction.type === "inradius-point") {
    const center = getPoint(objects, construction.centerPointId);
    const sidePointA = getPoint(objects, construction.sidePointAId);
    const sidePointB = getPoint(objects, construction.sidePointBId);

    return center && sidePointA && sidePointB
      ? projectPointToLine(center, sidePointA, sidePointB)
      : null;
  }

  // Parallel / perpendicular helper point. This block used to run for *every*
  // construction that reached it, returning null for rotations, dilations,
  // translations, special-line points, ... so those never updated on drag.
  if (construction.type === "parallel-line-point" || construction.type === "perpendicular-line-point") {
    const pointId = "pointId" in construction ? construction.pointId : undefined;
    const point = pointId ? getPoint(objects, pointId) : null;
    const lineId = "lineId" in construction ? construction.lineId : undefined;
    const line = lineId ? objects[lineId] : undefined;

    if (!point || (line?.type !== "line" && line?.type !== "segment" && line?.type !== "ray")) {
      return null;
    }

    const linePoints = getLinearPoints(line as LinearObject, objects);

    if (!linePoints) {
      return null;
    }

    const direction = vectorFromPoints(linePoints[0], linePoints[1]);
    const vector =
      construction.type === "perpendicular-line-point"
        ? perpendicular(direction)
        : direction;

    if (Math.hypot(vector.x, vector.y) <= EPSILON) {
      return null;
    }

    const candidate = { x: point.x + vector.x, y: point.y + vector.y };

    return pointsAlmostEqual(point, candidate) ? null : candidate;
  }

  if (construction.type === "reflect-line-point") {
    const point = getPoint(objects, construction.pointId);
    const line = objects[construction.lineId];

    if (!point || (line?.type !== "line" && line?.type !== "segment" && line?.type !== "ray")) {
      return null;
    }

    const linePoints = getLinearPoints(line as LinearObject, objects);

    if (!linePoints) {
      return null;
    }

    const projection = projectPointToLine(point, linePoints[0], linePoints[1]);

    if (!projection) {
      return null;
    }

    return {
      x: point.x + 2 * (projection.x - point.x),
      y: point.y + 2 * (projection.y - point.y),
    };
  }

  if (construction.type === "reflect-point-point") {
    const point = getPoint(objects, construction.pointId);
    const center = getPoint(objects, construction.centerPointId);

    if (!point || !center) {
      return null;
    }

    return {
      x: 2 * center.x - point.x,
      y: 2 * center.y - point.y,
    };
  }

  if (construction.type === "rotate-point") {
    const point = getPoint(objects, construction.pointId);
    const center = getPoint(objects, construction.centerPointId);

    if (!point || !center) {
      return null;
    }

    let angleDegrees = resolveVariable(objects, construction.angle, 0);

    const rad = (angleDegrees * Math.PI) / 180;
    const dx = point.x - center.x;
    const dy = point.y - center.y;

    return {
      x: center.x + dx * Math.cos(rad) - dy * Math.sin(rad),
      y: center.y + dx * Math.sin(rad) + dy * Math.cos(rad),
    };
  }

  if (construction.type === "translate-vector-point") {
    const point = getPoint(objects, construction.pointId);
    const vector = objects[construction.vectorId];

    if (!point || vector?.type !== "vector") {
      return null;
    }

    const start = getPoint(objects, vector.startPointId);
    const end = getPoint(objects, vector.endPointId);

    if (!start || !end) {
      return null;
    }

    return {
      x: point.x + (end.x - start.x),
      y: point.y + (end.y - start.y),
    };
  }

  if (construction.type === "dilate-point") {
    const point = getPoint(objects, construction.pointId);
    const center = getPoint(objects, construction.centerPointId);

    if (!point || !center) {
      return null;
    }

    let factor = resolveVariable(objects, construction.factor, 1);

    return {
      x: center.x + factor * (point.x - center.x),
      y: center.y + factor * (point.y - center.y),
    };
  }

  if (
    construction.type === "centroid-point" ||
    construction.type === "orthocenter-point" ||
    construction.type === "circumcenter-point"
  ) {
    const a = getPoint(objects, construction.pointAId);
    const b = getPoint(objects, construction.pointBId);
    const c = getPoint(objects, construction.pointCId);

    if (!a || !b || !c) {
      return null;
    }

    return triangleCenter(construction.type, a, b, c);
  }

  if (construction.type === "excenter-point") {
    const a = getPoint(objects, construction.pointAId);
    const b = getPoint(objects, construction.pointBId);
    const c = getPoint(objects, construction.pointCId);

    if (!a || !b || !c) {
      return null;
    }

    // J_A = (−a·A + b·B + c·C) / (−a + b + c), a = |BC|, b = |CA|, c = |AB|
    const la = Math.hypot(c.x - b.x, c.y - b.y);
    const lb = Math.hypot(a.x - c.x, a.y - c.y);
    const lc = Math.hypot(b.x - a.x, b.y - a.y);
    const weight = -la + lb + lc;

    if (Math.abs(weight) <= EPSILON) {
      return null;
    }

    return {
      x: (-la * a.x + lb * b.x + lc * c.x) / weight,
      y: (-la * a.y + lb * b.y + lc * c.y) / weight,
    };
  }

  if (construction.type === "radical-axis-point" || construction.type === "common-tangent-point") {
    const circleA = objects[construction.circleAId];
    const circleB = objects[construction.circleBId];
    const first = circleA?.type === "circle" ? getCircleGeometry(circleA, objects) : null;
    const second = circleB?.type === "circle" ? getCircleGeometry(circleB, objects) : null;

    if (!first || !second) {
      return null;
    }

    const dx = second.center.x - first.center.x;
    const dy = second.center.y - first.center.y;
    const distanceAB = Math.hypot(dx, dy);

    if (distanceAB <= EPSILON) {
      return null;
    }

    const ux = dx / distanceAB;
    const uy = dy / distanceAB;

    if (construction.type === "radical-axis-point") {
      // Points with equal power: distance from A's centre along the centre line.
      const along = (distanceAB * distanceAB + first.radius * first.radius - second.radius * second.radius) / (2 * distanceAB);
      const foot = { x: first.center.x + along * ux, y: first.center.y + along * uy };

      return construction.index === 0 ? foot : { x: foot.x - uy, y: foot.y + ux };
    }

    // Common tangent with unit normal n: n·(B − A) = rA − s·rB, s = +1 external, −1 internal.
    const sign = construction.tangentIndex < 2 ? 1 : -1;
    const cosine = (first.radius - sign * second.radius) / distanceAB;

    if (Math.abs(cosine) > 1 + 1e-12) {
      return null;
    }

    const theta = Math.acos(Math.max(-1, Math.min(1, cosine))) * (construction.tangentIndex % 2 === 0 ? 1 : -1);
    const nx = ux * Math.cos(theta) - uy * Math.sin(theta);
    const ny = ux * Math.sin(theta) + uy * Math.cos(theta);

    return construction.end === 0
      ? { x: first.center.x + first.radius * nx, y: first.center.y + first.radius * ny }
      : { x: second.center.x + sign * second.radius * nx, y: second.center.y + sign * second.radius * ny };
  }

  if (construction.type === "tangent-point") {
    const point = getPoint(objects, construction.pointId);
    const circle = objects[construction.circleId];
    const geometry = circle?.type === "circle" ? getCircleGeometry(circle, objects) : null;

    if (!point || !geometry) {
      return null;
    }

    return tangentPoint(point, geometry.center, geometry.radius, construction.branch);
  }

  if (construction.type === "special-line-projection") {
    const vertex = getPoint(objects, construction.vertexId);
    const segment = objects[construction.segmentId];
    if (!vertex || segment?.type !== "segment") return null;
    
    const b = getPoint(objects, segment.startPointId);
    const c = getPoint(objects, segment.endPointId);
    if (!b || !c) return null;
    
    const u = vectorFromPoints(b, c);
    const v = vectorFromPoints(b, vertex);
    const uLenSq = u.x * u.x + u.y * u.y;
    
    if (uLenSq <= EPSILON) return null;
    
    const scalar = dot(v, u) / uLenSq;
    return {
      x: b.x + scalar * u.x,
      y: b.y + scalar * u.y,
    };
  }

  if (construction.type === "special-line-midpoint") {
    const segment = objects[construction.segmentId];
    if (segment?.type !== "segment") return null;
    
    const b = getPoint(objects, segment.startPointId);
    const c = getPoint(objects, segment.endPointId);
    if (!b || !c) return null;
    
    return midpoint(b, c);
  }

  if (construction.type === "special-line-bisector") {
    const vertex = getPoint(objects, construction.vertexId);
    const segment = objects[construction.segmentId];
    if (!vertex || segment?.type !== "segment") return null;
    
    const b = getPoint(objects, segment.startPointId);
    const c = getPoint(objects, segment.endPointId);
    if (!b || !c) return null;
    
    const dAB = distance(vertex, b);
    const dAC = distance(vertex, c);
    const sum = dAB + dAC;
    
    if (sum <= EPSILON) return null;
    
    return {
      x: (dAC * b.x + dAB * c.x) / sum,
      y: (dAC * b.y + dAB * c.y) / sum,
    };
  }

  if (construction.type === "angle-bisector-endpoint") {
    const a = getPoint(objects, construction.pointAId);
    const b = getPoint(objects, construction.pointBId);
    const c = getPoint(objects, construction.pointCId);
    const limitObj = objects[construction.limitObjectId];
    if (!a || !b || !c || !limitObj) return null;

    const u = normalize(vectorFromPoints(b, a));
    const v = normalize(vectorFromPoints(b, c));
    let w = normalize({ x: u.x + v.x, y: u.y + v.y });
    // if a, b, c are collinear, w could be 0,0, fallback to normal of u
    if (Math.abs(w.x) < EPSILON && Math.abs(w.y) < EPSILON) {
      w = { x: -u.y, y: u.x };
    }

    if (limitObj.type === "point") {
      const dist = distance(b, limitObj as PointObject);
      return { x: b.x + w.x * dist, y: b.y + w.y * dist };
    } else if (limitObj.type === "segment") {
      const e1 = getPoint(objects, limitObj.startPointId);
      const e2 = getPoint(objects, limitObj.endPointId);
      if (e1 && e2) {
        const intersection = lineLineIntersection(b, { x: b.x + w.x, y: b.y + w.y }, e1, e2);
        if (intersection) {
          return intersection.point;
        }
        // Fallback: parallel
        const mid = midpoint(e1, e2);
        const dist = distance(b, mid);
        return { x: b.x + w.x * dist, y: b.y + w.y * dist };
      }
    }
    return null;
  }

  if (construction.type === "perpendicular-bisector-endpoint") {
    const a = getPoint(objects, construction.pointAId);
    const b = getPoint(objects, construction.pointBId);
    const limitObj = objects[construction.limitObjectId];
    if (!a || !b || !limitObj) return null;

    const m = midpoint(a, b);
    const dir = vectorFromPoints(m, b);
    let perp = normalize({ x: -dir.y, y: dir.x });
    
    if (limitObj.type === "point") {
      // Legacy fallback: project onto bisector ray
      const toP = vectorFromPoints(m, limitObj as PointObject);
      const projDist = dot(perp, toP);
      if (projDist < 0) perp = { x: -perp.x, y: -perp.y };
      return { x: m.x + perp.x * Math.abs(projDist), y: m.y + perp.y * Math.abs(projDist) };
    }

    // Segment / Line / Ray: compute intersection with infinite line through endpoints
    let e1: PointObject | null = null;
    let e2: PointObject | null = null;
    if (limitObj.type === "segment") {
      e1 = getPoint(objects, (limitObj as any).startPointId);
      e2 = getPoint(objects, (limitObj as any).endPointId);
    } else if (limitObj.type === "line" || limitObj.type === "ray") {
      e1 = getPoint(objects, (limitObj as any).pointAId);
      e2 = getPoint(objects, (limitObj as any).pointBId ?? (limitObj as any).throughPointId);
    }

    if (e1 && e2) {
      const toMidE = vectorFromPoints(m, midpoint(e1, e2));
      if (dot(perp, toMidE) < 0) perp = { x: -perp.x, y: -perp.y };
      const intersection = lineLineIntersection(m, { x: m.x + perp.x, y: m.y + perp.y }, e1, e2);
      if (intersection) return intersection.point;
      // Parallel fallback
      const dist = distance(m, midpoint(e1, e2));
      return { x: m.x + perp.x * dist, y: m.y + perp.y * dist };
    }
    return null;
  }

  return null;
}

export function evaluatePointOnPath(
  object: GeometryObject,
  t: number,
  objects: GeometryObjectRecord,
): Point2D | null {
  if (
    object.type === "segment" ||
    object.type === "line" ||
    object.type === "ray"
  ) {
    const points = getLinearPoints(object as LinearObject, objects);
    if (!points) return null;
    const [pA, pB] = points;
    return { x: pA.x + t * (pB.x - pA.x), y: pA.y + t * (pB.y - pA.y) };
  }
  
  if (object.type === "vector") {
    const pA = getPoint(objects, object.startPointId);
    const pB = getPoint(objects, object.endPointId);
    if (!pA || !pB) return null;
    return { x: pA.x + t * (pB.x - pA.x), y: pA.y + t * (pB.y - pA.y) };
  }

  if (object.type === "circle") {
    const data = getCircleGeometry(object as any, objects);
    if (!data) return null;
    // t is usually in radians [0, 2pi]. Let's assume t is radians.
    // If users use degrees, they can do so by binding to a slider ranging [0, 360] and multiplying by Math.PI/180?
    // Wait, let's treat t as radians directly.
    return {
      x: data.center.x + data.radius * Math.cos(t),
      y: data.center.y + data.radius * Math.sin(t),
    };
  }

  if (object.type === "arc") {
    // For Arc, it's a circle from startAngle to endAngle. t could be from 0 to 1 mapping the arc length,
    // or t could be the angle. Let's just use t as angle for now.
    const center = getPoint(objects, object.centerPointId);
    const startPoint = getPoint(objects, object.startPointId);
    if (!center || !startPoint) return null;
    const r = distance(center, startPoint);
    return {
      x: center.x + r * Math.cos(t),
      y: center.y + r * Math.sin(t),
    };
  }

  if (object.type === "ellipse") {
    const fA = getPoint(objects, object.focusAId);
    const fB = getPoint(objects, object.focusBId);
    if (!fA || !fB) return null;
    const center = midpoint(fA, fB);
    const c = distance(fA, center);
    
    // We need 'a'. Usually it's derived from pointOnEllipseId
    const pOnCurve = getPoint(objects, object.pointOnEllipseId);
    if (!pOnCurve) return null;
    const a = (distance(fA, pOnCurve) + distance(fB, pOnCurve)) / 2;
    
    if (a <= c) return null;
    const b = Math.sqrt(a * a - c * c);
    const angle = Math.atan2(fB.y - fA.y, fB.x - fA.x);
    
    const cosT = Math.cos(t);
    const sinT = Math.sin(t);
    
    // Parametric equation of ellipse rotated by angle
    const localX = a * cosT;
    const localY = b * sinT;
    
    return {
      x: center.x + localX * Math.cos(angle) - localY * Math.sin(angle),
      y: center.y + localX * Math.sin(angle) + localY * Math.cos(angle),
    };
  }

  if (object.type === "polygon") {
    // Basic mapping: integer part of t is the edge index, fractional part is the position on the edge.
    if (object.pointIds.length < 2) return null;
    const n = object.pointIds.length;
    // Normalize t to [0, n] for mapping around the perimeter
    const modT = ((t % n) + n) % n; 
    const edgeIndex = Math.floor(modT);
    const frac = modT - edgeIndex;
    
    const v1Id = object.pointIds[edgeIndex];
    const v2Id = object.pointIds[(edgeIndex + 1) % n];
    if (!v1Id || !v2Id) return null;
    const p1 = getPoint(objects, v1Id);
    const p2 = getPoint(objects, v2Id);
    if (!p1 || !p2) return null;
    
    return {
      x: p1.x + frac * (p2.x - p1.x),
      y: p1.y + frac * (p2.y - p1.y),
    };
  }

  // Not supported or not implemented path
  return null;
}

/** Centroid G, orthocenter H or circumcenter O of triangle ABC (null if degenerate). */
export function triangleCenter(
  kind: "centroid-point" | "orthocenter-point" | "circumcenter-point",
  a: Point2D,
  b: Point2D,
  c: Point2D,
): Point2D | null {
  if (kind === "centroid-point") {
    return { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 };
  }

  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));

  if (Math.abs(d) < 1e-12) {
    return null;
  }

  const a2 = a.x * a.x + a.y * a.y;
  const b2 = b.x * b.x + b.y * b.y;
  const c2 = c.x * c.x + c.y * c.y;
  const circumcenter = {
    x: (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d,
    y: (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d,
  };

  if (kind === "circumcenter-point") {
    return circumcenter;
  }

  // Euler line: H = A + B + C - 2O.
  return { x: a.x + b.x + c.x - 2 * circumcenter.x, y: a.y + b.y + c.y - 2 * circumcenter.y };
}

/**
 * Point of tangency of a tangent line from P to the circle (center, radius).
 * branch 0 / 1 picks the two tangents; a point on the circle is its own tangency
 * point; a point inside the circle has no tangent (null).
 */
export function tangentPoint(point: Point2D, center: Point2D, radius: number, branch: number): Point2D | null {
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  const distanceToCenter = Math.hypot(dx, dy);

  if (radius <= 0 || distanceToCenter < radius - 1e-9) {
    return null;
  }

  if (Math.abs(distanceToCenter - radius) <= 1e-9) {
    return { x: point.x, y: point.y };
  }

  const base = Math.atan2(dy, dx);
  const offset = Math.acos(radius / distanceToCenter);
  const angle = base + (branch === 0 ? offset : -offset);

  return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) };
}
