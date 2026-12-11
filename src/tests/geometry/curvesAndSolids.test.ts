import { useGeometryStore } from "../../app/store/geometryStore";
import { runCommand } from "../../core/commands/commandLine";
import { solidEdges, SOLIDS } from "../../core/commands/solids";
import {
  DEFAULT_GEOMETRY_STYLE,
  evaluateExpression,
  evaluateFunction,
  sampleFunctionGraph,
  sampleLocus,
  toPgfFunction,
  type CircleObject,
  type FunctionGraphObject,
  type GeometryObjectRecord,
  type LocusObject,
  type PointObject,
  type SegmentObject,
} from "../../core/geometry";
import { generateTikz } from "../../core/tikz";
import { assert, assertEqual, assertIncludes } from "../assert";

const base = { createdAt: 1, dependents: [] as string[], locked: false, style: DEFAULT_GEOMETRY_STYLE, updatedAt: 1, visible: true };

export function runCurvesAndSolidsTests(): void {
  // Function expressions
  assertEqual(evaluateFunction("x^2 - 2x + 1", 3), 4, "x^2 - 2x + 1 at 3");
  assert(Math.abs(evaluateFunction("y = sin(x)", Math.PI / 2)! - 1) < 1e-12, "sin in radians for graphs");
  assertEqual(evaluateFunction("1/x", 0), null, "1/0 undefined");
  assertEqual(evaluateExpression("sin(30)"), 0.5 + (Math.sin(Math.PI / 6) - 0.5), "coordinates keep degrees");
  assertEqual(toPgfFunction("x^2 - 2x"), "(\\x)^2-2*(\\x)", "pgf form, x parenthesised");
  assertEqual(toPgfFunction("sin(2x)"), "sin((2*(\\x)) r)", "radians in pgfmath");
  assertEqual(toPgfFunction("exp(x)"), "exp((\\x))", "exp keeps its x");

  const tan: FunctionGraphObject = { ...base, dependencies: [], expression: "tan(x)", id: "g", type: "function-graph", xMax: 4, xMin: -1 };
  assert(sampleFunctionGraph(tan).length >= 2, "tan x is split at its pole");

  // Locus: midpoint of AM, M on a circle of radius 2 -> circle of radius 1 centred at the midpoint of AO.
  const objects: GeometryObjectRecord = {
    A: { ...base, dependencies: [], id: "A", name: "A", pointKind: "free", type: "point", x: 4, y: 0 },
    O: { ...base, dependencies: [], id: "O", name: "O", pointKind: "free", type: "point", x: 0, y: 0 },
    c: { ...base, centerPointId: "O", circleKind: "center-radius", dependencies: ["O"], id: "c", radius: 2, type: "circle" } as CircleObject,
    M: { ...base, construction: { objectId: "c", type: "point-on-object" }, dependencies: ["c"], id: "M", name: "M", pointKind: "derived", type: "point", x: 2, y: 0 },
    N: { ...base, construction: { pointAId: "A", pointBId: "M", type: "midpoint" }, dependencies: ["A", "M"], id: "N", name: "N", pointKind: "derived", type: "point", x: 3, y: 0 },
  } as GeometryObjectRecord;
  const locus: LocusObject = { ...base, dependencies: ["N", "M"], driverPointId: "M", id: "L", tracedPointId: "N", type: "locus" };
  const traced = sampleLocus(locus, objects).flat();

  assert(traced.length > 50, "locus sampled");
  assert(traced.every((p) => Math.abs(Math.hypot(p.x - 2, p.y) - 1) < 1e-6), "locus is the circle centre (2,0), radius 1");
  const locusTikz = generateTikz({ ...objects, L: locus }, "academic").code;
  assertIncludes(locusTikz, "plot coordinates", "locus exported as a plot");

  // Solids: hidden edges
  const cube = SOLIDS["hình lập phương"]![0]([2]);
  const hiddenCube = solidEdges(cube).filter((edge) => edge.hidden).map((edge) => `${cube.names[edge.a]}${cube.names[edge.b]}`);
  assertEqual(hiddenCube.sort().join(","), "AD,CD,DD'", "cube: the three edges at the back corner D are hidden");
  const pyramid = SOLIDS["chóp tứ giác đều"]![0]([4, 3]);
  const hiddenPyramid = solidEdges(pyramid).filter((edge) => edge.hidden).map((edge) => `${pyramid.names[edge.a]}${pyramid.names[edge.b]}`);
  assertEqual(hiddenPyramid.length, 3, "square pyramid: three hidden edges");
  assert(hiddenPyramid.every((edge) => edge.includes("D")), "they all meet at the back vertex D");
  assertEqual(solidEdges(SOLIDS["lăng trụ tam giác đều"]![0]([3, 4])).length, 9, "triangular prism has 9 edges");

  // Commands
  useGeometryStore.getState().clearProject();
  assert(runCommand("hình lập phương 2").ok, "cube command");
  assert(runCommand("chop tu giac deu 4 3").ok, "pyramid command without accents");
  assert(runCommand("y = x^2 - 2x - 1 x từ -2 đến 4").ok, "graph command with a domain");
  assert(!runCommand("y = x^").ok, "bad formula refused");
  const all = useGeometryStore.getState().objects;
  const segments = Object.values(all).filter((o): o is SegmentObject => o.type === "segment");
  assertEqual(segments.filter((s) => s.style.dash === "dashed").length, 6, "3 + 3 dashed hidden edges");
  assert(Object.values(all).some((o): o is PointObject => o.type === "point" && o.name === "A1"), "second solid gets A1, B1… names");
  const tikz = generateTikz(all, "academic").code;
  assertIncludes(tikz, "dashed", "hidden edges dashed in TikZ");
  assertIncludes(tikz, "plot (\\x, {(\\x)^2-2*(\\x)-1})", "graph exported as a formula");
  assertIncludes(tikz, "node[below left] {$x$}", "axes added for graphs");
  assertIncludes(tikz, "domain=-2:4", "with its domain");
}
