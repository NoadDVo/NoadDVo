import { notify, numberField, readNumber, requestValues } from "../dialogs/dialogService";
import { evaluateFunction, stripLeftSide } from "../geometry/curves";
import {
  DEFAULT_GEOMETRY_STYLE,
  getCircleGeometry,
  recomputeConstructedPoint,
  type ArcObject,
  type CircleObject,
  type ConstructionDefinition,
  type FunctionGraphObject,
  type LocusObject,
  type GeometryObject,
  type GeometryObjectRecord,
  type GeometryToolId,
  type LineObject,
  type PointObject,
  type PolygonObject,
  type SegmentObject,
  type VectorObject,
} from "../geometry";
import { addConstructionObjects } from "./AdvancedConstructionTools";
import { BaseTool } from "./BaseTool";
import { createConstructionId, getHitObject, getHitPoint } from "./ConstructionToolUtils";
import { createNamedDerivedPoint, getNextPointName } from "./PointTool";
import type { ToolContext, ToolPointerEvent } from "./ToolContext";
import { renderPointSequencePreview } from "./ToolPreviewPrimitives";

/**
 * Constructions a geometry teacher expects that were missing from the toolbar:
 * triangle centres, tangents, regular polygons, semicircle, sector, circle with a
 * given radius and the compass. Every result is built from derived points, so it
 * stays correct when the figure is dragged.
 */

type Created = { readonly objects: readonly GeometryObject[]; readonly selectableId: string } | null;

function now(): number {
  return Date.now();
}

function baseObject(prefix: string, dependencies: readonly string[], name?: string) {
  const time = now();

  return {
    createdAt: time,
    dependencies: [...dependencies],
    dependents: [] as string[],
    id: createConstructionId(prefix),
    locked: false,
    ...(name ? { name } : {}),
    style: DEFAULT_GEOMETRY_STYLE,
    updatedAt: time,
    visible: true,
  };
}

function segment(a: string, b: string): SegmentObject {
  return { ...baseObject("segment", [a, b]), endPointId: b, startPointId: a, type: "segment" };
}

function hidden<T extends GeometryObject>(object: T): T {
  return { ...object, visible: false };
}

/** Derived point at its computed position; null when the construction is impossible. */
function derived(
  construction: ConstructionDefinition,
  objects: GeometryObjectRecord,
  options: { readonly name?: string; readonly visible?: boolean } = {},
): PointObject | null {
  const position = recomputeConstructedPoint(construction, objects);

  if (!position) {
    return null;
  }

  return createNamedDerivedPoint(position, objects, construction, {
    ...(options.name ? { namePrefix: options.name } : {}),
    ...(options.visible === undefined ? {} : { visible: options.visible }),
  });
}

function with_(objects: GeometryObjectRecord, ...added: GeometryObject[]): GeometryObjectRecord {
  return { ...objects, ...Object.fromEntries(added.map((object) => [object.id, object])) };
}

function unusedName(preferred: string, objects: GeometryObjectRecord): string {
  const used = new Set(Object.values(objects).map((object) => object.name));

  if (!used.has(preferred)) {
    return preferred;
  }

  for (let index = 1; ; index += 1) {
    if (!used.has(`${preferred}${index}`)) {
      return `${preferred}${index}`;
    }
  }
}

/** Ask for one number in an in-app dialog, then call `done` (defaults are used without a UI). */
function askNumber(
  title: string,
  label: string,
  fallback: string,
  check: (value: number) => string | null,
  done: (value: number) => void,
): void {
  requestValues({ fields: [numberField("value", label, fallback, check)], title }, (values) => done(readNumber(values, "value", Number(fallback))));
}

/* -------------------------------------------------------------------------- */
/* Generic "click N points" tool                                              */
/* -------------------------------------------------------------------------- */

class PointsTool extends BaseTool {
  private points: PointObject[] = [];

  constructor(
    id: GeometryToolId,
    name: string,
    private readonly count: number,
    private readonly build: (points: readonly PointObject[], context: ToolContext) => void,
  ) {
    super({ cursor: "crosshair", id, name, shortcut: "" });
  }

  pointerDown(event: ToolPointerEvent, context: ToolContext): void {
    if (event.button !== 0) {
      return;
    }

    const point = getHitPoint(event, context);

    if (!point || this.points.some((selected) => selected.id === point.id)) {
      return;
    }

    this.points = [...this.points, point];
    context.setSelectedObjects(this.points.map((selected) => selected.id));

    if (this.points.length < this.count) {
      this.transitionState("waitingInput", "await-input");
      return;
    }

    const points = this.points;
    this.points = [];
    this.build(points, context);
    this.transitionState("completed", "complete");
    this.transitionState("waitingInput", "await-input");
  }

