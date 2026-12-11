import {
  DEFAULT_GEOMETRY_STYLE,
  getCircleGeometry,
  propagateGeometryUpdates,
  type CircleObject,
  type GeometryObject,
  type GeometryObjectRecord,
  type GeometryToolId,
  type LineObject,
  type PointObject,
  type SegmentObject,
} from "../../core/geometry";
import { worldToScreen, type Viewport } from "../../core/geometry/viewport";
import { generateTikz } from "../../core/tikz";
import { preprocessTikzSource } from "../../core/tikz/parser/TikzPreprocessor";
import { toolManager } from "../../core/tools/ToolManager";
import type { ToolContext, ToolPointerEvent } from "../../core/tools/ToolContext";
import { assert, assertEqual, assertIncludes } from "../assert";

/**
 * The constructions added to make the toolbar complete for school geometry:
 * triangle centres, tangents, regular polygons, sector, compass, and
 * transformations of whole figures. Each test drives the real tool with clicks.
 */

const viewport: Viewport = { height: 600, offsetX: 0, offsetY: 0, scale: 40, width: 800 };
const EPS = 1e-6;

function point(id: string, name: string, x: number, y: number): PointObject {
  return {
    createdAt: 1,
    dependencies: [],
    dependents: [],
    id,
    locked: false,
    name,
    pointKind: "free",
    style: DEFAULT_GEOMETRY_STYLE,
    type: "point",
    updatedAt: 1,
    visible: true,
    x,
    y,
  };
}

/** Tool context backed by a mutable scene, so created objects are really added. */
function scene(initial: GeometryObject[]): { objects: () => GeometryObjectRecord; context: ToolContext } {
  let objects: GeometryObjectRecord = Object.fromEntries(initial.map((object) => [object.id, object]));
  let selected: readonly string[] = [];
  const context: ToolContext = {
    activeTool: "select",
    addObject: (object) => {
      objects = { ...objects, [object.id]: object };
      return true;
    },
    beginHistoryTransaction: () => {},
    cancelHistoryTransaction: () => {},
    clearSelection: () => {
      selected = [];
    },
    commitHistoryTransaction: () => {},
    deleteObject: () => {},
    gridSize: 1,
    hoveredObjectId: null,
    mergePoints: () => {},
    get objects() {
      return objects;
    },
    pointerWorld: { x: 0, y: 0 },
    selectObject: (id) => {
      selected = [id];
    },
    get selectedObjectIds() {
      return selected;
    },
    setActiveTool: () => {},
    setHoveredObject: () => {},
    setObjects: () => true,
    setSelectedObjects: (ids) => {
      selected = ids;
    },
    snapEnabled: false,
    snapPoint: (value) => value,
    updateObject: () => true,
    viewport,
  };

  return { context, objects: () => objects };
}

function click(at: { x: number; y: number }): ToolPointerEvent {
  return {
    altKey: false,
    button: 0,
    buttons: 1,
    clickCount: 1,
    ctrlKey: false,
    metaKey: false,
    pointerId: 1,
    screenPoint: worldToScreen(at, viewport),
    shiftKey: false,
    snappedWorldPoint: at,
    worldPoint: at,
  };
}

function run(toolId: GeometryToolId, context: ToolContext, clicks: readonly { x: number; y: number }[]): void {
  const tool = toolManager.getTool(toolId);
  tool.deactivate(context);
  tool.activate(context);
  clicks.forEach((at) => tool.pointerDown(click(at), context));
}

function newObjects(before: readonly string[], after: GeometryObjectRecord): GeometryObject[] {
  return Object.values(after).filter((object) => !before.includes(object.id));
}

function near(a: { x: number; y: number }, b: { x: number; y: number }, message: string): void {
  assert(Math.hypot(a.x - b.x, a.y - b.y) < EPS, `${message} (got ${a.x},${a.y}; expected ${b.x},${b.y})`);
}

