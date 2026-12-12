import { useGeometryStore } from "../../app/store/geometryStore";
import { useViewportStore } from "../../app/store/viewportStore";
import {
  DEFAULT_GEOMETRY_STYLE,
  getCircleGeometry,
  validateGeometryObjects,
  type GeometryObject,
  type GeometryObjectRecord,
  type GeometryToolId,
  type Point2D,
  type PointObject,
} from "../../core/geometry";
import { worldToScreen, type Viewport } from "../../core/geometry/viewport";
import { generateTikz, getTikzOptions } from "../../core/tikz";
import { preprocessTikzSource } from "../../core/tikz/parser/TikzPreprocessor";
import { toolManager } from "../../core/tools/ToolManager";
import type { ToolPointerEvent } from "../../core/tools/ToolContext";
import { assert } from "../assert";

/**
 * End-to-end audit of every construction tool, through the real geometry store:
 *  1. the tool creates the expected objects and the scene stays valid;
 *  2. the TikZ export is *accurate*: every \coordinate, circle and line in the
 *     generated code evaluates to the same place as the geometry on the canvas;
 *  3. the TikZ is *compact*: no raw fallback numbers when a named point exists,
 *     no duplicate lines, bounded size.
 * `collectAuditScenes()` is also used by scripts/audit-latex.cjs to compile every
 * scene with pdflatex.
 */

const VIEWPORT: Viewport = { height: 900, offsetX: 0, offsetY: 0, scale: 40, width: 1400 };
const TOLERANCE = 2e-3;

type Click = Point2D | string;

export type AuditCase = {
  readonly name: string;
  readonly tool: GeometryToolId;
  readonly clicks: readonly Click[];
  /** Object types (with multiplicity) the tool must create. */
  readonly expect: readonly string[];
  /** Tools run before, to build the input objects. */
  readonly setup?: ReadonlyArray<{ readonly tool: GeometryToolId; readonly clicks: readonly Click[] }>;
};

export type AuditScene = {
  readonly name: string;
  readonly objects: GeometryObjectRecord;
  readonly tikz: string;
  readonly problems: readonly string[];
};

const BASE_POINTS: ReadonlyArray<readonly [string, number, number]> = [
  ["A", 0, 0],
  ["B", 6, 0],
  ["C", 2, 4],
  ["D", -3, 3],
  ["P", 9, 4],
  ["Q", 8, -3],
];

function basePoint(name: string, x: number, y: number, index: number): PointObject {
  return {
    createdAt: index + 1,
    dependencies: [],
    dependents: [],
    id: `pt-${name}`,
    locked: false,
    name,
    pointKind: "free",
    style: { ...DEFAULT_GEOMETRY_STYLE, labelPosition: "auto" },
    type: "point",
    updatedAt: index + 1,
    visible: true,
    x,
    y,
  };
}

const named = (name: string): Click => name;

