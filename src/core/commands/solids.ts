import { DEFAULT_GEOMETRY_STYLE, type GeometryObject, type PointObject, type SegmentObject } from "../geometry/types";
import { evaluateExpression } from "../geometry/exactNumber";
import { tagStep } from "../geometry/constructionSteps";
import { commitObjects, currentObjects, freePointAt, type CommandResult } from "./commandLine";

/**
 * Solids drawn the textbook way: parallel (cavalier) projection, depth axis at
 * 45° shortened by 1/2, hidden edges dashed automatically.
 *
 *   hình lập phương 3          hình hộp 4 3 2 (dài, rộng, cao)
 *   chóp tứ giác đều 4 3       chóp tam giác đều 4 3   (cạnh đáy, chiều cao)
 *   chóp SA vuông góc 4 3      (đáy vuông ABCD, SA ⊥ đáy)
 *   tứ diện đều 4              lăng trụ tam giác đều 3 4  lăng trụ tứ giác đều 3 4
 */

type Vec3 = readonly [number, number, number];

export type Solid = {
  readonly names: readonly string[];
  readonly vertices: readonly Vec3[];
  /** Faces as vertex indices (any orientation; normals are made outward). */
  readonly faces: readonly (readonly number[])[];
  /** Familiar extra lines: centre of the base, heights, diagonals, midpoints… */
  readonly extras?: {
    readonly points?: readonly { readonly name: string; readonly at: Vec3 }[];
    /** By name; dashed unless the segment lies on a visible face. */
    readonly segments?: readonly (readonly [string, string])[];
    /** Right-angle marks [A, vertex, C] by name. */
    readonly rightAngles?: readonly (readonly [string, string, string])[];
  };
};

const DEPTH_RATIO = 0.5;
const DEPTH_ANGLE = Math.PI / 4;
const C = DEPTH_RATIO * Math.cos(DEPTH_ANGLE);
const D = DEPTH_RATIO * Math.sin(DEPTH_ANGLE);
/** Direction towards the viewer for the projection (x + C·y, z + D·y). */
const TO_VIEWER: Vec3 = [C, -1, D];

export function project([x, y, z]: Vec3): { readonly x: number; readonly y: number } {
  return { x: x + C * y, y: z + D * y };
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mean = (points: readonly Vec3[]): Vec3 => {
  const n = points.length;
  return [points.reduce((s, p) => s + p[0], 0) / n, points.reduce((s, p) => s + p[1], 0) / n, points.reduce((s, p) => s + p[2], 0) / n];
};

function faceVisibility(solid: Solid): boolean[] {
  const center = mean(solid.vertices);

  return solid.faces.map((face) => {
    const points = face.map((index) => solid.vertices[index]!);
    let normal = cross(sub(points[1]!, points[0]!), sub(points[2]!, points[0]!));

    if (dot(normal, sub(mean(points), center)) < 0) {
      normal = [-normal[0], -normal[1], -normal[2]];
    }

    return dot(normal, TO_VIEWER) > 1e-9;
  });
}

/** A segment drawn solid only when it lies on a visible face (else it is inside or behind: dashed). */
export function segmentHidden(solid: Solid, a: Vec3, b: Vec3): boolean {
  const visible = faceVisibility(solid);

  return !solid.faces.some((face, index) => {
    if (!visible[index]) return false;
    const p = face.map((vertex) => solid.vertices[vertex]!);
    const normal = cross(sub(p[1]!, p[0]!), sub(p[2]!, p[0]!));
    const length = Math.hypot(...normal);
    const onPlane = (q: Vec3) => Math.abs(dot(normal, sub(q, p[0]!))) / length < 1e-6;
    return onPlane(a) && onPlane(b);
  });
}

/** Edges of a convex solid with a visibility flag (hidden = every adjacent face faces away). */
export function solidEdges(solid: Solid): { readonly a: number; readonly b: number; readonly hidden: boolean }[] {
  const center = mean(solid.vertices);
  const faceVisible = solid.faces.map((face) => {
    const points = face.map((index) => solid.vertices[index]!);
    let normal = cross(sub(points[1]!, points[0]!), sub(points[2]!, points[0]!));

    if (dot(normal, sub(mean(points), center)) < 0) {
      normal = [-normal[0], -normal[1], -normal[2]];
    }

    return dot(normal, TO_VIEWER) > 1e-9;
  });
  const edges = new Map<string, { a: number; b: number; visible: boolean }>();

  solid.faces.forEach((face, faceIndex) => {
    face.forEach((a, position) => {
      const b = face[(position + 1) % face.length]!;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      const edge = edges.get(key) ?? { a: Math.min(a, b), b: Math.max(a, b), visible: false };

      edge.visible ||= faceVisible[faceIndex]!;
      edges.set(key, edge);
    });
  });

  return [...edges.values()].map((edge) => ({ a: edge.a, b: edge.b, hidden: !edge.visible }));
}

/* Solids ------------------------------------------------------------------ */

function box(a: number, b: number, c: number): Solid {
  return {
    faces: [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]],
    names: ["A", "B", "C", "D", "A'", "B'", "C'", "D'"],
    vertices: [[0, 0, 0], [a, 0, 0], [a, b, 0], [0, b, 0], [0, 0, c], [a, 0, c], [a, b, c], [0, b, c]],
  };
}