export function runGeometryKitTests(): void {
  assertTriangleCenters();
  assertTangentsFromOutsidePoint();
  assertRegularPolygon();
  assertSectorEndStaysOnCircle();
  assertCompassKeepsRadius();
  assertReflectWholeSegment();
  assertCentroidTikz();
  assertExcircle();
  assertTwoCircleConstructions();
}

function circleAt(id: string, center: PointObject, radius: number): CircleObject {
  return {
    centerPointId: center.id, circleKind: "center-radius", createdAt: 1, dependencies: [center.id], dependents: [], id, locked: false,
    radius, style: DEFAULT_GEOMETRY_STYLE, type: "circle", updatedAt: 1, visible: true,
  };
}

function assertExcircle(): void {
  const a = point("ea", "A", 0, 0);
  const b = point("eb", "B", 4, 0);
  const c = point("ec", "C", 0, 3);
  const { context, objects } = scene([a, b, c]);

  run("excircle", context, [a, b, c]);
  const created = newObjects([a.id, b.id, c.id], objects());
  const center = created.find((object): object is PointObject => object.type === "point" && object.visible);
  const circle = created.find((object): object is CircleObject => object.type === "circle");

  assert(center !== undefined && circle !== undefined, "excircle creates its centre and circle");
  near(center!, { x: 6, y: 6 }, "excenter J_A of the 3-4-5 triangle");
  const geometry = getCircleGeometry(circle!, objects());
  assert(geometry !== null && Math.abs(geometry.radius - 6) < EPS, "exradius r_a = S/(p − a) = 6");
}

function assertTwoCircleConstructions(): void {
  const o1 = point("o1", "O", 0, 0);
  const o2 = point("o2", "P", 5, 0);
  const c1 = circleAt("c1", o1, 1);
  const c2 = circleAt("c2", o2, 2);
  const base = [o1, o2, c1, c2];

  // Radical axis x = (d² + r1² − r2²) / 2d = 2.2
  {
    const { context, objects } = scene(base);
    run("radical-axis", context, [{ x: 0, y: -1 }, { x: 5, y: -2 }]);
    const created = newObjects(base.map((o) => o.id), objects());
    const line = created.find((object): object is LineObject => object.type === "line");
    assert(line !== undefined, "radical axis line created");
    const p = objects()[line!.pointAId] as PointObject;
    const q = objects()[line!.pointBId] as PointObject;
    assert(Math.abs(p.x - 2.2) < EPS && Math.abs(q.x - 2.2) < EPS, "radical axis is x = 2.2");
  }

  // Four common tangents, each tangent to both circles.
  {
    const { context, objects } = scene(base);
    run("common-tangents", context, [{ x: 0, y: -1 }, { x: 5, y: -2 }]);
    const lines = newObjects(base.map((o) => o.id), objects()).filter((object): object is LineObject => object.type === "line");
    assertEqual(lines.length, 4, "two external + two internal tangents");

    for (const line of lines) {
      const p = objects()[line.pointAId] as PointObject;
      const q = objects()[line.pointBId] as PointObject;
      const distanceTo = (c: PointObject) =>
        Math.abs((q.x - p.x) * (p.y - c.y) - (p.x - c.x) * (q.y - p.y)) / Math.hypot(q.x - p.x, q.y - p.y);
      assert(Math.abs(distanceTo(o1) - 1) < EPS && Math.abs(distanceTo(o2) - 2) < EPS, "tangent to both circles");
    }
  }

  // Nested circles have no common tangent.
  {
    const innerCenter = point("o3", "Q", 0.2, 0);
    const inner = circleAt("c3", innerCenter, 0.3);
    const { context, objects } = scene([o1, c1, inner, innerCenter]);
    run("common-tangents", context, [{ x: 0, y: -1 }, { x: 0.2, y: -0.3 }]);
    assertEqual(Object.values(objects()).filter((object) => object.type === "line").length, 0, "no tangents for nested circles");
  }
}


const A = point("a", "A", 0, 0);
const B = point("b", "B", 6, 0);
const C = point("c", "C", 2, 4);