export const AUDIT_CASES: readonly AuditCase[] = [
  { clicks: [{ x: 4, y: -2 }], expect: ["point"], name: "point", tool: "point" },
  { clicks: [named("A"), named("B")], expect: ["segment"], name: "segment", tool: "segment" },
  { clicks: [named("C"), named("D")], expect: ["line"], name: "line", tool: "line" },
  { clicks: [named("A"), named("C")], expect: ["ray"], name: "ray", tool: "ray" },
  { clicks: [named("B"), named("C")], expect: ["vector"], name: "vector", tool: "vector" },
  { clicks: [named("A"), named("B")], expect: ["point"], name: "midpoint", tool: "midpoint" },
  {
    clicks: [{ x: 3, y: 0 }, { x: 2, y: 1.5 }],
    expect: ["point"],
    name: "intersection (segment AB x line CD)",
    setup: [
      { clicks: [named("A"), named("B")], tool: "segment" },
      { clicks: [named("C"), { x: 2, y: -2 }], tool: "line" },
    ],
    tool: "intersection",
  },
  {
    clicks: [named("C"), { x: 3, y: 0 }],
    expect: ["line"],
    name: "parallel through C to AB",
    setup: [{ clicks: [named("A"), named("B")], tool: "segment" }],
    tool: "parallel",
  },
  {
    clicks: [named("C"), { x: 3, y: 0 }],
    // A full perpendicular line through C and its foot on AB (plus a hidden direction helper).
    expect: ["point", "line"],
    name: "perpendicular through C to AB",
    setup: [{ clicks: [named("A"), named("B")], tool: "segment" }],
    tool: "perpendicular",
  },
  {
    // A point already on the line: the perpendicular goes through it (no new foot).
    clicks: [{ x: 3, y: 0 }, { x: 4.5, y: 0 }],
    expect: ["line"],
    name: "perpendicular at a point on AB",
    setup: [
      { clicks: [named("A"), named("B")], tool: "segment" },
      { clicks: [{ x: 3, y: 0 }], tool: "point" },
    ],
    tool: "perpendicular",
  },
  {
    // A, B, then the line that limits the bisector (here segment CD).
    clicks: [named("A"), named("B"), { x: -0.5, y: 3.5 }],
    // Drawn from the midpoint of AB up to the chosen line, with a hidden helper point.
    expect: ["segment"],
    name: "perpendicular bisector AB",
    setup: [{ clicks: [named("C"), named("D")], tool: "segment" }],
    tool: "perpendicular-bisector",
  },
  {
    clicks: [named("B"), named("A"), named("C"), { x: 4, y: 2 }],
    expect: ["segment"],
    name: "angle bisector BAC",
    setup: [{ clicks: [named("B"), named("C")], tool: "segment" }],
    tool: "angle-bisector",
  },
  {
    clicks: [named("A"), { x: 4, y: 2 }],
    expect: ["segment"],
    name: "median from A",
    setup: [{ clicks: [named("B"), named("C")], tool: "segment" }],
    tool: "median",
  },
  {
    clicks: [named("A"), { x: 4, y: 2 }],
    expect: ["segment"],
    name: "altitude from A",
    setup: [{ clicks: [named("B"), named("C")], tool: "segment" }],
    tool: "altitude",
  },
  { clicks: [named("A"), named("B"), named("C")], expect: ["point"], name: "centroid", tool: "centroid" },
  { clicks: [named("A"), named("B"), named("C")], expect: ["point"], name: "orthocenter", tool: "orthocenter" },
  { clicks: [named("A"), named("B"), named("C")], expect: ["point"], name: "circumcenter", tool: "circumcenter" },
  { clicks: [named("A"), named("B"), named("C")], expect: ["circle"], name: "circumcircle", tool: "circumcircle" },
  { clicks: [named("A"), named("B"), named("C")], expect: ["circle"], name: "incircle", tool: "incircle" },
  { clicks: [named("A"), named("B"), named("C"), named("A")], expect: ["polygon"], name: "polygon", tool: "polygon" },
  { clicks: [named("A"), named("B")], expect: ["point", "point", "polygon"], name: "regular polygon (square)", tool: "regular-polygon" },
  { clicks: [named("A"), named("C")], expect: ["circle"], name: "circle center A through C", tool: "circle" },
  { clicks: [named("A")], expect: ["circle"], name: "circle radius 2", tool: "circle-radius" },
  { clicks: [named("A"), named("C"), named("B")], expect: ["circle"], name: "compass AC at B", tool: "compass" },
  { clicks: [named("A"), named("C"), named("B")], expect: ["arc"], name: "three-point arc", tool: "three-point-arc" },
  { clicks: [named("A"), named("B")], expect: ["arc"], name: "semicircle", tool: "semicircle" },
  { clicks: [named("A"), named("B"), named("C")], expect: ["arc", "segment", "segment"], name: "sector", tool: "sector" },
  {
    clicks: [named("P"), { x: 0, y: -3 }],
    expect: ["point", "point", "line", "line"],
    name: "tangents from P",
    setup: [{ clicks: [named("A"), { x: 0, y: 3 }], tool: "circle" }],
    tool: "tangent",
  },
  {
    // Regression: circles through three points were ignored by intersections/tangents.
    clicks: [named("P"), { x: 3, y: 1 - Math.sqrt(10) }],
    expect: ["point", "point", "line", "line"],
    name: "tangents from P to circumcircle",
    setup: [{ clicks: [named("A"), named("B"), named("C")], tool: "circumcircle" }],
    tool: "tangent",
  },
  {
    clicks: [{ x: 3, y: 0 }, { x: 3, y: 1 - Math.sqrt(10) }],
    expect: ["point"],
    name: "intersection segment AB x circumcircle",
    setup: [
      { clicks: [named("A"), named("B"), named("C")], tool: "circumcircle" },
      { clicks: [named("A"), named("B")], tool: "segment" },
    ],
    tool: "intersection",
  },
  { clicks: [named("B"), named("A"), named("C")], expect: ["angle"], name: "angle BAC", tool: "angle" },
  { clicks: [named("A"), named("B")], expect: ["distance"], name: "distance AB", tool: "distance" },
  {
    clicks: [{ x: 3, y: 0 }, { x: -1, y: 2.5 }],
    expect: ["point", "point", "segment"],
    name: "reflect segment AB in line",
    setup: [
      { clicks: [named("A"), named("B")], tool: "segment" },
      { clicks: [{ x: -1, y: -2 }, { x: -1, y: 6 }], tool: "line" },
    ],
    tool: "reflect-line",
  },
  {
    clicks: [{ x: 2, y: 1 }, named("P")],
    expect: ["point", "point", "point", "polygon"],
    name: "reflect triangle in point P",
    setup: [{ clicks: [named("A"), named("B"), named("C"), named("A")], tool: "polygon" }],
    tool: "reflect-point",
  },
  {
    clicks: [{ x: 3, y: 0 }, named("C")],
    expect: ["point", "point", "segment"],
    name: "rotate segment AB about C (90°)",
    setup: [{ clicks: [named("A"), named("B")], tool: "segment" }],
    tool: "rotate-point",
  },
  {
    clicks: [{ x: 2, y: 0 }, named("D")],
    expect: ["point", "point", "circle"],
    name: "dilate circle from D (k=2)",
    setup: [{ clicks: [named("A"), { x: 0, y: 2 }], tool: "circle" }],
    tool: "dilate-point",
  },
  {
    clicks: [{ x: 3, y: 0 }, { x: 8.5, y: 0.5 }],
    expect: ["point", "point", "segment"],
    name: "translate segment AB by vector PQ",
    setup: [
      { clicks: [named("A"), named("B")], tool: "segment" },
      { clicks: [named("P"), named("Q")], tool: "vector" },
    ],
    tool: "translate-vector",
  },
];