  pointerMove(event: ToolPointerEvent, context: ToolContext): void {
    context.setHoveredObject(getHitPoint(event, context)?.id ?? null);
  }

  renderPreview(context: ToolContext) {
    return renderPointSequencePreview({ pointerWorld: context.pointerWorld, points: this.points, viewport: context.viewport });
  }

  cancel(_context: ToolContext): void {
    this.points = [];
    this.transitionState("cancelled", "cancel");
    this.transitionState("waitingInput", "await-input");
  }

  deactivate(_context: ToolContext): void {
    this.points = [];
    this.transitionState("cancelled", "cancel");
    this.resetState("reset");
  }
}

/* -------------------------------------------------------------------------- */
/* Triangle centres                                                           */
/* -------------------------------------------------------------------------- */

function triangleCenterTool(
  id: GeometryToolId,
  name: string,
  type: "centroid-point" | "orthocenter-point" | "circumcenter-point",
  letter: string,
) {
  return new PointsTool(id, name, 3, ([a, b, c], context) => {
    if (!a || !b || !c) {
      return;
    }

    addConstructionObjects(context, name, (objects): Created => {
      const point = derived({ pointAId: a.id, pointBId: b.id, pointCId: c.id, type }, objects, { name: unusedName(letter, objects) });

      return point ? { objects: [point], selectableId: point.id } : null;
    });
  });
}

export const centroidTool = triangleCenterTool("centroid", "Centroid", "centroid-point", "G");
export const orthocenterTool = triangleCenterTool("orthocenter", "Orthocenter", "orthocenter-point", "H");
export const circumcenterTool = triangleCenterTool("circumcenter", "Circumcenter", "circumcenter-point", "O");

/* -------------------------------------------------------------------------- */
/* Regular polygon                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Regular n-gon on side AB (counter-clockwise). Each next vertex is the previous-
 * but-one vertex rotated about the current one by -(interior angle), so the whole
 * polygon is made of `rotate-point` constructions and follows A and B.
 */
export const regularPolygonTool = new PointsTool("regular-polygon", "Regular Polygon", 2, ([a, b], context) => {
  if (!a || !b) {
    return;
  }

  askNumber(
    "Đa giác đều",
    "Số cạnh (3–20)",
    "4",
    (value) => (Number.isInteger(value) && value >= 3 && value <= 20 ? null : "Nhập số nguyên từ 3 đến 20"),
    (sides) => createRegularPolygon(a, b, sides, context),
  );
});

function createRegularPolygon(a: PointObject, b: PointObject, sides: number, context: ToolContext): void {
  const interior = (180 * (sides - 2)) / sides;

  addConstructionObjects(context, `Regular ${sides}-gon`, (objects): Created => {
    const created: GeometryObject[] = [];
    const vertices: PointObject[] = [a, b];
    let working = objects;

    for (let index = 2; index < sides; index += 1) {
      const previous = vertices[index - 2]!;
      const current = vertices[index - 1]!;
      const vertex = derived(
        { angle: -interior, centerPointId: current.id, pointId: previous.id, type: "rotate-point" },
        working,
        { name: getNextPointName(working) },
      );

      if (!vertex) {
        return null;
      }

      vertices.push(vertex);
      created.push(vertex);
      working = with_(working, vertex);
    }

    const polygon: PolygonObject = {
      ...baseObject("polygon", vertices.map((vertex) => vertex.id)),
      closed: true,
      pointIds: vertices.map((vertex) => vertex.id),
      type: "polygon",
    };

    return { objects: [...created, polygon], selectableId: polygon.id };
  });
}

/* -------------------------------------------------------------------------- */
/* Semicircle and sector                                                      */
/* -------------------------------------------------------------------------- */

/** Semicircle on diameter AB, on the left of A→B (counter-clockwise from B to A). */
export const semicircleTool = new PointsTool("semicircle", "Semicircle", 2, ([a, b], context) => {
  if (!a || !b) {
    return;
  }

  addConstructionObjects(context, "Semicircle", (objects): Created => {
    const center = derived({ pointAId: a.id, pointBId: b.id, type: "midpoint" }, objects, { name: unusedName("M", objects), visible: false });

    if (!center) {
      return null;
    }

    const arc: ArcObject = {
      ...baseObject("arc", [center.id, b.id, a.id]),
      centerPointId: center.id,
      direction: "counterclockwise",
      endPointId: a.id,
      startPointId: b.id,
      type: "arc",
    };

    return { objects: [center, arc], selectableId: arc.id };
  });
});