function assertTriangleCenters(): void {
  const { context, objects } = scene([A, B, C]);

  run("centroid", context, [A, B, C]);
  run("orthocenter", context, [A, B, C]);
  run("circumcenter", context, [A, B, C]);

  const created = newObjects(["a", "b", "c"], objects()).filter((object): object is PointObject => object.type === "point");
  const byName = Object.fromEntries(created.map((created_) => [created_.name, created_]));

  near(byName.G!, { x: 8 / 3, y: 4 / 3 }, "centroid G = (A + B + C) / 3");
  // Altitudes meet at (2, 2); OA^2 = 9 + y^2 = OC^2 = 1 + (4 - y)^2 gives O = (3, 1).
  near(byName.H!, { x: 2, y: 2 }, "orthocenter H lies on all three altitudes");
  near(byName.O!, { x: 3, y: 1 }, "circumcenter O is equidistant from A, B, C");
}

function assertTangentsFromOutsidePoint(): void {
  const o = point("o", "O", 0, 0);
  const r = point("r", "R", 2, 0);
  const p = point("p", "P", 5, 0);
  const circle: CircleObject = {
    centerPointId: "o",
    circleKind: "center-point",
    createdAt: 1,
    dependencies: ["o", "r"],
    dependents: [],
    id: "circle",
    locked: false,
    radiusPointId: "r",
    style: DEFAULT_GEOMETRY_STYLE,
    type: "circle",
    updatedAt: 1,
    visible: true,
  };
  const { context, objects } = scene([o, r, p, circle]);

  run("tangent", context, [p, { x: 0, y: 2 }]);

  const created = newObjects(["o", "r", "p", "circle"], objects());
  const tangencies = created.filter((object): object is PointObject => object.type === "point");
  const lines = created.filter((object): object is LineObject => object.type === "line");

  assertEqual(tangencies.length, 2, "two tangency points from an outside point");
  assertEqual(lines.length, 2, "two tangent lines from an outside point");

  tangencies.forEach((t) => {
    const radial = t.x * (p.x - t.x) + t.y * (p.y - t.y);
    assert(Math.abs(radial) < EPS, "the radius OT is perpendicular to the tangent PT");
    assert(Math.abs(Math.hypot(t.x, t.y) - 2) < EPS, "T lies on the circle");
  });
}

function assertRegularPolygon(): void {
  const p = point("p", "A", 0, 0);
  const q = point("q", "B", 2, 0);
  const { context, objects } = scene([p, q]);

  // No window.prompt under node: the tool uses its default of 4 sides.
  run("regular-polygon", context, [p, q]);

  const created = newObjects(["p", "q"], objects());
  const polygon = created.find((object) => object.type === "polygon");
  const vertices = created.filter((object): object is PointObject => object.type === "point");

  assert(polygon?.type === "polygon" && polygon.pointIds.length === 4, "regular polygon tool builds a 4-gon by default");
  near(vertices[0]!, { x: 2, y: 2 }, "third vertex of the square on AB");
  near(vertices[1]!, { x: 0, y: 2 }, "fourth vertex of the square on AB");

  // Regression: rotate-point constructions used to return null on update, so
  // rotated/dilated/translated points never moved with the figure.
  const moved = propagateGeometryUpdates({ ...objects(), q: { ...q, x: 0, y: 2 } }, "q");

  assert(moved.valid, "square updates after moving B");

  if (moved.valid) {
    near(moved.objects[vertices[0]!.id] as PointObject, { x: -2, y: 2 }, "third vertex follows B");
    near(moved.objects[vertices[1]!.id] as PointObject, { x: -2, y: 0 }, "fourth vertex follows B");
  }
}

