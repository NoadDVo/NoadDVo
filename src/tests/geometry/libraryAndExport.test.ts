import { useGeometryStore } from "../../app/store/geometryStore";
import { runCommand } from "../../core/commands/commandLine";
import { createSolid } from "../../core/commands/solids";
import { buildConstructionSteps, objectIdsUpToStep, type PointObject, type SegmentObject } from "../../core/geometry";
import { generateTikz } from "../../core/tikz";
import { fitCircularArc } from "../../core/tikz/exporters/RegionExporter";
import { insertUserTemplate, LESSON_TEMPLATES, listUserTemplates, saveUserTemplate } from "../../core/templates/templateLibrary";
import { assert, assertEqual, assertIncludes } from "../assert";

function reset(): void {
  useGeometryStore.getState().clearProject();
}

function pointNames(): string[] {
  return Object.values(useGeometryStore.getState().objects)
    .filter((o): o is PointObject => o.type === "point" && o.visible)
    .map((p) => p.name ?? "");
}

export function runLibraryAndExportTests(): void {
  // 11. tkz-euclide
  reset();
  const euler = LESSON_TEMPLATES.find((t) => t.id === "euler-line")!;
  assert(euler.build().ok, "Euler template builds");
  const tkz = generateTikz(useGeometryStore.getState().objects, "tkz-euclide").code;
  assertIncludes(tkz, "\\tkzDefTriangleCenter[centroid](A,B,C) \\tkzGetPoint{G}", "centroid as a tkz macro");
  assertIncludes(tkz, "\\tkzDefTriangleCenter[ortho](A,B,C) \\tkzGetPoint{H}", "orthocenter as a tkz macro");
  assertIncludes(tkz, "\\tkzDrawCircle(O,A)", "circumcircle through A");
  assertIncludes(tkz, "\\tkzDrawPolygon(A,B,C)", "triangle");
  assertIncludes(tkz, "\\tkzLabelPoints", "labels");

  reset();
  runCommand("tam giác đều 4");
  runCommand("M chia AB 1:2");
  const tkz2 = generateTikz(useGeometryStore.getState().objects, "tkz-euclide").code;
  assertIncludes(tkz2, "\\tkzDefPoint(2,{2*sqrt(3)}){C}", "exact apex");
  assertIncludes(tkz2, "homothety=center A ratio 1/3", "ratio point as a homothety");

  // 12. Sampled circles become arcs
  const quarter = Array.from({ length: 12 }, (_, i) => {
    const t = (Math.PI / 2) * (i / 11);
    return { x: 2 * Math.cos(t), y: 2 * Math.sin(t) };
  });
  assertEqual(fitCircularArc(quarter), "arc[start angle=0, end angle=90, radius=2]", "quarter circle recognised");
  assertEqual(fitCircularArc(quarter.map((p) => ({ x: p.x * 1.5, y: p.y }))), null, "an ellipse is not an arc");

  // 15. Construction steps
  reset();
  const altitudes = LESSON_TEMPLATES.find((t) => t.id === "altitudes")!;
  altitudes.build();
  const steps = buildConstructionSteps(useGeometryStore.getState().objects);
  assert(steps.length >= 2, "triangle and altitudes are separate steps");
  assert(steps.some((step) => step.description.includes("D là hình chiếu của A lên BC")), "projection described in Vietnamese");
  assert(steps.some((step) => step.description.includes("trực tâm")), "orthocenter described");
  assertEqual(objectIdsUpToStep(steps, 1)!.size, steps[0]!.objectIds.length, "replay limit keeps the first step only");
  assertEqual(objectIdsUpToStep(steps, null), null, "no limit shows everything");

  // 16. Lesson templates all build
  for (const template of LESSON_TEMPLATES) {
    reset();
    assert(template.build().ok, `template "${template.name}" builds`);
    useGeometryStore.getState().undo();
    assertEqual(Object.keys(useGeometryStore.getState().objects).length, 0, `template "${template.name}" is one undo step`);
  }

  // Familiar solids: extra lines are dashed unless they lie on a visible face.
  reset();
  createSolid("chóp tứ giác đều có đường cao", [4, 3.5]);
  const segs = Object.values(useGeometryStore.getState().objects).filter((o) => o.type === "segment") as SegmentObject[];
  const pts = useGeometryStore.getState().objects;
  const nameOf = (id: string) => (pts[id] as PointObject).name;
  const dash = (a: string, b: string) => segs.find((s) => [nameOf(s.startPointId), nameOf(s.endPointId)].sort().join("") === [a, b].sort().join(""))?.style.dash;
  assertEqual(dash("S", "O"), "dashed", "height SO is inside: dashed");
  assertEqual(dash("A", "C"), "dashed", "base diagonal: dashed");
  assertEqual(dash("S", "A"), "solid", "front lateral edge: solid");
  assertEqual(dash("S", "D"), "dashed", "back lateral edge: dashed");
  reset();
  createSolid("chóp sa vuông góc", [3, 4]);
  assert(Object.values(useGeometryStore.getState().objects).some((o) => o.type === "angle"), "right-angle marks for SA ⊥ base");

  // Round solids: back half of the base dashed.
  reset();
  assert(runCommand("hình nón 2 4").ok, "cone command");
  const arcs = Object.values(useGeometryStore.getState().objects).filter((o) => o.type === "elliptical-arc");
  assertEqual(arcs.length, 2, "base ellipse in two halves");
  assertEqual(arcs.filter((o) => o.style.dash === "dashed").length, 1, "one half dashed");
  assert(runCommand("hinh tru 2 4").ok && runCommand("khối cầu 2").ok, "cylinder and sphere commands");

  // User templates: save, insert with new ids, unique names, placed beside.
  const memory = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => void memory.set(key, value),
  };
  reset();
  runCommand("tam giác đều 4");
  assert(saveUserTemplate("Tam giác đều").ok, "template saved");
  const saved = listUserTemplates()[0]!;
  assertEqual(saved.name, "Tam giác đều", "saved name");
  assert(insertUserTemplate(saved).ok, "template inserted");
  const names = pointNames();
  assertEqual(names.filter((n) => n === "A").length, 1, "no duplicate A");
  assert(names.includes("A1") && names.includes("C1"), "inserted copy renamed A1, B1, C1");
  const all = Object.values(useGeometryStore.getState().objects);
  assertEqual(all.filter((o) => o.type === "polygon").length, 2, "two triangles");
  assertEqual(new Set(all.map((o) => o.id)).size, all.length, "ids are unique");
  const copyA = all.find((o): o is PointObject => o.type === "point" && o.name === "A1")!;
  assert(copyA.x >= 5, "copy placed to the right");
  delete (globalThis as { localStorage?: unknown }).localStorage;
}