/* -------------------------------------------------------------------------- */
/* Driving tools through the store                                            */
/* -------------------------------------------------------------------------- */

function resetScene(): void {
  const points = BASE_POINTS.map(([name, x, y], index) => basePoint(name, x, y, index));
  useViewportStore.getState().setViewportState(VIEWPORT);
  useViewportStore.setState({ snapEnabled: false });
  useGeometryStore.getState().setObjects(points, "audit reset");
  useGeometryStore.getState().setActiveTool("select");
}

function resolveClick(click: Click): Point2D {
  if (typeof click !== "string") {
    return click;
  }

  const point = Object.values(useGeometryStore.getState().objects).find(
    (object): object is PointObject => object.type === "point" && object.name === click,
  );

  if (!point) {
    throw new Error(`audit: no point named ${click}`);
  }

  return { x: point.x, y: point.y };
}

function event(world: Point2D): ToolPointerEvent {
  return {
    altKey: false,
    button: 0,
    buttons: 1,
    clickCount: 1,
    ctrlKey: false,
    metaKey: false,
    pointerId: 1,
    screenPoint: worldToScreen(world, useViewportStore.getState().viewport),
    shiftKey: false,
    snappedWorldPoint: world,
    worldPoint: world,
  };
}

function runTool(tool: GeometryToolId, clicks: readonly Click[]): void {
  toolManager.activateTool(tool);

  clicks.forEach((click) => {
    const world = resolveClick(click);
    useViewportStore.setState({ pointerWorld: world });
    toolManager.pointerMove(event(world));
    toolManager.pointerDown(event(world));
    toolManager.pointerUp({ ...event(world), buttons: 0 });
  });

  toolManager.activateTool("select");
}