function assertSectorEndStaysOnCircle(): void {
  const o = point("o", "O", 0, 0);
  const a = point("a", "A", 3, 0);
  const b = point("b", "B", 1, 1);
  const { context, objects } = scene([o, a, b]);

  run("sector", context, [o, a, b]);

  const end = newObjects(["o", "a", "b"], objects()).find((object): object is PointObject => object.type === "point" && object.visible);

  assert(Boolean(end), "sector creates its end point");
  near(end!, { x: 3 / Math.SQRT2, y: 3 / Math.SQRT2 }, "sector end point lies on ray OB at distance OA");

  const moved = propagateGeometryUpdates({ ...objects(), b: { ...b, x: 0, y: 2 } }, "b");
  assert(moved.valid, "sector updates after moving B");

  if (moved.valid) {
    near(moved.objects[end!.id] as PointObject, { x: 0, y: 3 }, "sector end follows the direction of OB");
  }
}

function assertCompassKeepsRadius(): void {
  const a = point("a", "A", 0, 0);
  const b = point("b", "B", 1.5, 2);
  const c = point("c", "C", 5, 5);
  const { context, objects } = scene([a, b, c]);

  run("compass", context, [a, b, c]);

  const circle = newObjects(["a", "b", "c"], objects()).find((object): object is CircleObject => object.type === "circle")!;
  const geometry = getCircleGeometry(circle, objects())!;

  near(geometry.center, c, "compass circle is centred at the third click");
  assert(Math.abs(geometry.radius - 2.5) < EPS, "compass radius equals AB");

  const moved = propagateGeometryUpdates({ ...objects(), b: { ...b, x: 3, y: 4 } }, "b");

  if (moved.valid) {
    const updated = getCircleGeometry(moved.objects[circle.id] as CircleObject, moved.objects)!;
    assert(Math.abs(updated.radius - 5) < EPS, "compass radius follows AB when B moves");
  }
}

function assertReflectWholeSegment(): void {
  const p = point("p", "A", 1, 1);
  const q = point("q", "B", 7, 4);
  const axisA = point("x1", "X", 0, -3);
  const axisB = point("x2", "Y", 0, 3);
  const segment: SegmentObject = {
    createdAt: 1,
    dependencies: ["p", "q"],
    dependents: [],
    endPointId: "q",
    id: "seg",
    locked: false,
    startPointId: "p",
    style: DEFAULT_GEOMETRY_STYLE,
    type: "segment",
    updatedAt: 1,
    visible: true,
  };
  const axis: LineObject = {
    createdAt: 1,
    dependencies: ["x1", "x2"],
    dependents: [],
    id: "axis",
    locked: false,
    pointAId: "x1",
    pointBId: "x2",
    style: DEFAULT_GEOMETRY_STYLE,
    type: "line",
    updatedAt: 1,
    visible: true,
  };
  const { context, objects } = scene([p, q, axisA, axisB, segment, axis]);

  // Click the middle of the segment, then a point of the axis away from X and Y.
  run("reflect-line", context, [{ x: 4, y: 2.5 }, { x: 0, y: 1.2 }]);

  const created = newObjects(["p", "q", "x1", "x2", "seg", "axis"], objects());
  const image = created.find((object): object is SegmentObject => object.type === "segment");
  const imageA = created.find((object): object is PointObject => object.type === "point" && object.name === "A'");

  assert(Boolean(image), "reflecting a segment creates the image segment");
  assert(Boolean(imageA), "image points are named with a prime (A')");
  near(imageA!, { x: -1, y: 1 }, "A' is the mirror image of A in the y-axis");

  const moved = propagateGeometryUpdates({ ...objects(), p: { ...p, x: 2, y: -1 } }, "p");

  if (moved.valid) {
    near(moved.objects[imageA!.id] as PointObject, { x: -2, y: -1 }, "the image follows when the original moves");
  }
}

function assertCentroidTikz(): void {
  const { context, objects } = scene([A, B, C]);

  run("centroid", context, [A, B, C]);

  const code = generateTikz(objects(), "academic").code;

  assertIncludes(code, "\\coordinate (G) at ($(A)!2/3!($(B)!0.5!(C)$)$);", "centroid is exported as 2/3 along the median");
  assertIncludes(preprocessTikzSource(code), "\\coordinate (G) at (2.666667,1.333333);", "the parser evaluates the 2/3 ratio");
}