function regularBase(sides: number, edge: number): Vec3[] {
  // Front edge parallel to the x-axis, polygon going back (counter-clockwise from above).
  const radius = edge / (2 * Math.sin(Math.PI / sides));
  const start = -Math.PI / 2 - Math.PI / sides;

  return Array.from({ length: sides }, (_, index) => {
    const angle = start + (2 * Math.PI * index) / sides;
    return [radius * Math.cos(angle), radius * Math.sin(angle), 0] as const;
  });
}

const LETTERS = ["A", "B", "C", "D", "E", "F"];

function pyramid(sides: number, edge: number, height: number): Solid {
  const base = regularBase(sides, edge);
  const apex: Vec3 = [...mean(base).slice(0, 2), height] as unknown as Vec3;

  return {
    faces: [base.map((_, index) => index), ...base.map((_, index) => [index, (index + 1) % sides, sides])],
    names: [...LETTERS.slice(0, sides), "S"],
    vertices: [...base, apex],
  };
}

function prism(sides: number, edge: number, height: number): Solid {
  const base = regularBase(sides, edge);
  const top = base.map(([x, y]) => [x, y, height] as const);

  return {
    faces: [
      base.map((_, index) => index),
      top.map((_, index) => index + sides),
      ...base.map((_, index) => [index, (index + 1) % sides, ((index + 1) % sides) + sides, index + sides]),
    ],
    names: [...LETTERS.slice(0, sides), ...LETTERS.slice(0, sides).map((name) => `${name}'`)],
    vertices: [...base, ...top],
  };
}

/** Square base ABCD, SA perpendicular to the base (the classic exam figure). */
function pyramidSaPerpendicular(edge: number, height: number): Solid {
  return {
    extras: { rightAngles: [["S", "A", "B"], ["S", "A", "D"]], segments: [["A", "C"]] },
    faces: [[0, 1, 2, 3], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]],
    names: ["A", "B", "C", "D", "S"],
    vertices: [[0, 0, 0], [edge, 0, 0], [edge, edge, 0], [0, edge, 0], [0, 0, height]],
  };
}

/** Square-based regular pyramid with centre O of the base, height SO and the diagonals. */
function pyramidWithHeight(edge: number, height: number): Solid {
  const solid = pyramid(4, edge, height);
  const o = mean(solid.vertices.slice(0, 4));

  return {
    ...solid,
    extras: {
      points: [{ at: o, name: "O" }],
      rightAngles: [["S", "O", "A"]],
      segments: [["A", "C"], ["B", "D"], ["S", "O"]],
    },
  };
}

/** Regular triangular pyramid with G the centroid of the base, SG and the median AM. */
function triangularPyramidWithHeight(edge: number, height: number): Solid {
  const solid = pyramid(3, edge, height);
  const [a, b, c] = solid.vertices as [Vec3, Vec3, Vec3, Vec3];
  const m: Vec3 = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2, 0];

  return {
    ...solid,
    extras: {
      points: [{ at: mean([a, b, c]), name: "G" }, { at: m, name: "M" }],
      segments: [["A", "M"], ["S", "G"], ["S", "M"]],
    },
  };
}