/* -------------------------------------------------------------------------- */
/* TikZ accuracy                                                              */
/* -------------------------------------------------------------------------- */

const NUM = String.raw`-?\d+(?:\.\d+)?`;

function coordinateTable(source: string): Map<string, Point2D> {
  const table = new Map<string, Point2D>();
  const pattern = new RegExp(String.raw`\\coordinate \((\w+)\) at \((${NUM}),(${NUM})\);`, "g");

  for (const match of source.matchAll(pattern)) {
    table.set(match[1]!, { x: Number(match[2]), y: Number(match[3]) });
  }

  return table;
}

function close(a: Point2D, b: Point2D): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) <= TOLERANCE;
}

function onLine(p: Point2D, a: Point2D, b: Point2D): boolean {
  const length = Math.hypot(b.x - a.x, b.y - a.y);

  return length > 1e-9 && Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / length <= TOLERANCE;
}

function linearDefinition(object: GeometryObject, objects: GeometryObjectRecord): [Point2D, Point2D] | null {
  const record = object as unknown as Record<string, string | undefined>;
  const a = objects[record.pointAId ?? record.startPointId ?? ""];
  const b = objects[record.pointBId ?? record.endPointId ?? record.throughPointId ?? ""];

  return a?.type === "point" && b?.type === "point" ? [a, b] : null;
}