/**
 * Circular sector: centre O, first radius OA, direction of the second radius OB.
 * The end point E is the intersection of line OB with the circle (O, OA), so the
 * sector keeps its shape when O, A or B are dragged.
 */
export const sectorTool = new PointsTool("sector", "Circular Sector", 3, ([o, a, b], context) => {
  if (!o || !a || !b) {
    return;
  }

  addConstructionObjects(context, "Circular sector", (objects): Created => {
    const circle: CircleObject = hidden({
      ...baseObject("circle", [o.id, a.id]),
      centerPointId: o.id,
      circleKind: "center-point",
      radiusPointId: a.id,
      type: "circle",
    });
    const line: LineObject = hidden({ ...baseObject("line", [o.id, b.id]), pointAId: o.id, pointBId: b.id, type: "line" });
    let working = with_(objects, circle, line);
    // Line O + t(B - O) meets the circle at t = ±r/|OB|; index 1 is on B's side.
    const end = derived({ index: 1, sourceAId: line.id, sourceBId: circle.id, type: "intersection" }, working, {
      name: getNextPointName(working),
    });

    if (!end) {
      return null;
    }

    working = with_(working, end);
    const arc: ArcObject = {
      ...baseObject("arc", [o.id, a.id, end.id]),
      centerPointId: o.id,
      direction: "counterclockwise",
      endPointId: end.id,
      startPointId: a.id,
      type: "arc",
    };

    return { objects: [circle, line, end, arc, segment(o.id, a.id), segment(o.id, end.id)], selectableId: arc.id };
  });
});

/* -------------------------------------------------------------------------- */
/* Circle with given radius, compass                                          */
/* -------------------------------------------------------------------------- */

export const circleRadiusTool = new PointsTool("circle-radius", "Circle (Center, Radius)", 1, ([center], context) => {
  if (!center) {
    return;
  }

  askNumber("Đường tròn biết bán kính", "Bán kính (số hoặc √2, 3/2…)", "2", (value) => (value > 0 ? null : "Bán kính phải dương"), (radius) =>
    createCircleWithRadius(center, radius, context),
  );
});

function createCircleWithRadius(center: PointObject, radius: number, context: ToolContext): void {
  addConstructionObjects(context, "Circle with radius", (): Created => {
    const circle: CircleObject = {
      ...baseObject("circle", [center.id]),
      centerPointId: center.id,
      circleKind: "center-radius",
      radius,
      type: "circle",
    };

    return { objects: [circle], selectableId: circle.id };
  });
}

/**
 * Compass: click A and B (the opening), then the centre C. The circle has radius
 * AB and keeps it when A or B move (a hidden vector AB translates C to a radius
 * point).
 */
export const compassTool = new PointsTool("compass", "Compass", 3, ([a, b, center], context) => {
  if (!a || !b || !center) {
    return;
  }

  addConstructionObjects(context, "Compass circle", (objects): Created => {
    const vector: VectorObject = hidden({ ...baseObject("vector", [a.id, b.id]), endPointId: b.id, startPointId: a.id, type: "vector" });
    let working = with_(objects, vector);
    const radiusPoint = derived({ pointId: center.id, type: "translate-vector-point", vectorId: vector.id }, working, {
      name: unusedName("R", working),
      visible: false,
    });

    if (!radiusPoint) {
      return null;
    }

    working = with_(working, radiusPoint);
    const circle: CircleObject = {
      ...baseObject("circle", [center.id, radiusPoint.id]),
      centerPointId: center.id,
      circleKind: "center-point",
      radiusPointId: radiusPoint.id,
      type: "circle",
    };

    return { objects: [vector, radiusPoint, circle], selectableId: circle.id };
  });
});

/* -------------------------------------------------------------------------- */
/* Tangent lines from a point to a circle                                     */
/* -------------------------------------------------------------------------- */

/**
 * Click a point and a circle (either order). From an outside point: both tangents
 * and the tangency points T1, T2. From a point on the circle: the tangent at that
 * point (perpendicular to the radius). From inside: nothing (no tangent exists).
 */
class TangentTool extends BaseTool {
  private point: PointObject | null = null;
  private circle: CircleObject | null = null;

