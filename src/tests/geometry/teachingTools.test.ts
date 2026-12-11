import { useGeometryStore } from "../../app/store/geometryStore";
import { runCommand } from "../../core/commands/commandLine";
import { markSelectionEqual } from "../../core/commands/markEqual";
import { requestValues } from "../../core/dialogs/dialogService";
import { exactMeasure, expressionToLatex, formatMeasure, type PointObject, type SegmentObject } from "../../core/geometry";
import { generateTikz } from "../../core/tikz";
import { assert, assertEqual, assertIncludes } from "../assert";

function reset(): void {
  useGeometryStore.getState().clearProject();
}

function points(): PointObject[] {
  return Object.values(useGeometryStore.getState().objects).filter((o): o is PointObject => o.type === "point");
}

function pointNamed(name: string): PointObject {
  const found = points().find((point) => point.name === name);

  assert(found !== undefined, `point ${name} exists`);
  return found!;
}

export function runTeachingToolsTests(): void {
  // 1. Exact measurements
  assertEqual(exactMeasure(Math.sqrt(12))?.expression, "2*sqrt(3)", "√12 = 2√3");
  assertEqual(exactMeasure(Math.sqrt(2) / 2)?.expression, "sqrt(2)/2", "√2/2");
  assertEqual(exactMeasure(1 / 3)?.expression, "1/3", "1/3 kept as a fraction");
  assertEqual(exactMeasure(12.5), null, "12.5 stays decimal");
  assertEqual(exactMeasure(Math.sqrt(2.05)), null, "√205/10 is too ugly: decimal");
  assertEqual(formatMeasure(Math.sqrt(12), 2).text, "2√3", "display");
  assertEqual(formatMeasure(Math.sqrt(12), 2).latex, "2\\sqrt{3}", "LaTeX");
  assertEqual(formatMeasure(Math.sqrt(12), 2, false).text, "3.46", "exact display off");
  assertEqual(expressionToLatex("2*sqrt(3)/3"), "\\frac{2\\sqrt{3}}{3}", "fraction LaTeX");

  // 3. Point command
  reset();
  assert(runCommand("A(1; √3)").ok, "A(1; √3)");
  assert(runCommand("B = (4, 0)").ok, "B = (4, 0)");
  assert(runCommand("(1/2; -1)").ok, "unnamed point");
  assert(!runCommand("A(0;0)").ok, "duplicate name refused");
  assert(!runCommand("C(1)").ok, "one coordinate refused");
  assert(Math.abs(pointNamed("A").y - Math.sqrt(3)) < 1e-12, "A.y = √3");
  assertEqual(pointNamed("A").exactY, "sqrt(3)", "exact kept");

  // 4. Ratio division
  assert(runCommand("M chia AB 1:2").ok, "M chia AB 1:2");
  const m = pointNamed("M");
  assert(Math.abs(m.x - 2) < 1e-12 && Math.abs(m.y - (2 * Math.sqrt(3)) / 3) < 1e-12, "AM:MB = 1:2");
  assert(runCommand("N chia ngoài AB 3:1").ok, "external division");
  assert(Math.abs(pointNamed("N").x - 5.5) < 1e-12, "external: AN:NB = 3:1");
  assert(!runCommand("P chia AZ 1:1").ok, "unknown point refused");
  const ratioTikz = generateTikz(useGeometryStore.getState().objects, "academic").code;
  assertIncludes(ratioTikz, "($(A)!1/3!(B)$)", "ratio exported as a fraction");
  assertIncludes(ratioTikz, "(1,{sqrt(3)})", "exact coordinate exported");

  // 5. Shapes
  reset();
  assert(runCommand("tam giác đều 4").ok, "equilateral triangle");
  const c = pointNamed("C");
  assertEqual(c.exactY, "2*sqrt(3)", "apex at 2√3");
  assert(runCommand("hinh vuong 2").ok, "accent-free alias");
  assert(runCommand("thang cân 6 3 2").ok, "isosceles trapezoid");
  assert(!runCommand("thang cân 3 6 2").ok, "trapezoid bases checked");
  assert(runCommand("thoi 4 60").ok, "rhombus");
  const polygons = Object.values(useGeometryStore.getState().objects).filter((o) => o.type === "polygon");
  assertEqual(polygons.length, 4, "four polygons");
  const xs = points().map((point) => point.x);
  assert(Math.max(...xs) > 10, "shapes are placed side by side, not on top of each other");
  const shapeTikz = generateTikz(useGeometryStore.getState().objects, "academic").code;
  assertIncludes(shapeTikz, "(2,{2*sqrt(3)})", "triangle apex in TikZ");

  // 2. Equality marks
  reset();
  runCommand("tam giác cân 6 4");
  const store = useGeometryStore.getState();
  const [a, b, apex] = ["A", "B", "C"].map(pointNamed) as [PointObject, PointObject, PointObject];
  const segment = (id: string, from: PointObject, to: PointObject): SegmentObject => ({
    createdAt: 1, dependencies: [from.id, to.id], dependents: [], endPointId: to.id, id, locked: false, startPointId: from.id,
    style: { dash: "solid", fill: "transparent", fillOpacity: 0, labelVisible: false, pointSize: 5, stroke: "#000", strokeOpacity: 1, strokeWidth: 2 } as SegmentObject["style"],
    type: "segment", updatedAt: 1, visible: true,
  });
  store.addObject(segment("s1", a, apex));
  store.addObject(segment("s2", b, apex));
  useGeometryStore.getState().setSelectedObjects(["s1", "s2"]);
  assertEqual(markSelectionEqual(), 1, "first mark is one tick");
  const objects = useGeometryStore.getState().objects;
  assertEqual((objects.s1 as SegmentObject).equalMark, 1, "s1 marked");
  assertEqual((objects.s2 as SegmentObject).equalMark, 1, "s2 marked");
  assertIncludes(generateTikz(objects, "academic").code, "\\path[tick1]", "ticks exported");
  assertEqual(markSelectionEqual(), 0, "running again clears");

  // 6. Dialogs fall back to defaults without a UI
  let received: Record<string, string> | null = null;
  requestValues({ fields: [{ defaultValue: "7", key: "n", label: "n" }], title: "t" }, (values) => {
    received = values;
  });
  assertEqual((received as Record<string, string> | null)?.n, "7", "defaults used synchronously");
}
