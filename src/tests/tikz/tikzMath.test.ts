import {
  DEFAULT_GEOMETRY_STYLE,
  computeAutoLabelAngle,
  type AngleObject,
  type GeometryObject,
  type GeometryObjectRecord,
  type PointObject,
  type PolygonObject,
  type SegmentObject,
} from "../../core/geometry";
import { generateTikz, parseTikz } from "../../core/tikz";
import { preprocessTikzSource } from "../../core/tikz/parser/TikzPreprocessor";
import { assert, assertEqual, assertIncludes } from "../assert";

/**
 * Mathematical conventions of the TikZ export. These are the rules a teacher would
 * check on a printed figure, so they are pinned down here.
 */

let sequence = 0;

function point(id: string, name: string, x: number, y: number, extra: Partial<PointObject> = {}): PointObject {
  sequence += 1;

  return {
    createdAt: sequence,
    dependencies: [],
    dependents: [],
    id,
    locked: false,
    name,
    pointKind: "free",
    style: DEFAULT_GEOMETRY_STYLE,
    type: "point",
    updatedAt: sequence,
    visible: true,
    x,
    y,
    ...extra,
  };
}

function segment(id: string, startPointId: string, endPointId: string): SegmentObject {
  sequence += 1;

  return {
    createdAt: sequence,
    dependencies: [startPointId, endPointId],
    dependents: [],
    endPointId,
    id,
    locked: false,
    startPointId,
    style: DEFAULT_GEOMETRY_STYLE,
    type: "segment",
    updatedAt: sequence,
    visible: true,
  };
}

function record(...objects: GeometryObject[]): GeometryObjectRecord {
  return Object.fromEntries(objects.map((object) => [object.id, object]));
}

export function runTikzMathTests(): void {
  assertCoordinatesAreOnePerLine();
  assertMidpointUsesCalc();
  assertProjectionUsesCalcAndIsDeclaredAfterItsInputs();
  assertRightAngleUsesAnglesLibrary();
  assertAngleMeasureCompiles();
  assertPolygonSidesAreNotDrawnTwice();
  assertSegmentsDoNotBecomePolygons();
  assertLabelsAvoidIncidentLines();
  assertCoincidentPointsShareOneCoordinate();
  assertManyPointsRoundTrip();
  assertPreprocessorEvaluatesCalc();
}

function triangle(): GeometryObjectRecord {
  return record(point("a", "A", 0, 3), point("b", "B", -2, 0), point("c", "C", 4, 0));
}

function assertCoordinatesAreOnePerLine(): void {
  const code = generateTikz(triangle(), "academic").code;

  assert(!/\\foreach[^\n]*\\coordinate/.test(code), "coordinates are not hidden inside \\foreach");
  assertIncludes(code, "\\coordinate (A) at (0,3);", "each coordinate has its own readable line");
}

function assertMidpointUsesCalc(): void {
  const objects = {
    ...triangle(),
    m: point("m", "M", 1, 0, {
      construction: { pointAId: "b", pointBId: "c", type: "midpoint" },
      dependencies: ["b", "c"],
      pointKind: "derived",
    }),
  };
  const code = generateTikz(objects, "academic").code;

  assertIncludes(code, "\\coordinate (M) at ($(B)!0.5!(C)$);", "midpoint is written as a construction");
  assertIncludes(code, "\\usetikzlibrary{calc", "calc is declared when calc syntax is used");
}

function assertProjectionUsesCalcAndIsDeclaredAfterItsInputs(): void {
  // H is created *before* B and C exist in creation order, but must be declared after them.
  const h = point("h", "H", 0, 0, {
    construction: { linePointAId: "b", linePointBId: "c", pointId: "a", type: "projection-point" },
    createdAt: 0,
    dependencies: ["a", "b", "c"],
    pointKind: "derived",
  });
  const code = generateTikz({ ...triangle(), h }, "academic").code;
  const hLine = code.indexOf("\\coordinate (H) at ($(B)!(A)!(C)$);");

  assert(hLine >= 0, "orthogonal projection is written as ($(B)!(A)!(C)$)");
  assert(code.indexOf("\\coordinate (C)") < hLine, "a constructed coordinate is declared after its inputs");
}

function assertRightAngleUsesAnglesLibrary(): void {
  const angle: AngleObject = {
    createdAt: 99,
    dependencies: ["b", "h", "a"],
    dependents: [],
    id: "angle",
    locked: false,
    pointAId: "a",
    pointCId: "b",
    radius: 0.5,
    showRightAngleMarker: true,
    style: { ...DEFAULT_GEOMETRY_STYLE, labelVisible: false },
    type: "angle",
    updatedAt: 99,
    vertexPointId: "h",
    visible: true,
  };
  const code = generateTikz({ ...triangle(), angle, h: point("h", "H", 0, 0) }, "academic").code;

  assertIncludes(code, "{right angle=A--H--B};", "right angles use the angles library");
  assert(!code.includes("!0.15cm!"), "no nested calc constructions for marks");
}

