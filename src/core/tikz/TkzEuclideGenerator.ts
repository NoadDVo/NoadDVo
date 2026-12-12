import { arrowsToTikz, dashToTikz, hasArrows } from "./TikzFormatter";
import { pathLabelTex } from "./TikzPathLabel";
import { mathLabel } from "./exporters/PointExporter";
import type { PathLabel } from "../geometry/types";
import { exactIfCurrent } from "../geometry/exactNumber";
import { resolveLabelAngle } from "../geometry/labelPlacement";
import type { CircleObject, GeometryObject, GeometryObjectRecord, PointObject } from "../geometry/types";

/**
 * tkz-euclide export (\usepackage{tkz-euclide}), the style common in Vietnamese
 * exam papers. Constructions become tkz macros (\tkzDefMidPoint,
 * \tkzDefTriangleCenter, \tkzDefPointBy[projection=…]…), so the code reads like
 * the construction; anything without a tkz macro is defined by coordinates.
 */
export function generateTkzEuclide(objects: GeometryObjectRecord): string {
  const visible = Object.values(objects).sort((a, b) => a.createdAt - b.createdAt);
  const names = new Map<string, string>();
  const used = new Set<string>();
  let helper = 0;

  const nameOf = (point: PointObject): string => {
    const known = names.get(point.id);

    if (known) return known;

    const base = point.visible && point.name ? point.name.replace(/'/g, "p").replace(/[^A-Za-z0-9]/g, "") : "";
    let name = base && !used.has(base) ? base : "";

    while (!name) {
      helper += 1;
      if (!used.has(`h${helper}`)) name = `h${helper}`;
    }

    names.set(point.id, name);
    used.add(name);
    return name;
  };

  const points = visible.filter((object): object is PointObject => object.type === "point");
  const pointById = (id: string): PointObject | null => {
    const object = objects[id];
    return object?.type === "point" ? object : null;
  };
  const n = (id: string) => {
    const point = pointById(id);
    return point ? nameOf(point) : null;
  };
  const num = (value: number) => {
    const rounded = Number(value.toFixed(4));
    return Object.is(rounded, -0) ? "0" : String(rounded);
  };

  const definitions: string[] = [];
  const freePoints: string[] = [];
  const defined = new Set<string>();

  const coordinate = (point: PointObject) => {
    const exactX = exactIfCurrent(point.exactX, point.x);
    const exactY = exactIfCurrent(point.exactY, point.y);
    return `(${exactX ? `{${exactX}}` : num(point.x)},${exactY ? `{${exactY}}` : num(point.y)})`;
  };

  // Points in dependency order (creation order is a valid topological order).
  for (const point of points) {
    const name = nameOf(point);
    const c = point.construction;
    let line: string | null = null;

    if (c && point.pointKind === "derived") {
      switch (c.type) {
        case "midpoint": {
          const [a, b] = [n(c.pointAId), n(c.pointBId)];
          if (a && b) line = `\\tkzDefMidPoint(${a},${b}) \\tkzGetPoint{${name}}`;
          break;
        }
        case "projection-point": {
          const [p, a, b] = [n(c.pointId), n(c.linePointAId), n(c.linePointBId)];
          if (p && a && b) line = `\\tkzDefPointBy[projection=onto ${a}--${b}](${p}) \\tkzGetPoint{${name}}`;
          break;
        }
        case "centroid-point":
        case "orthocenter-point":
        case "circumcenter-point":
        case "incenter": {
          const kind = { "centroid-point": "centroid", "circumcenter-point": "circum", incenter: "in", "orthocenter-point": "ortho" }[c.type];
          const [a, b, cc] = [n(c.pointAId), n(c.pointBId), n(c.pointCId)];
          if (a && b && cc) line = `\\tkzDefTriangleCenter[${kind}](${a},${b},${cc}) \\tkzGetPoint{${name}}`;
          break;
        }
        case "reflect-point-point": {
          const [p, o] = [n(c.pointId), n(c.centerPointId)];
          if (p && o) line = `\\tkzDefPointBy[symmetry=center ${o}](${p}) \\tkzGetPoint{${name}}`;
          break;
        }
        case "reflect-line-point": {
          const target = objects[c.lineId];
          const p = n(c.pointId);
          if (p && target && (target.type === "line" || target.type === "segment" || target.type === "ray")) {
            const [a, b] =
              target.type === "segment"
                ? [n(target.startPointId), n(target.endPointId)]
                : target.type === "ray"
                  ? [n(target.startPointId), n(target.throughPointId)]
                  : [n(target.pointAId), n(target.pointBId)];
            if (a && b) line = `\\tkzDefPointBy[reflection=over ${a}--${b}](${p}) \\tkzGetPoint{${name}}`;
          }
          break;
        }
        case "rotate-point": {
          const [p, o] = [n(c.pointId), n(c.centerPointId)];
          if (p && o && typeof c.angle === "number") line = `\\tkzDefPointBy[rotation=center ${o} angle ${num(c.angle)}](${p}) \\tkzGetPoint{${name}}`;
          break;
        }
        case "dilate-point": {
          const [p, o] = [n(c.pointId), n(c.centerPointId)];
          if (p && o && typeof c.factor === "number") line = `\\tkzDefPointBy[homothety=center ${o} ratio ${fraction(c.factor) ?? num(c.factor)}](${p}) \\tkzGetPoint{${name}}`;
          break;
        }
        default:
          break;
      }
    }

    if (line) {
      definitions.push(line);
    } else if (!c && !point.exactX && !point.exactY) {
      freePoints.push(`${num(point.x)}/${num(point.y)}/${name}`);
    } else {
      definitions.push(`\\tkzDefPoint${coordinate(point)}{${name}}`);
    }

    defined.add(point.id);
  }

  // Drawing
  const draw: string[] = [];
  const sides = new Set<string>();
  const edgeKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const solidSegments: string[] = [];
  const dashedSegments: string[] = [];
  const marks: string[] = [];
  const unsupported = new Set<string>();

  for (const object of visible) {
    if (!object.visible) continue;

    switch (object.type) {
      case "polygon": {
        const vertexNames = object.pointIds.map(n);
        if (vertexNames.every(Boolean)) {
          draw.push(`\\tkzDrawPolygon${dashOption(object)}(${vertexNames.join(",")})`);
          vertexNames.forEach((name, index) => sides.add(edgeKey(name!, vertexNames[(index + 1) % vertexNames.length]!)));
        }
        break;
      }
      case "segment": {
        const [a, b] = [n(object.startPointId), n(object.endPointId)];
        if (!a || !b) break;
        if (hasArrows(object.style) || (object.style.dash !== "solid" && object.style.dash !== "dashed")) {
          draw.push(`\\tkzDrawSegment${tkzLineOptions(object)}(${a},${b})`);
        } else if (!sides.has(edgeKey(a, b))) (object.style.dash === "dashed" ? dashedSegments : solidSegments).push(`${a},${b}`);
        if (object.pathLabel?.text.trim()) marks.push(tkzPathLabel(object.pathLabel, a, b));
        if (object.equalMark) marks.push(`\\tkzMarkSegment[mark=${"|".repeat(Math.min(3, object.equalMark))}](${a},${b})`);
        break;
      }
      case "line": {
        const [a, b] = [n(object.pointAId), n(object.pointBId)];
        if (a && b) draw.push(`\\tkzDrawLine${tkzLineOptions(object)}(${a},${b})`);
        if (a && b && object.pathLabel?.text.trim()) marks.push(tkzPathLabel(object.pathLabel, a, b));
        break;
      }
      case "ray": {
        const [a, b] = [n(object.startPointId), n(object.throughPointId)];
        if (a && b) draw.push(`\\tkzDrawLine${tkzLineOptions(object, "add=0 and 1")}(${a},${b})`);
        if (a && b && object.pathLabel?.text.trim()) marks.push(tkzPathLabel(object.pathLabel, a, b));
        break;
      }
      case "circle":
        draw.push(...circleLines(object, n, definitions, () => {
          helper += 1;
          return `h${helper}`;
        }, num));
        break;
      case "angle": {
        const [a, v, c] = [n(object.pointAId), n(object.vertexPointId), n(object.pointCId)];
        const pa = pointById(object.pointAId);
        const pv = pointById(object.vertexPointId);
        const pc = pointById(object.pointCId);
        if (!a || !v || !c || !pa || !pv || !pc) break;
        // tkz marks counter-clockwise from the first ray.
        const ccw = (pa.x - pv.x) * (pc.y - pv.y) - (pa.y - pv.y) * (pc.x - pv.x) > 0;
        const [first, last] = ccw ? [a, c] : [c, a];
        const isRight = object.showRightAngleMarker || Math.abs((pa.x - pv.x) * (pc.x - pv.x) + (pa.y - pv.y) * (pc.y - pv.y)) < 1e-9;
        marks.push(isRight ? `\\tkzMarkRightAngle(${first},${v},${last})` : `\\tkzMarkAngle[size=0.5${object.arcCount && object.arcCount > 1 ? `,arc=${"l".repeat(object.arcCount)}` : ""}](${first},${v},${last})`);
        break;
      }
      case "point":
      case "slider":
        break;
      default:
        unsupported.add(object.type);
    }
  }

  if (solidSegments.length > 0) draw.push(`\\tkzDrawSegments(${solidSegments.join(" ")})`);
  if (dashedSegments.length > 0) draw.push(`\\tkzDrawSegments[dashed](${dashedSegments.join(" ")})`);

  const shownPoints = points.filter((point) => point.visible);
  const labels = groupLabels(shownPoints, objects, nameOf);
  const out = [
    "% \\usepackage{tkz-euclide}",
    "\\begin{tikzpicture}[line join=round, line cap=round]",
    ...(freePoints.length > 0 ? [`\\tkzDefPoints{${freePoints.join(", ")}}`] : []),
    ...definitions,
    ...draw,
    ...marks,
    ...(shownPoints.length > 0 ? [`\\tkzDrawPoints[fill=white](${shownPoints.map(nameOf).join(",")})`] : []),
    ...labels,
    ...(unsupported.size > 0 ? [`% Chưa xuất sang tkz-euclide: ${[...unsupported].join(", ")} (dùng chế độ TikZ thường)`] : []),
    "\\end{tikzpicture}",
  ];

  return out.join("\n");
}

function tkzLineOptions(object: GeometryObject, ...extra: string[]): string {
  const arrows = arrowsToTikz(object.style);
  const dash = dashToTikz(object.style.dash);
  const options = [...(arrows ? [arrows] : []), ...extra, ...(dash ? [dash] : [])];
  return options.length > 0 ? `[${options.join(",")}]` : "";
}

/** \tkzLabelSegment[pos=…, above, sloped](A,B){text} — same as TikZ node[pos, sloped]. */
function tkzPathLabel(label: PathLabel, a: string, b: string): string {
  const options = [...(Math.abs(label.pos - 0.5) < 1e-9 ? [] : [`pos=${Number(label.pos.toFixed(2))}`]), ...(label.side === "on" ? ["fill=white", "inner sep=1pt"] : [label.side]), ...(label.sloped ? ["sloped"] : [])];
  return `\\tkzLabelSegment[${options.join(",")}](${a},${b}){${pathLabelTex(label.text.trim())}}`;
}

function dashOption(object: GeometryObject): string {
  return object.style.dash === "dashed" ? "[dashed]" : object.style.dash === "dotted" ? "[dotted]" : "";
}

function fraction(value: number): string | null {
  for (let q = 2; q <= 12; q += 1) {
    const p = Math.round(value * q);
    if (Math.abs(value - p / q) < 1e-9 && p % q !== 0) return `${p}/${q}`;
  }
  return null;
}

function circleLines(
  circle: CircleObject,
  n: (id: string) => string | null,
  definitions: string[],
  helperName: () => string,
  num: (value: number) => string,
): string[] {
  const dash = dashOption(circle);

  if (circle.circleKind === "center-point") {
    const [o, a] = [n(circle.centerPointId), n(circle.radiusPointId)];
    return o && a ? [`\\tkzDrawCircle${dash}(${o},${a})`] : [];
  }

  if (circle.circleKind === "center-radius") {
    const o = n(circle.centerPointId);
    if (!o) return [];
    const on = helperName();
    definitions.push(`\\tkzDefShiftPoint[${o}](0:${num(circle.radius)}){${on}}`);
    return [`\\tkzDrawCircle${dash}(${o},${on})`];
  }

  const [a, b, c] = [n(circle.pointAId), n(circle.pointBId), n(circle.pointCId)];
  if (!a || !b || !c) return [];
  const center = helperName();
  definitions.push(`\\tkzDefCircle[circum](${a},${b},${c}) \\tkzGetPoint{${center}}`);
  return [`\\tkzDrawCircle${dash}(${center},${a})`];
}

const POSITIONS: readonly [number, string][] = [
  [0, "right"], [45, "above right"], [90, "above"], [135, "above left"],
  [180, "left"], [225, "below left"], [270, "below"], [315, "below right"],
];

/** \tkzLabelPoints grouped by direction, using the same automatic placement as the canvas. */
function groupLabels(points: readonly PointObject[], objects: GeometryObjectRecord, nameOf: (point: PointObject) => string): string[] {
  const groups = new Map<string, string[]>();
  const single: string[] = [];

  for (const point of points) {
    if (point.style.labelVisible === false) continue;
    const angle = ((resolveLabelAngle(point, objects) % 360) + 360) % 360;
    const [, position] = POSITIONS.reduce((best, entry) => {
      const distance = Math.min(Math.abs(entry[0] - angle), 360 - Math.abs(entry[0] - angle));
      const bestDistance = Math.min(Math.abs(best[0] - angle), 360 - Math.abs(best[0] - angle));
      return distance < bestDistance ? entry : best;
    });
    if (point.name && nameOf(point) !== point.name) {
      // A' is stored as Ap: label it with its real name.
      single.push(`\\tkzLabelPoint[${position}](${nameOf(point)}){$${mathLabel(point.name)}$}`);
    } else {
      groups.set(position, [...(groups.get(position) ?? []), nameOf(point)]);
    }
  }

  return [...[...groups.entries()].map(([position, names]) => `\\tkzLabelPoints[${position}](${names.join(",")})`), ...single];
}
