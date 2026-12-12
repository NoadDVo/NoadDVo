import { requiredTikzLibraries, wrapTikzInStandaloneDocument } from "../../core/export/ExportTex";
import { assert, assertIncludes } from "../assert";
import { unicodeMathToTex } from "../../core/tikz/TikzUnicode";
import { pathLabelTex } from "../../core/tikz/TikzPathLabel";

export function runDocumentWrapperTests(): void {
  // Unicode math shown on the canvas must become pdfLaTeX-safe math.
  assert(unicodeMathToTex("F₁") === "F_{1}", "subscript digits become _{n}");
  assert(unicodeMathToTex("Δ") === "\\Delta", "Greek capital becomes a macro");
  assert(pathLabelTex("Δ") === "$\\Delta$", "a Greek label is math, not prose");
  assert(pathLabelTex("cạnh huyền") === "cạnh huyền", "Vietnamese words stay text");
  assertIncludes(wrapTikzInStandaloneDocument("\\begin{tikzpicture}\\node {cạnh};\\end{tikzpicture}"), "\\usepackage[utf8]{vietnam}", "Vietnamese text loads vietnam");
  assert(!wrapTikzInStandaloneDocument("\\begin{tikzpicture}\\node {$\\Delta$};\\end{tikzpicture}").includes("vietnam"), "no vietnam package without Vietnamese text");

  // The exact snippet that failed for the user: angle pics need the angles library.
  const snippet = [
    "% Preamble: \\usetikzlibrary{calc,angles}",
    "\\begin{tikzpicture}",
    "\\coordinate (A) at (1,0);",
    "\\pic[draw, angle radius=4mm] {angle=C--A--D};",
    "\\pic[draw, angle radius=2.5mm] {right angle=B--G--C};",
    "\\end{tikzpicture}",
  ].join("\n");
  const doc = wrapTikzInStandaloneDocument(snippet);

  assertIncludes(doc, "\\usetikzlibrary{calc,angles,arrows.meta,intersections}", "document loads the announced angles library");
  assert(!doc.includes("% Preamble:"), "preamble hint is not left inside the document body");
  assert(doc.indexOf("\\usetikzlibrary") < doc.indexOf("\\begin{document}"), "libraries are in the preamble");

  // Hand-edited snippets without the hint still get what their commands use.
  assert(requiredTikzLibraries("\\pic[draw] {angle=A--B--C};").includes("angles"), "angles detected from \\pic");
  assert(requiredTikzLibraries("\\path[pattern={Lines[angle=45]}] (A) circle (1);").includes("patterns.meta"), "patterns detected");
  assert(requiredTikzLibraries("\\draw[postaction=decorate, decoration={markings}] (A)--(B);").includes("decorations.markings"), "markings detected");

  // tkz-euclide output gets its own package.
  const tkz = wrapTikzInStandaloneDocument("% \\usepackage{tkz-euclide}\n\\begin{tikzpicture}\n\\tkzDefPoints{0/0/A}\n\\end{tikzpicture}");
  assertIncludes(tkz, "\\usepackage{tkz-euclide}", "tkz-euclide package loaded");
}

import { DEFAULT_GEOMETRY_STYLE, type AngleObject, type GeometryObjectRecord, type PointObject } from "../../core/geometry";
import { generateTikz } from "../../core/tikz";
import { useGeometryStore } from "../../app/store/geometryStore";
import { runCommand } from "../../core/commands/commandLine";

function pt(id: string, x: number, y: number): PointObject {
  return { createdAt: 1, dependencies: [], dependents: [], id, locked: false, name: id, pointKind: "free", style: DEFAULT_GEOMETRY_STYLE, type: "point", updatedAt: 1, visible: true, x, y };
}

export function runMarkConsistencyTests(): void {
  // A right angle drawn in a projection (45° on paper) is marked, not measured.
  const angle: AngleObject = {
    createdAt: 2, dependencies: ["S", "A", "D"], dependents: [], id: "ang", locked: false, pointAId: "S", pointCId: "D", radius: 0.3,
    showRightAngleMarker: true, style: DEFAULT_GEOMETRY_STYLE, type: "angle", updatedAt: 2, vertexPointId: "A", visible: true,
  };
  const scene: GeometryObjectRecord = { S: pt("S", 0, 4), A: pt("A", 0, 0), D: pt("D", 1, 1), ang: angle };
  const code = generateTikz(scene, "academic").code;
  assertIncludes(code, "{right angle=", "marked right angle exported as a square");
  assert(!/45\^\\circ|135\^\\circ/.test(code), "no projected degree label next to a marked right angle");

  // Graphs with a pole stay a sensible height.
  useGeometryStore.getState().clearProject();
  runCommand("y = (x+1)/(x-1) x từ -4 đến 5");
  const graph = generateTikz(useGeometryStore.getState().objects, "academic").code;
  const yAxis = graph.match(/\\draw\[->\] \(0,(-?[\d.]+)\) -- \(0,(-?[\d.]+)\)/);
  assert(Boolean(yAxis) && Number(yAxis![2]) - Number(yAxis![1]) <= 16, "rational graph is cut near its asymptote");
  useGeometryStore.getState().clearProject();
}