/** S.ABCD with rectangular base and SA ⊥ (ABCD). */
function pyramidRectangleSa(a: number, b: number, h: number): Solid {
  return {
    extras: { rightAngles: [["S", "A", "B"], ["S", "A", "D"]], segments: [["A", "C"]] },
    faces: [[0, 1, 2, 3], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]],
    names: ["A", "B", "C", "D", "S"],
    vertices: [[0, 0, 0], [a, 0, 0], [a, b, 0], [0, b, 0], [0, 0, h]],
  };
}

/** S.ABC, SA ⊥ (ABC), base right-angled at B. */
function triangularPyramidSa(a: number, b: number, h: number): Solid {
  return {
    extras: { rightAngles: [["S", "A", "B"], ["A", "B", "C"]] },
    faces: [[0, 1, 2], [0, 1, 3], [1, 2, 3], [2, 0, 3]],
    names: ["A", "B", "C", "S"],
    vertices: [[0, 0, 0], [a, 0, 0], [a, b, 0], [0, 0, h]],
  };
}

/** Square base, lateral face SAB perpendicular to the base: H midpoint of AB, SH ⊥ (ABCD). */
function pyramidLateralPerpendicular(edge: number, height: number): Solid {
  return {
    extras: {
      points: [{ at: [edge / 2, 0, 0], name: "H" }],
      rightAngles: [["S", "H", "B"]],
      segments: [["S", "H"]],
    },
    faces: [[0, 1, 2, 3], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]],
    names: ["A", "B", "C", "D", "S"],
    vertices: [[0, 0, 0], [edge, 0, 0], [edge, edge, 0], [0, edge, 0], [edge / 2, 0, height]],
  };
}

/** Trirectangular tetrahedron OABC: OA, OB, OC pairwise perpendicular. */
function trirectangular(a: number, b: number, c: number): Solid {
  return {
    extras: { rightAngles: [["A", "O", "C"]] },
    faces: [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]],
    names: ["O", "A", "B", "C"],
    vertices: [[0, 0, 0], [a, 0, 0], [0, b, 0], [0, 0, c]],
  };
}

/** Right prism on a right triangle ABC (right angle at A). */
function rightTriangularPrism(a: number, b: number, h: number): Solid {
  const base: Vec3[] = [[0, 0, 0], [a, 0, 0], [0, b, 0]];
  const top = base.map(([x, y]) => [x, y, h] as const);

  return {
    extras: { rightAngles: [["B", "A", "C"]] },
    faces: [[0, 1, 2], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]],
    names: ["A", "B", "C", "A'", "B'", "C'"],
    vertices: [...base, ...top],
  };
}

/** Cube with the space diagonal AC' and the face diagonal AC. */
function cubeWithDiagonal(edge: number): Solid {
  return { ...box(edge, edge, edge), extras: { segments: [["A", "C"], ["A", "C'"], ["B", "D'"]] } };
}

type SolidSpec = readonly [(values: readonly number[]) => Solid, string, readonly number[]];

