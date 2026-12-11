import { evaluatePointOnPath } from "./constructions/ConstructionAlgorithms";
import { propagateGeometryUpdates } from "./dependency/GeometryUpdateEngine";
import { evaluateExpression, normalizeExpression } from "./exactNumber";
import type { FunctionGraphObject, GeometryObjectRecord, LocusObject, PointObject } from "./types";

export type Point = { readonly x: number; readonly y: number };

/**
 * Locus: move the driver through its range, recompute the figure, and record
 * where the traced point goes. Returns polylines (split where the point is undefined).
 */
export function sampleLocus(locus: LocusObject, objects: GeometryObjectRecord): Point[][] {
  const samples = Math.max(20, Math.min(400, locus.samples ?? 160));
  const polylines: Point[][] = [];
  let current: Point[] = [];

  const flush = () => {
    if (current.length > 1) polylines.push(current);
    current = [];
  };

  for (let index = 0; index <= samples; index += 1) {
    const t = index / samples;
    const moved = moveDriver(locus, objects, t);
    const traced = moved?.[locus.tracedPointId];

    if (traced?.type === "point" && traced.visible !== false && Number.isFinite(traced.x) && Number.isFinite(traced.y)) {
      current.push({ x: traced.x, y: traced.y });
    } else {
      flush();
    }
  }

  flush();
  return polylines;
}

function moveDriver(locus: LocusObject, objects: GeometryObjectRecord, t: number): GeometryObjectRecord | null {
  if (locus.driverSliderId) {
    const slider = objects[locus.driverSliderId];

    if (slider?.type !== "slider") return null;

    const value = slider.min + t * (slider.max - slider.min);
    const result = propagateGeometryUpdates({ ...objects, [slider.id]: { ...slider, value } }, slider.id);

    return result.valid ? result.objects : null;
  }

  const driver = locus.driverPointId ? objects[locus.driverPointId] : undefined;

  if (driver?.type !== "point" || driver.construction?.type !== "point-on-object") return null;

  const path = objects[driver.construction.objectId];
  const position = path ? evaluatePointOnPath(path, t, objects) : null;

  if (!position) return null;

  const moved: PointObject = { ...driver, x: position.x, y: position.y };
  const result = propagateGeometryUpdates({ ...objects, [driver.id]: moved }, driver.id);

  return result.valid ? result.objects : null;
}

/** y = f(x) sampled on [xMin, xMax], split at poles and undefined values. */
export function sampleFunctionGraph(graph: FunctionGraphObject, yLimit = 1e3): Point[][] {
  const samples = Math.max(20, Math.min(2000, graph.samples ?? 400));
  const polylines: Point[][] = [];
  let current: Point[] = [];
  const span = graph.xMax - graph.xMin;

  for (let index = 0; index <= samples; index += 1) {
    const x = graph.xMin + (span * index) / samples;
    const y = evaluateFunction(graph.expression, x);
    const previous = current[current.length - 1];

    if (y === null || Math.abs(y) > yLimit || (previous && Math.abs(y - previous.y) > yLimit / 10)) {
      if (current.length > 1) polylines.push(current);
      current = y === null || Math.abs(y) > yLimit ? [] : [{ x, y }];
      continue;
    }

    current.push({ x, y });
  }

  if (current.length > 1) polylines.push(current);
  return polylines;
}

export function evaluateFunction(expression: string, x: number): number | null {
  return evaluateExpression(stripLeftSide(expression), { radians: true, variables: { x } });
}

/** "y = x^2" / "f(x) = x^2" -> "x^2". */
export function stripLeftSide(expression: string): string {
  return expression.replace(/^\s*(y|f\s*\(\s*x\s*\))\s*=\s*/i, "");
}

/**
 * pgfmath form of f for `plot (\x, {…})`: x -> \x, radians for trig
 * (sin(\x r)), ln/exp kept, implicit products made explicit.
 */
export function toPgfFunction(expression: string): string {
  const text = normalizeExpression(stripLeftSide(expression));
  let out = "";

  for (let index = 0; index < text.length; index += 1) {
    const trig = /^(sin|cos|tan)\(/.exec(text.slice(index));

    if (trig) {
      // copy "sin(" … matching ")" and add " r" so pgfmath reads radians
      let depth = 0;
      let end = index + trig[1]!.length;

      for (; end < text.length; end += 1) {
        if (text[end] === "(") depth += 1;
        if (text[end] === ")") {
          depth -= 1;
          if (depth === 0) break;
        }
      }

      const inner = text.slice(index + trig[1]!.length + 1, end);
      out += `${trig[1]}((${toPgfFunction(inner)}) r)`;
      index = end;
      continue;
    }

    if (text[index] === "x" && !/[a-z]/.test(text[index - 1] ?? "") && !/[a-z]/.test(text[index + 1] ?? "")) {
      // Parenthesised: with \x = -1.5, "\x^2" would read as -(1.5^2).
      out += "(\\x)";
      continue;
    }

    out += text[index];
  }

  return out.replace(/log\(/g, "log10(");
}