function assertAngleMeasureCompiles(): void {
  const angle: AngleObject = {
    createdAt: 99,
    dependencies: ["b", "a", "c"],
    dependents: [],
    id: "angle",
    locked: false,
    pointAId: "b",
    pointCId: "c",
    radius: 0.5,
    showLabel: true,
    showRightAngleMarker: false,
    style: DEFAULT_GEOMETRY_STYLE,
    type: "angle",
    updatedAt: 99,
    vertexPointId: "a",
    visible: true,
  };
  const code = generateTikz({ ...triangle(), angle }, "academic").code;

  assert(!code.includes("\\text{"), "angle measures never use \\text{..^\\circ} (does not compile)");
  assert(/"\$\d+\^\\circ\$"/.test(code), "angle measure is written in math mode as N^\\circ");
}

function assertPolygonSidesAreNotDrawnTwice(): void {
  const polygon: PolygonObject = {
    closed: true,
    createdAt: 50,
    dependencies: ["a", "b", "c"],
    dependents: [],
    id: "poly",
    locked: false,
    pointIds: ["a", "b", "c"],
    style: DEFAULT_GEOMETRY_STYLE,
    type: "polygon",
    updatedAt: 50,
    visible: true,
  };
  const code = generateTikz({ ...triangle(), ab: segment("ab", "a", "b"), poly: polygon }, "academic").code;

  assertIncludes(code, "\\draw (A) -- (B) -- (C) -- cycle;", "polygons are closed with cycle");
  assertEqual(code.split("(A) -- (B)").length - 1, 1, "a segment on a polygon side is drawn once");
}

function assertSegmentsDoNotBecomePolygons(): void {
  const objects = { ...triangle(), ab: segment("ab", "a", "b"), bc: segment("bc", "b", "c"), ca: segment("ca", "c", "a") };
  const code = generateTikz(objects, "academic").code;
  const parsed = parseTikz(code).objects;

  assert(!code.includes("cycle"), "three segments are a polyline, not a polygon");
  assertIncludes(code, "\\draw (A) -- (B) -- (C) -- (A);", "consecutive segments are merged into one polyline");
  assertEqual(parsed.filter((object) => object.type === "segment").length, 3, "the polyline reads back as three segments");
}

function assertLabelsAvoidIncidentLines(): void {
  const objects = record(
    point("o", "O", 0, 0),
    point("x", "X", 2, 0),
    point("y", "Y", 0, 2),
    segment("ox", "o", "x"),
    segment("oy", "o", "y"),
  );
  const o = objects.o as PointObject;

  assertEqual(computeAutoLabelAngle(o, objects), 225, "label goes into the largest free sector (opposite the two sides)");
}

function assertCoincidentPointsShareOneCoordinate(): void {
  const objects = { ...triangle(), a2: point("a2", "A", 0, 3) };
  const code = generateTikz(objects, "academic").code;

  assertEqual(code.split("\\coordinate").length - 1, 3, "coincident points are exported once");
}

function assertManyPointsRoundTrip(): void {
  // Regression: coordinates used to be grouped with \foreach, which the parser
  // could not read, so any figure with 2+ points lost its points on "Apply".
  const objects = { ...triangle(), ab: segment("ab", "a", "b") };
  const parsed = parseTikz(generateTikz(objects, "academic").code);

  assertEqual(parsed.objects.filter((object) => object.type === "point").length, 3, "all points survive a round trip");
  assert(!parsed.issues.some((issue) => issue.severity === "error"), "generated TikZ parses without errors");
}

function assertPreprocessorEvaluatesCalc(): void {
  const source = [
    "\\coordinate (A) at (0,0);",
    "\\coordinate (B) at (4,0);",
    "\\coordinate (M) at ($(A)!0.5!(B)$);",
    "\\coordinate (R) at ($(A)!1!90:(B)$);",
    "\\foreach \\p/\\g in {A/90,B/0} \\fill (\\p) circle (1.5pt) +(\\g:3mm) node{$\\p$};",
  ].join("\n");
  const output = preprocessTikzSource(source);

  assertIncludes(output, "\\coordinate (M) at (2,0);", "partway calc is evaluated");
  assertIncludes(output, "\\coordinate (R) at (0,4);", "rotation calc is evaluated");
  assertIncludes(output, "\\fill (B) circle (1.5pt) +(0:3mm) node{$B$};", "\\foreach loops are expanded");
}