  constructor() {
    super({ cursor: "crosshair", id: "tangent", name: "Tangent Lines", shortcut: "" });
  }

  pointerDown(event: ToolPointerEvent, context: ToolContext): void {
    if (event.button !== 0) {
      return;
    }

    const hit = getHitObject(event, context);

    if (hit?.type === "point") {
      this.point = hit;
    } else if (hit?.type === "circle") {
      this.circle = hit;
    } else {
      return;
    }

    context.setSelectedObjects([this.point?.id, this.circle?.id].filter((id): id is string => Boolean(id)));

    if (this.point && this.circle) {
      this.build(this.point, this.circle, context);
      this.point = null;
      this.circle = null;
      this.transitionState("completed", "complete");
    }

    this.transitionState("waitingInput", "await-input");
  }

  pointerMove(event: ToolPointerEvent, context: ToolContext): void {
    const hit = getHitObject(event, context);
    context.setHoveredObject(hit && (hit.type === "point" || hit.type === "circle") ? hit.id : null);
  }

  cancel(_context: ToolContext): void {
    this.point = null;
    this.circle = null;
    this.transitionState("cancelled", "cancel");
    this.transitionState("waitingInput", "await-input");
  }

  deactivate(_context: ToolContext): void {
    this.point = null;
    this.circle = null;
    this.transitionState("cancelled", "cancel");
    this.resetState("reset");
  }

  private build(point: PointObject, circle: CircleObject, context: ToolContext): void {
    const geometry = getCircleGeometry(circle, context.objects);

    if (!geometry) {
      return;
    }

    const distance = Math.hypot(point.x - geometry.center.x, point.y - geometry.center.y);

    if (distance < geometry.radius - 1e-9) {
      return;
    }

    const onCircle = Math.abs(distance - geometry.radius) < 1e-6 * Math.max(1, geometry.radius);

    addConstructionObjects(context, "Tangent lines", (objects): Created => {
      if (onCircle) {
        // Tangent at P: line through P and the centre rotated 90° about P.
        const centerId = circle.circleKind === "three-points" ? null : circle.centerPointId;

        if (!centerId) {
          return null;
        }

        const helper = derived({ angle: 90, centerPointId: point.id, pointId: centerId, type: "rotate-point" }, objects, {
          name: unusedName("t", objects),
          visible: false,
        });

        if (!helper) {
          return null;
        }

        const line: LineObject = { ...baseObject("line", [point.id, helper.id]), pointAId: point.id, pointBId: helper.id, type: "line" };

        return { objects: [helper, line], selectableId: line.id };
      }

      const created: GeometryObject[] = [];
      let working = objects;

      for (const branch of [0, 1]) {
        const tangency = derived({ branch, circleId: circle.id, pointId: point.id, type: "tangent-point" }, working, {
          name: getNextPointName(working),
        });

        if (!tangency) {
          return null;
        }

        working = with_(working, tangency);
        const line: LineObject = { ...baseObject("line", [point.id, tangency.id]), pointAId: point.id, pointBId: tangency.id, type: "line" };
        created.push(tangency, line);
      }

      return { objects: created, selectableId: created[created.length - 1]!.id };
    });
  }
}

export const tangentTool = new TangentTool();

/* -------------------------------------------------------------------------- */
/* Incircle, excircle                                                         */
/* -------------------------------------------------------------------------- */

/** Circle centred at `center` through the foot of the perpendicular from it to line BC. */
function tangentCircle(
  centerConstruction: ConstructionDefinition,
  letter: string,
  b: PointObject,
  c: PointObject,
  label: string,
  context: ToolContext,
): void {
  addConstructionObjects(context, label, (objects): Created => {
    const center = derived(centerConstruction, objects, { name: unusedName(letter, objects) });

    if (!center) {
      return null;
    }

    let working = with_(objects, center);
    const foot = derived({ linePointAId: b.id, linePointBId: c.id, pointId: center.id, type: "projection-point" }, working, { visible: false });

    if (!foot) {
      return null;
    }

    working = with_(working, foot);
    const circle: CircleObject = {
      ...baseObject("circle", [center.id, foot.id]),
      centerPointId: center.id,
      circleKind: "center-point",
      radiusPointId: foot.id,
      type: "circle",
    };

    return { objects: [center, foot, circle], selectableId: circle.id };
  });
}


