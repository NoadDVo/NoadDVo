/*
 * Compile every audit scene with pdflatex, in TikZ and tkz-euclide modes,
 * plus the command-bar shapes, solids and graphs. Run after `npm run test:unit`
 * (which compiles the TypeScript into .tmp/unit-tests).
 *
 *   npm run test:latex
 */
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const root = path.join(__dirname, "..", ".tmp", "unit-tests");
const { collectAuditScenes } = require(path.join(root, "tests/audit/toolAudit.test.js"));
const { generateTikz } = require(path.join(root, "core/tikz/index.js"));
const { useGeometryStore } = require(path.join(root, "app/store/geometryStore.js"));
const { runCommand } = require(path.join(root, "core/commands/commandLine.js"));
const { LESSON_TEMPLATES } = require(path.join(root, "core/templates/templateLibrary.js"));

const work = fs.mkdtempSync(path.join(os.tmpdir(), "ndv-latex-"));
const figures = [];

for (const scene of collectAuditScenes()) {
  figures.push([`audit-${scene.name}`, scene.objects]);
}

for (const command of [
  "tam giác đều 4|M chia AB 1:2|P(√3; 1/2)",
  "thang cân 6 3 2|thoi 4 60",
  "hình lập phương 3|chóp tứ giác đều 4 3|lăng trụ tam giác đều 3 4",
  "y = x^2 - 2x - 1 x từ -1.5 đến 3.5|y = sin(x) x từ -3 đến 6",
]) {
  useGeometryStore.getState().clearProject();
  command.split("|").forEach((part) => runCommand(part));
  figures.push([`command-${figures.length}`, useGeometryStore.getState().objects]);
}

// Every figure of the library.
for (const template of LESSON_TEMPLATES) {
  useGeometryStore.getState().clearProject();
  template.build();
  figures.push([`library-${template.id}`, useGeometryStore.getState().objects]);
}

// Arrow tips, new dash styles and text along lines (TikZ node[pos, sloped]).
{
  const { DEFAULT_GEOMETRY_STYLE } = require(path.join(root, "core/geometry/index.js"));
  const pt = (id, name, x, y) => ({ createdAt: 1, dependencies: [], dependents: [], id, locked: false, name, pointKind: "free", style: DEFAULT_GEOMETRY_STYLE, type: "point", updatedAt: 1, visible: true, x, y });
  const base = { createdAt: 2, dependencies: [], dependents: [], locked: false, updatedAt: 2, visible: true };
  const tips = ["stealth", "latex", "triangle", "bar", "circle"];
  const dashes = ["dashed", "dotted", "dashdot", "densely-dashed", "loosely-dashed"];
  const objects = {};
  tips.forEach((tip, i) => {
    objects[`p${i}`] = pt(`p${i}`, `P_${i}`, 0, -i);
    objects[`q${i}`] = pt(`q${i}`, `Q_${i}`, 4, -i - 0.5);
    objects[`s${i}`] = { ...base, id: `s${i}`, name: `s${i}`, type: "segment", startPointId: `p${i}`, endPointId: `q${i}`,
      style: { ...DEFAULT_GEOMETRY_STYLE, arrowStart: tip, arrowEnd: tip, dash: dashes[i] },
      pathLabel: { text: ["a", "2√3", "duong kinh", "$x+1$", "d_1"][i], pos: [0.5, 0.25, 0.5, 0.75, 0.5][i], side: ["above", "below", "above", "on", "above"][i], sloped: i !== 2 } };
  });
  objects.u = pt("u", "U", 6, 0);
  objects.v = pt("v", "V", 8, -3);
  objects.l = { ...base, id: "l", name: "d", type: "line", pointAId: "u", pointBId: "v", style: { ...DEFAULT_GEOMETRY_STYLE, arrowEnd: "stealth" }, pathLabel: { text: "d", pos: 0.9, side: "above", sloped: true } };
  objects.r = { ...base, id: "r", name: "Ux", type: "ray", startPointId: "u", throughPointId: "q0", style: { ...DEFAULT_GEOMETRY_STYLE, arrowEnd: "latex" }, pathLabel: { text: "tia Ux", pos: 0.5, side: "below", sloped: true } };
  figures.push(["line-styles", objects]);
}

const failures = [];
let count = 0;

for (const [name, objects] of figures) {
  for (const mode of ["academic", "tkz-euclide"]) {
    const code = generateTikz(objects, mode).code;
    // Use the libraries the generator itself announces ("% Preamble: \usetikzlibrary{…}").
    const announced = code.match(/% Preamble: (\\usetikzlibrary\{[^}]*\})/);
    const preamble = mode === "tkz-euclide"
      ? "\\usepackage{tkz-euclide}"
      : `\\usepackage{tikz}\n${announced ? announced[1] : ""}`;
    const file = path.join(work, `${name.replace(/[^a-z0-9-]/gi, "_")}-${mode}.tex`);

    fs.writeFileSync(file, `\\documentclass[border=4pt]{standalone}\n${preamble}\n\\begin{document}\n${code}\n\\end{document}\n`);
    count += 1;

    try {
      execFileSync("pdflatex", ["-interaction=nonstopmode", "-halt-on-error", "-output-directory", work, file], { stdio: "pipe" });
    } catch (error) {
      const log = fs.existsSync(file.replace(/\.tex$/, ".log")) ? fs.readFileSync(file.replace(/\.tex$/, ".log"), "utf8") : String(error);
      failures.push(`${path.basename(file)}: ${(log.match(/^!.*$/m) ?? ["unknown error"])[0]}`);
    }
  }
}

if (failures.length > 0) {
  console.error(`LaTeX: ${failures.length}/${count} figures failed\n${failures.join("\n")}`);
  process.exit(1);
}

console.log(`LaTeX: all ${count} figures compile (${work})`);