export const SOLIDS: Record<string, SolidSpec> = {
  "chóp đáy chữ nhật sa vuông góc": [([a, b, h]) => pyramidRectangleSa(a!, b!, h!), "chóp đáy chữ nhật SA vuông góc <AB> <AD> <SA>", [4, 3, 4]],
  "chóp mặt bên vuông góc đáy": [([a, h]) => pyramidLateralPerpendicular(a!, h!), "chóp mặt bên vuông góc đáy <cạnh đáy> <SH>", [4, 3.5]],
  "chóp tam giác sa vuông góc": [([a, b, h]) => triangularPyramidSa(a!, b!, h!), "chóp tam giác SA vuông góc <AB> <BC> <SA> (đáy vuông tại B)", [4, 3, 4]],
  "chóp tam giác đều có đường cao": [([a, h]) => triangularPyramidWithHeight(a!, h!), "chóp tam giác đều có đường cao <cạnh đáy> <SG>", [4, 3.5]],
  "chóp tứ giác đều có đường cao": [([a, h]) => pyramidWithHeight(a!, h!), "chóp tứ giác đều có đường cao <cạnh đáy> <SO>", [4, 3.5]],
  "lập phương có đường chéo": [([a]) => cubeWithDiagonal(a!), "lập phương có đường chéo <cạnh>", [3]],
  "lăng trụ đứng tam giác vuông": [([a, b, h]) => rightTriangularPrism(a!, b!, h!), "lăng trụ đứng tam giác vuông <AB> <AC> <AA'>", [3, 3, 4]],
  "tứ diện vuông": [([a, b, c]) => trirectangular(a!, b!, c!), "tứ diện vuông OABC <OA> <OB> <OC>", [3, 3, 3]],
  "chóp lục giác đều": [([a, h]) => pyramid(6, a!, h!), "chóp lục giác đều <cạnh đáy> <chiều cao>", [2, 4]],
  "chóp sa vuông góc": [([a, h]) => pyramidSaPerpendicular(a!, h!), "chóp SA vuông góc <cạnh đáy> <SA>", [3, 4]],
  "chóp tam giác đều": [([a, h]) => pyramid(3, a!, h!), "chóp tam giác đều <cạnh đáy> <chiều cao>", [4, 3]],
  "chóp tứ giác đều": [([a, h]) => pyramid(4, a!, h!), "chóp tứ giác đều <cạnh đáy> <chiều cao>", [4, 3]],
  "hình hộp": [([a, b, c]) => box(a!, b!, c!), "hình hộp <dài> <rộng> <cao>", [4, 3, 2]],
  "hình lập phương": [([a]) => box(a!, a!, a!), "hình lập phương <cạnh>", [3]],
  "lăng trụ tam giác đều": [([a, h]) => prism(3, a!, h!), "lăng trụ tam giác đều <cạnh đáy> <chiều cao>", [3, 4]],
  "lăng trụ tứ giác đều": [([a, h]) => prism(4, a!, h!), "lăng trụ tứ giác đều <cạnh đáy> <chiều cao>", [3, 4]],
  "tứ diện đều": [([a]) => pyramid(3, a!, a! * Math.sqrt(2 / 3)), "tứ diện đều <cạnh>", [4]],
};

const ALIASES: Record<string, string> = {
  "chop day chu nhat sa vuong goc": "chóp đáy chữ nhật sa vuông góc",
  "chop mat ben vuong goc day": "chóp mặt bên vuông góc đáy",
  "chop tam giac sa vuong goc": "chóp tam giác sa vuông góc",
  "chop tam giac deu co duong cao": "chóp tam giác đều có đường cao",
  "chop tu giac deu co duong cao": "chóp tứ giác đều có đường cao",
  "lap phuong co duong cheo": "lập phương có đường chéo",
  "lang tru dung tam giac vuong": "lăng trụ đứng tam giác vuông",
  "tu dien vuong": "tứ diện vuông",
  "chop luc giac deu": "chóp lục giác đều",
  "chop sa vuong goc": "chóp sa vuông góc",
  "chop tam giac deu": "chóp tam giác đều",
  "chop tu giac deu": "chóp tứ giác đều",
  "hinh chop tam giac deu": "chóp tam giác đều",
  "hinh chop tu giac deu": "chóp tứ giác đều",
  "hinh hop": "hình hộp",
  "hinh hop chu nhat": "hình hộp",
  "hinh lap phuong": "hình lập phương",
  "lang tru tam giac deu": "lăng trụ tam giác đều",
  "lang tru tu giac deu": "lăng trụ tứ giác đều",
  "lap phuong": "hình lập phương",
  "tu dien deu": "tứ diện đều",
};

const plain = (text: string) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().replace(/\s+/g, " ").trim();

export function runSolidCommand(text: string): CommandResult | null {
  const normalized = plain(text).replace(/^hinh (chop|lang tru|tu dien)/, "$1");
  const key = Object.keys(ALIASES)
    .sort((a, b) => b.length - a.length)
    .find((alias) => normalized === alias || normalized.startsWith(`${alias} `));

  if (!key) {
    return null;
  }

  const name = ALIASES[key]!;
  const rest = normalized.slice(key.length).trim();
  const values = rest ? rest.split(/\s+/).map((part) => evaluateExpression(part)) : [];

  return createSolid(name, values);
}

export function createSolid(name: string, typed: readonly (number | null)[] = []): CommandResult {
  const spec = SOLIDS[name];

  if (!spec) {
    return { message: `Không có hình "${name}"`, ok: false };
  }

  if (typed.some((value) => value === null || value <= 0)) {
    return { message: `Kích thước không hợp lệ. Cú pháp: ${spec[1]}`, ok: false };
  }

  const values = spec[2].map((fallback, index) => (typed[index] as number | undefined) ?? fallback);
  return drawSolid(spec[0](values), name);
}