/** Excircle opposite the first clicked vertex A (tangent to BC and the extensions of AB, AC). */
export const excircleTool = new PointsTool("excircle", "Excircle", 3, ([a, b, c], context) => {
  if (a && b && c) {
    tangentCircle({ pointAId: a.id, pointBId: b.id, pointCId: c.id, type: "excenter-point" }, "J", b, c, "Excircle", context);
  }
});

/* -------------------------------------------------------------------------- */
/* Two circles: radical axis, common tangents                                 */
/* -------------------------------------------------------------------------- */

class TwoCirclesTool extends BaseTool {
  private first: CircleObject | null = null;

  constructor(
    id: GeometryToolId,
    name: string,
    private readonly build: (a: CircleObject, b: CircleObject, context: ToolContext) => void,
  ) {
    super({ cursor: "crosshair", id, name, shortcut: "" });
  }

  pointerDown(event: ToolPointerEvent, context: ToolContext): void {
    if (event.button !== 0) {
      return;
    }

    const hit = getHitObject(event, context);

    if (hit?.type !== "circle" || hit.id === this.first?.id) {
      return;
    }

    if (!this.first) {
      this.first = hit;
      context.selectObject(hit.id);
      this.transitionState("waitingInput", "await-input");
      return;
    }

    const first = this.first;
    this.first = null;
    this.build(first, hit, context);
    this.transitionState("completed", "complete");
    this.transitionState("waitingInput", "await-input");
  }

  pointerMove(event: ToolPointerEvent, context: ToolContext): void {
    const hit = getHitObject(event, context);
    context.setHoveredObject(hit?.type === "circle" ? hit.id : null);
  }

  cancel(_context: ToolContext): void {
    this.first = null;
    this.transitionState("cancelled", "cancel");
    this.transitionState("waitingInput", "await-input");
  }

  deactivate(_context: ToolContext): void {
    this.first = null;
    this.transitionState("cancelled", "cancel");
    this.resetState("reset");
  }
}

function lineThrough(a: PointObject, b: PointObject): LineObject {
  return { ...baseObject("line", [a.id, b.id]), pointAId: a.id, pointBId: b.id, type: "line" };
}

/** Radical axis of two circles (the line of points with equal power). */
export const radicalAxisTool = new TwoCirclesTool("radical-axis", "Radical Axis", (circleA, circleB, context) => {
  addConstructionObjects(context, "Radical axis", (objects): Created => {
    const p = derived({ circleAId: circleA.id, circleBId: circleB.id, index: 0, type: "radical-axis-point" }, objects, { visible: false });

    if (!p) {
      return null;
    }

    const working = with_(objects, p);
    const q = derived({ circleAId: circleA.id, circleBId: circleB.id, index: 1, type: "radical-axis-point" }, working, { visible: false });

    if (!q) {
      return null;
    }

    const line = lineThrough(p, q);
    return { objects: [p, q, line], selectableId: line.id };
  });
});

/**
 * Common tangents of two circles (up to 4: two external, two internal), each as
 * a segment between its tangency points, which are kept as visible points.
 */
export const commonTangentsTool = new TwoCirclesTool("common-tangents", "Common Tangents", (circleA, circleB, context) => {
  addConstructionObjects(context, "Common tangents", (objects): Created => {
    const created: GeometryObject[] = [];
    let working = objects;

    for (let tangentIndex = 0; tangentIndex < 4; tangentIndex += 1) {
      const onA = derived({ circleAId: circleA.id, circleBId: circleB.id, end: 0, tangentIndex, type: "common-tangent-point" }, working, { name: getNextPointName(working) });

      if (!onA) {
        continue;
      }

      const afterA = with_(working, onA);
      const onB = derived({ circleAId: circleA.id, circleBId: circleB.id, end: 1, tangentIndex, type: "common-tangent-point" }, afterA, { name: getNextPointName(afterA) });

      if (!onB || Math.hypot(onA.x - onB.x, onA.y - onB.y) < 1e-9) {
        continue;
      }

      const line = lineThrough(onA, onB);
      created.push(onA, onB, line);
      working = with_(afterA, onB, line);
    }

    return created.length > 0 ? { objects: created, selectableId: created[created.length - 1]!.id } : null;
  });
});

/* -------------------------------------------------------------------------- */
/* Locus, function graph                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Locus: click the point to trace, then the driver — a point on an object
 * (it runs along the object) or a slider (it runs from min to max).
 */
class LocusTool extends BaseTool {
  private traced: PointObject | null = null;

  constructor() {
    super({ cursor: "crosshair", id: "locus", name: "Locus", shortcut: "" });
  }