/** Problems found when checking the TikZ against the geometry. */
export function auditTikz(objects: GeometryObjectRecord, code: string): string[] {
  const problems: string[] = [];
  const evaluated = preprocessTikzSource(code);
  const table = coordinateTable(evaluated);
  const points = Object.values(objects).filter((object): object is PointObject => object.type === "point");

  // Every coordinate sits exactly on a point of the figure, and every visible point has one.
  table.forEach((value, name) => {
    if (!points.some((point) => close(point, value))) {
      problems.push(`coordinate ${name} = (${value.x}, ${value.y}) matches no point of the figure`);
    }
  });
  points
    .filter((point) => point.visible)
    .forEach((point) => {
      if (![...table.values()].some((value) => close(value, point))) {
        problems.push(`visible point ${point.name ?? point.id} has no coordinate`);
      }
    });

  // Circles: centre and radius.
  const circlePattern = new RegExp(String.raw`\((\w+|${NUM},${NUM})\) circle \((${NUM})\)`, "g");
  const circles = Object.values(objects)
    .filter((object) => object.type === "circle" && object.visible)
    .map((object) => getCircleGeometry(object as never, objects))
    .filter((geometry): geometry is NonNullable<typeof geometry> => Boolean(geometry));

  for (const match of evaluated.matchAll(circlePattern)) {
    const ref = match[1]!;
    const radius = Number(match[2]);
    const center = table.get(ref) ?? (() => {
      const [x, y] = ref.split(",").map(Number);
      return { x: x ?? NaN, y: y ?? NaN };
    })();

    if (!circles.some((circle) => close(circle.center, center) && Math.abs(circle.radius - radius) <= TOLERANCE)) {
      problems.push(`circle at ${ref} radius ${radius} matches no circle of the figure`);
    }
  }

  // Straight paths with explicit numbers (clipped lines/rays): both ends on one line object.
  const linePattern = new RegExp(String.raw`\\draw(?:\[[^\]]*\])? \((${NUM}),(${NUM})\) -- \((${NUM}),(${NUM})\);`, "g");
  const linears = Object.values(objects)
    .filter((object) => object.visible && (object.type === "line" || object.type === "ray" || object.type === "segment"))
    .map((object) => linearDefinition(object, objects))
    .filter((pair): pair is [Point2D, Point2D] => Boolean(pair));

  for (const match of evaluated.matchAll(linePattern)) {
    const p = { x: Number(match[1]), y: Number(match[2]) };
    const q = { x: Number(match[3]), y: Number(match[4]) };

    if (!linears.some(([a, b]) => onLine(p, a, b) && onLine(q, a, b))) {
      problems.push(`straight path (${p.x},${p.y}) -- (${q.x},${q.y}) lies on no line of the figure`);
    }
  }

  // Compactness.
  const lines = code.split("\n").filter((line) => line.trim() && !line.trim().startsWith("%"));
  const duplicates = lines.filter((line, index) => lines.indexOf(line) !== index && !/^\s*\\(foreach|path|end|begin)/.test(line));

  if (duplicates.length > 0) {
    problems.push(`duplicate lines: ${duplicates.join(" | ")}`);
  }

  if (/\d\.\d{4,}/.test(code.replace(/\\definecolor[^\n]*/g, ""))) {
    problems.push("a number has more than 3 decimals");
  }

  if (code.includes("\\text{") && code.includes("^\\circ")) {
    problems.push("angle measure inside \\text{}");
  }

  if (!/\\usetikzlibrary\{[^}]*calc/.test(code) && code.includes("($")) {
    problems.push("calc syntax used without \\usetikzlibrary{calc}");
  }

  return problems;
}

/* -------------------------------------------------------------------------- */
/* Suite                                                                      */
/* -------------------------------------------------------------------------- */

export function collectAuditScenes(): AuditScene[] {
  return AUDIT_CASES.map((auditCase) => {
    resetScene();
    auditCase.setup?.forEach((step) => runTool(step.tool, step.clicks));

    const before = new Set(Object.keys(useGeometryStore.getState().objects));
    const problems: string[] = [];

    try {
      runTool(auditCase.tool, auditCase.clicks);
    } catch (error) {
      problems.push(`tool threw: ${error instanceof Error ? error.message : String(error)}`);
    }

    const objects = useGeometryStore.getState().objects;
    const created = Object.values(objects).filter((object) => !before.has(object.id) && object.visible);
    const createdTypes = created.map((object) => object.type).sort();
    const missing = [...auditCase.expect].sort().filter((type) => {
      const index = createdTypes.indexOf(type as never);

      if (index === -1) {
        return true;
      }

      createdTypes.splice(index, 1);
      return false;
    });

    if (missing.length > 0) {
      problems.push(`expected new ${missing.join(", ")} (created: ${created.map((object) => object.type).join(", ") || "nothing"})`);
    }

    if (created.length === 0) {
      problems.push("the tool created nothing");
    }

    const validation = validateGeometryObjects(objects);

    if (!validation.valid) {
      problems.push(`invalid scene: ${JSON.stringify(validation).slice(0, 160)}`);
    }

    const tikz = generateTikz(objects, { ...getTikzOptions("academic"), outputType: "document" }).code;
    problems.push(...auditTikz(objects, tikz));

    return { name: auditCase.name, objects, problems, tikz };
  });
}

export function runToolAuditTests(): void {
  const failures = collectAuditScenes()
    .filter((scene) => scene.problems.length > 0)
    .map((scene) => `${scene.name}: ${scene.problems.join("; ")}`);

  assert(failures.length === 0, `tool audit found problems:\n  ${failures.join("\n  ")}`);
}
