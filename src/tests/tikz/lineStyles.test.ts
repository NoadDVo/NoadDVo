import {
  DEFAULT_GEOMETRY_STYLE,
  type GeometryObjectRecord,
  type GeometryStyle,
  type LineObject,
  type PathLabel,
  type PointObject,
  type SegmentObject,
} from "../../core/geometry";
import { generateTikz } from "../../core/tikz";
import { generateTkzEuclide } from "../../core/tikz/TkzEuclideGenerator";
import { pathLabelTex } from "../../core/tikz/TikzPathLabel";
import { assert, assertEqual, assertIncludes } from "../assert";

function point(id: string, name: string, x: number, y: number): PointObject {
  return { createdAt: 1, dependencies: [], dependents: [], id, locked: false, name, pointKind: "free", style: DEFAULT_GEOMETRY_STYLE, type: "point", updatedAt: 1, visible: true, x, y };
}

function segment(style: Partial<GeometryStyle>, pathLabel?: PathLabel): SegmentObject {
  return {
    createdAt: 2, dependencies: ["a", "b"], dependents: [], endPointId: "b", id: "ab", locked: false, name: "AB",
    startPointId: "a", style: { ...DEFAULT_GEOMETRY_STYLE, ...style }, type: "segment", updatedAt: 2, visible: true, pathLabel,
  };
}

function scene(seg: SegmentObject): GeometryObjectRecord {
  return { a: point("a", "A", 0, 0), b: point("b", "B", 4, 1), ab: seg };
}

export function runLineStylesTests(): void {
  // Double-headed arrow, like a two-ended vector.
  const both = generateTikz(scene(segment({ arrowStart: "stealth", arrowEnd: "stealth" })), "academic").code;
  assertIncludes(both, "{Stealth}-{Stealth}", "double-headed segment uses arrows.meta tips at both ends");
  assertIncludes(both, "arrows.meta", "arrows.meta library is announced");
  assertIncludes(both, "(A) -- (B)", "arrowed segment drawn from A to B");

  const one = generateTikz(scene(segment({ arrowEnd: "latex" })), "academic").code;
  assertIncludes(one, "-{Latex}", "end-only arrow");

  const bars = generateTikz(scene(segment({ arrowStart: "bar", arrowEnd: "bar" })), "academic").code;
  assertIncludes(bars, "{Bar}-{Bar}", "dimension-style bars at both ends");

  // New dash styles.
  for (const [dash, tikz] of [["dashdot", "dash dot"], ["densely-dashed", "densely dashed"], ["loosely-dashed", "loosely dashed"]] as const) {
    assertIncludes(generateTikz(scene(segment({ dash })), "academic").code, tikz, `dash style ${dash}`);
  }

  // Text on a line: plain TikZ node on the path, rotated with it.
  const labelled = generateTikz(scene(segment({}, { text: "2√3", pos: 0.5, side: "above", sloped: true })), "academic").code;
  assertIncludes(labelled, "\\path (A) -- (B) node[midway, above, sloped] {$2\\sqrt{3}$};", "path label with sloped node");

  const below = generateTikz(scene(segment({}, { text: "đường kính", pos: 0.25, side: "below", sloped: false })), "academic").code;
  assertIncludes(below, "node[pos=0.25, below] {đường kính}", "prose label stays text, pos and side kept");

  const empty = generateTikz(scene(segment({}, { text: "  ", pos: 0.5, side: "above", sloped: true })), "academic").code;
  assert(!empty.includes("\\path (A) -- (B) node"), "empty label exports nothing");

  assertEqual(pathLabelTex("a"), "$a$", "single letter becomes math");
  assertEqual(pathLabelTex("$x+1$"), "$x+1$", "explicit math kept");
  assertEqual(pathLabelTex("d_1"), "$d_1$", "subscript is math");

  // Line through two points with a label.
  const line: LineObject = {
    createdAt: 3, dependencies: ["a", "b"], dependents: [], id: "d", locked: false, name: "d", pointAId: "a", pointBId: "b",
    style: { ...DEFAULT_GEOMETRY_STYLE, arrowEnd: "stealth" }, type: "line", updatedAt: 3, visible: true,
    pathLabel: { text: "d", pos: 0.9, side: "above", sloped: true },
  };
  const lineCode = generateTikz({ a: point("a", "A", 0, 0), b: point("b", "B", 4, 1), d: line }, "academic").code;
  assertIncludes(lineCode, "-{Stealth}", "line arrow");
  assertIncludes(lineCode, "node[pos=0.9, above, sloped] {$d$}", "line label");

  // tkz-euclide equivalents.
  const tkz = generateTkzEuclide(scene(segment({ arrowStart: "stealth", arrowEnd: "stealth" }, { text: "a", pos: 0.5, side: "above", sloped: true })));
  assertIncludes(tkz, "\\tkzDrawSegment[{Stealth}-{Stealth}](A,B)", "tkz double arrow");
  assertIncludes(tkz, "\\tkzLabelSegment[above,sloped](A,B){$a$}", "tkz label on segment");
}