/** Draw a solid (vertices, edges with hidden ones dashed, familiar extra lines and right angles). */
export function drawSolid(solid: Solid, name: string): CommandResult {
  const extraPoints = solid.extras?.points ?? [];
  const allNames = [...solid.names, ...extraPoints.map((point) => point.name)];
  const all3d: Vec3[] = [...solid.vertices, ...extraPoints.map((point) => point.at)];
  const projected = all3d.map(project);

  // Beside existing points, never on top of them; reuse names only when free.
  let objects = { ...currentObjects() };
  const existing = Object.values(objects).filter((object): object is PointObject => object.type === "point");
  const taken = new Set(existing.map((point) => point.name));
  const suffix = allNames.some((vertexName) => taken.has(vertexName)) ? nextSuffix(allNames, taken) : "";
  const minX = Math.min(...projected.map((point) => point.x));
  const minY = Math.min(...projected.map((point) => point.y));
  const startX = existing.length > 0 ? Math.ceil(Math.max(...existing.map((point) => point.x)) + 1) : 0;
  const startY = existing.length > 0 ? Math.round(Math.min(...existing.map((point) => point.y))) : 0;
  const points: PointObject[] = [];

  projected.forEach((point, index) => {
    const created = freePointAt(point.x - minX + startX, point.y - minY + startY, objects, withSuffix(allNames[index]!, suffix));
    points.push(created);
    objects = { ...objects, [created.id]: created };
  });

  const index = (vertexName: string) => allNames.indexOf(vertexName);
  const segment = (a: number, b: number, hidden: boolean, order: number): SegmentObject => {
    const now = Date.now();

    return {
      createdAt: now,
      dependencies: [points[a]!.id, points[b]!.id],
      dependents: [],
      endPointId: points[b]!.id,
      id: `segment-solid-${now.toString(36)}-${order}-${Math.random().toString(36).slice(2, 6)}`,
      locked: false,
      startPointId: points[a]!.id,
      style: { ...DEFAULT_GEOMETRY_STYLE, dash: hidden ? "dashed" : "solid", stroke: "#0b0f14", strokeWidth: 2 },
      type: "segment",
      updatedAt: now,
      visible: true,
    };
  };

  const edges = solidEdges(solid).map(({ a, b, hidden }, order) => segment(a, b, hidden, order));
  const extras = (solid.extras?.segments ?? [])
    .map(([from, to], order) => [index(from), index(to), order] as const)
    .filter(([a, b]) => a >= 0 && b >= 0)
    .map(([a, b, order]) => segment(a, b, segmentHidden(solid, all3d[a]!, all3d[b]!), 100 + order));
  const angles: GeometryObject[] = (solid.extras?.rightAngles ?? [])
    .map((triple) => triple.map(index))
    .filter((triple) => triple.every((value) => value >= 0))
    .map(([a, v, c], order) => {
      const now = Date.now();
      return {
        createdAt: now,
        dependencies: [points[a!]!.id, points[v!]!.id, points[c!]!.id],
        dependents: [],
        id: `angle-solid-${now.toString(36)}-${order}-${Math.random().toString(36).slice(2, 6)}`,
        locked: false,
        pointAId: points[a!]!.id,
        pointCId: points[c!]!.id,
        radius: 0.25,
        showRightAngleMarker: true,
        style: { ...DEFAULT_GEOMETRY_STYLE, stroke: "#0b0f14", strokeWidth: 1.5 },
        type: "angle",
        updatedAt: now,
        vertexPointId: points[v!]!.id,
        visible: true,
      } as GeometryObject;
    });

  // Vertices, then the edges, then the familiar extra lines: three replay steps.
  const all: GeometryObject[] = [...tagStep(points), ...tagStep(edges), ...tagStep([...extras, ...angles])].filter(Boolean);
  commitObjects(`Hình ${name}`, all.length > 0 ? all : []);
  return { message: `Đã vẽ ${name} (${solid.names.map((vertexName) => withSuffix(vertexName, suffix)).join("")}); nét khuất là nét đứt`, ok: true };
}

function withSuffix(name: string, suffix: string): string {
  return suffix ? name.replace(/^([A-Z])/, `$1${suffix}`) : name;
}

function nextSuffix(names: readonly string[], taken: Set<string | undefined>): string {
  for (let index = 1; ; index += 1) {
    if (names.every((name) => !taken.has(withSuffix(name, String(index))))) {
      return String(index);
    }
  }
}