  pointerDown(event: ToolPointerEvent, context: ToolContext): void {
    if (event.button !== 0) {
      return;
    }

    if (!this.traced) {
      const point = getHitPoint(event, context);

      if (point) {
        this.traced = point;
        context.selectObject(point.id);
        notify("Chọn điểm điều khiển (điểm trên đối tượng) hoặc thanh trượt");
        this.transitionState("waitingInput", "await-input");
      }
      return;
    }

    const hit = getHitObject(event, context);
    const traced = this.traced;
    const isDriverPoint = hit?.type === "point" && hit.construction?.type === "point-on-object";

    if (!hit || hit.id === traced.id || (!isDriverPoint && hit.type !== "slider")) {
      notify("Điểm điều khiển phải là điểm trên đối tượng (đường thẳng, đường tròn…) hoặc thanh trượt", "error");
      return;
    }

    this.traced = null;
    addConstructionObjects(context, "Locus", (): Created => {
      const locus: LocusObject = {
        ...baseObject("locus", [traced.id, hit.id], `Quỹ tích ${traced.name ?? ""}`.trim()),
        ...(hit.type === "slider" ? { driverSliderId: hit.id } : { driverPointId: hit.id }),
        style: { ...DEFAULT_GEOMETRY_STYLE, stroke: "#c2410c", strokeWidth: 2 },
        tracedPointId: traced.id,
        type: "locus",
      };

      return { objects: [locus], selectableId: locus.id };
    });
    this.transitionState("completed", "complete");
    this.transitionState("waitingInput", "await-input");
  }

  pointerMove(event: ToolPointerEvent, context: ToolContext): void {
    context.setHoveredObject((this.traced ? getHitObject(event, context) : getHitPoint(event, context))?.id ?? null);
  }

  cancel(_context: ToolContext): void {
    this.traced = null;
    this.transitionState("cancelled", "cancel");
    this.transitionState("waitingInput", "await-input");
  }

  deactivate(_context: ToolContext): void {
    this.traced = null;
    this.transitionState("cancelled", "cancel");
    this.resetState("reset");
  }
}

export const locusTool = new LocusTool();

/** Graph of a function y = f(x); also reachable from the command bar ("y = x^2 - 2x"). */
export function createFunctionGraph(
  expression: string,
  xMin: number,
  xMax: number,
  add: (graph: FunctionGraphObject) => void,
): string | null {
  const formula = stripLeftSide(expression).trim();

  if (!formula || evaluateFunction(formula, (xMin + xMax) / 2 + 1e-3) === null && evaluateFunction(formula, xMin + 0.37) === null) {
    return `Không đọc được hàm số "${expression}"`;
  }

  if (!(xMax > xMin)) {
    return "Cần x min < x max";
  }

  add({
    ...baseObject("function-graph", [], `y = ${formula}`),
    expression: formula,
    style: { ...DEFAULT_GEOMETRY_STYLE, stroke: "#1d4ed8", strokeWidth: 2 },
    type: "function-graph",
    xMax,
    xMin,
  });
  return null;
}

class FunctionGraphTool extends BaseTool {
  constructor() {
    super({ cursor: "crosshair", id: "function-graph", name: "Function Graph", shortcut: "" });
  }

  pointerDown(event: ToolPointerEvent, context: ToolContext): void {
    if (event.button !== 0) {
      return;
    }

    requestValues(
      {
        description: "Dùng x; lượng giác tính theo radian. Ví dụ: x^2 - 2x + 1, sin(x), 1/x, sqrt(x), exp(x), ln(x)",
        fields: [
          { defaultValue: "x^2 - 2x - 1", key: "f", label: "y =", validate: (raw) => (stripLeftSide(raw).trim() ? null : "Nhập hàm số") },
          numberField("min", "x từ", "-3"),
          numberField("max", "đến", "5"),
        ],
        submitLabel: "Vẽ đồ thị",
        title: "Đồ thị hàm số",
      },
      (values) => {
        const error = createFunctionGraph(values.f ?? "", readNumber(values, "min", -3), readNumber(values, "max", 5), (graph) =>
          addConstructionObjects(context, "Function graph", () => ({ objects: [graph], selectableId: graph.id })),
        );

        if (error) notify(error, "error");
      },
    );
    this.transitionState("waitingInput", "await-input");
  }

  cancel(_context: ToolContext): void {
    this.transitionState("cancelled", "cancel");
    this.transitionState("waitingInput", "await-input");
  }
}

export const functionGraphTool = new FunctionGraphTool();
