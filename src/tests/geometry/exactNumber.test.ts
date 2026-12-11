import {
  DEFAULT_GEOMETRY_STYLE,
  evaluateExpression,
  exactIfCurrent,
  niceCoordinate,
  normalizeExpression,
  prettyExpression,
  recognizeNiceNumber,
  roundToStep,
  type GeometryObjectRecord,
  type PointObject,
} from "../../core/geometry";
import { generateTikz, parseTikz } from "../../core/tikz";
import { assert, assertEqual, assertIncludes } from "../assert";

function point(id: string, name: string, x: number, y: number, exact?: { x?: string; y?: string }): PointObject {
  return {
    createdAt: 1,
    dependencies: [],
    dependents: [],
    exactX: exact?.x,
    exactY: exact?.y,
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

const near = (a: number | null, b: number, message: string) =>
  assert(a !== null && Math.abs(a - b) < 1e-9, `${message}: got ${a}, expected ${b}`);

export function runExactNumberTests(): void {
  // Teacher-style input
  near(evaluateExpression("√3"), Math.sqrt(3), "√3");
  near(evaluateExpression("2√3"), 2 * Math.sqrt(3), "2√3");
  near(evaluateExpression("2√2/3"), (2 * Math.sqrt(2)) / 3, "2√2/3");
  near(evaluateExpression("căn(5)/2"), Math.sqrt(5) / 2, "căn(5)/2");
  near(evaluateExpression("-3/7"), -3 / 7, "-3/7");
  near(evaluateExpression("π/4"), Math.PI / 4, "π/4");
  near(evaluateExpression("cos(30)"), Math.sqrt(3) / 2, "cos in degrees like pgfmath");
  near(evaluateExpression("1,5"), 1.5, "decimal comma");
  near(evaluateExpression("\\frac{\\sqrt{3}}{2}"), Math.sqrt(3) / 2, "LaTeX input");
  near(evaluateExpression("2^3-1"), 7, "power");
  assertEqual(evaluateExpression("sqrt(3"), null, "unbalanced parentheses rejected");
  assertEqual(evaluateExpression("alert(1)"), null, "unknown identifiers rejected");
  assertEqual(evaluateExpression("1/0"), null, "infinite rejected");
  assertEqual(normalizeExpression("2√3"), "2*sqrt(3)", "pgfmath form");

  // Recognition
  assertEqual(recognizeNiceNumber(1.7320508)?.expression, "sqrt(3)", "√3 recognised");
  assertEqual(recognizeNiceNumber(0.8660254)?.expression, "sqrt(3)/2", "√3/2 recognised");
  assertEqual(recognizeNiceNumber(-2.8284271)?.expression, "-2*sqrt(2)", "-2√2 recognised");
  assertEqual(recognizeNiceNumber(0.4285714)?.expression, "3/7", "3/7 recognised");
  assertEqual(recognizeNiceNumber(4.0004)?.expression, "4", "integer recognised");
  assertEqual(recognizeNiceNumber(1.2874), null, "random decimal is not forced to a surd");

  // Rounding
  assertEqual(roundToStep(0.30000000000000004, 0.1), 0.3, "no float noise");
  assertEqual(roundToStep(-6.896, 0.1), -6.9, "screenshot value -6.896 -> -6.9");
  assertEqual(roundToStep(1.812, 0.5), 2, "step 0.5");
  assertEqual(niceCoordinate(1.734).expression, "sqrt(3)", "nice prefers √3 within 0.01");
  assertEqual(niceCoordinate(-2.757).expression, "-2.8", "nice falls back to 0.1");
  assertEqual(prettyExpression("2*sqrt(2)/3"), "2√2/3", "pretty");

  // Dragging drops the exact form
  assertEqual(exactIfCurrent("sqrt(3)", Math.sqrt(3)), "sqrt(3)", "still exact");
  assertEqual(exactIfCurrent("sqrt(3)", 1.8), null, "stale exact dropped");

  // TikZ: exact coordinates are exported and read back
  const objects: GeometryObjectRecord = {
    a: point("a", "A", 0, 0),
    b: point("b", "B", 2 * Math.sqrt(3), 0, { x: "2*sqrt(3)" }),
    c: point("c", "C", Math.sqrt(3), 3 / 7, { x: "sqrt(3)", y: "3/7" }),
    d: point("d", "D", 1.8, 1, { x: "sqrt(3)" }),
  };
  const code = generateTikz(objects, "academic").code;

  assertIncludes(code, "({2*sqrt(3)},0)", "B exported with exact x");
  assertIncludes(code, "({sqrt(3)},{3/7})", "C exported with exact x and y");
  assertIncludes(code, "(1.8,1)", "stale exact value ignored after a drag");

  const parsed = parseTikz(code);
  const back = parsed.objects.filter((object): object is PointObject => object.type === "point");
  const c = back.find((object) => object.name === "C");

  assert(c !== undefined, "C read back from TikZ");
  assert(Math.abs(c!.x - Math.sqrt(3)) < 1e-5, "C.x read back");
  assert(Math.abs(c!.y - 3 / 7) < 1e-5, "C.y read back");
}
