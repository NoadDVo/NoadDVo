import { sampleFunctionGraph, sampleLocus, toPgfFunction } from "../../geometry/curves";
import type { FunctionGraphObject, LocusObject } from "../../geometry/types";
import { formatNumber, strokeOptions } from "../TikzFormatter";
import type { TikzObjectExporter } from "../TikzTypes";

/** Locus: a smooth plot through ~60 of its sample points (compact but faithful). */
export const LocusExporter: TikzObjectExporter<LocusObject> = {
  objectType: "locus",
  exportObject: (object, context) => {
    const options = [...strokeOptions(object.style, context), "smooth"].join(", ");

    for (const line of sampleLocus(object, context.scene.objects)) {
      const step = Math.max(1, Math.floor(line.length / 60));
      const kept = line.filter((_, index) => index % step === 0 || index === line.length - 1);
      const coordinates = kept.map((point) => `(${formatNumber(point.x, 3)},${formatNumber(point.y, 3)})`).join(" ");

      context.scene.sections.shapes.push(`\\draw[${options}] plot coordinates {${coordinates}};`);
    }
  },
};

/**
 * y = f(x): `\draw[domain=a:b, …] plot (\x, {f(\x)})` — the formula itself, not
 * sampled numbers. A function with poles (tan x, 1/x) gets one plot per branch.
 */
const axesDrawn = new WeakSet<object>();

/**
 * Branches to draw. A graph with vertical asymptotes (1/x, tan x) is cut where
 * |y| gets large, at about twice its usual height, so the figure keeps a sensible
 * size instead of running off to y = ±20 next to the pole.
 */
export function graphBranches(graph: FunctionGraphObject): ReturnType<typeof sampleFunctionGraph> {
  const raw = sampleFunctionGraph(graph, 1e3);

  if (raw.length <= 1) {
    return sampleFunctionGraph(graph, 30);
  }

  const heights = raw.flat().map((point) => Math.abs(point.y)).sort((a, b) => a - b);
  const typical = heights[Math.floor(heights.length * 0.75)] ?? 1;
  const bound = Math.min(30, Math.max(4, 2 * typical));

  return sampleFunctionGraph(graph, bound).filter((branch) => branch.length > 2);
}

/** Oxy axes once per picture, covering every function graph in it. */
function drawAxes(context: Parameters<TikzObjectExporter<FunctionGraphObject>["exportObject"]>[1]): void {
  if (axesDrawn.has(context.scene)) {
    return;
  }

  axesDrawn.add(context.scene);
  const graphs = Object.values(context.scene.objects).filter((object): object is FunctionGraphObject => object.type === "function-graph" && object.visible);
  const points = graphs.flatMap((graph) => graphBranches(graph).flat());

  if (points.length === 0) {
    return;
  }

  const xMin = Math.floor(Math.min(0, ...points.map((point) => point.x))) - 0.5;
  const xMax = Math.ceil(Math.max(0, ...points.map((point) => point.x))) + 0.5;
  const yMin = Math.floor(Math.min(0, ...points.map((point) => point.y))) - 0.5;
  const yMax = Math.ceil(Math.max(0, ...points.map((point) => point.y))) + 0.5;

  context.scene.sections.shapes.unshift(
    `\\draw[->] (${formatNumber(xMin, 1)},0) -- (${formatNumber(xMax, 1)},0) node[below left] {$x$};`,
    `\\draw[->] (0,${formatNumber(yMin, 1)}) -- (0,${formatNumber(yMax, 1)}) node[below left] {$y$};`,
    "\\node[below left] at (0,0) {$O$};",
  );
}

export const FunctionGraphExporter: TikzObjectExporter<FunctionGraphObject> = {
  objectType: "function-graph",
  exportObject: (object, context) => {
    drawAxes(context);

    const formula = toPgfFunction(object.expression);
    const branches = graphBranches(object);
    const style = strokeOptions(object.style, context);

    for (const branch of branches) {
      const from = branch[0]!.x;
      const to = branch[branch.length - 1]!.x;
      const options = [...style, `domain=${formatNumber(from, 3)}:${formatNumber(to, 3)}`, "samples=100", "smooth", "variable=\\x"].join(", ");

      context.scene.sections.shapes.push(`\\draw[${options}] plot (\\x, {${formula}});`);
    }
  },
};
