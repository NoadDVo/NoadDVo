import { runCommand, type CommandResult } from "../commands/commandLine";
import { drawSolid, type Solid } from "../commands/solids";
import type { PointObject } from "../geometry/types";
import { Builder, fresh, store, tri, withTriangle } from "./builder";

/**
 * Figure library following "Kết nối tri thức với cuộc sống" (Toán 6–12):
 * grade → chapter → lesson → figures. Every figure is a real construction, so it
 * stays dynamic, and exports to standard TikZ.
 */

export type TemplateCategory = "plane" | "space" | "graph";

export type LessonTemplate = {
  readonly category: TemplateCategory;
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly build: () => CommandResult;
};

export type CurriculumLesson = { readonly title: string; readonly templateIds: readonly string[] };
export type CurriculumChapter = { readonly title: string; readonly lessons: readonly CurriculumLesson[] };
export type CurriculumGrade = { readonly grade: number; readonly chapters: readonly CurriculumChapter[] };

const plane = (id: string, name: string, description: string, build: () => CommandResult): LessonTemplate => ({ build, category: "plane", description, id, name });
const space = (id: string, name: string, description: string, build: () => CommandResult): LessonTemplate => ({ build, category: "space", description, id, name });
const graph = (id: string, name: string, description: string, command: string): LessonTemplate => ({ build: () => runCommand(command), category: "graph", description, id, name });

type At = (x: number, y: number) => readonly [number, number];

/* Shared plane helpers ----------------------------------------------------- */

/** Free points from coordinates, joined in order (closed). Marks: equal-length ticks per side. */
type Points = PointObject[] & { readonly 0: PointObject; readonly 1: PointObject; readonly 2: PointObject; readonly 3: PointObject };

function polygonOf(b: Builder, at: At, names: readonly string[], coords: readonly (readonly [number, number])[], marks: readonly number[] = []): Points {
  const points = names.map((name, index) => b.free(name, ...at(coords[index]![0], coords[index]![1])));
  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length]!;
    const mark = marks[index] ?? 0;
    b.segment(point, next, mark ? { equalMark: mark } : {});
  });
  return points as Points;
}

/** A, B free; C = rotation of B about A by 60° (stays equilateral when dragged). */
function equilateral(b: Builder, at: At, side = 4, names: readonly [string, string, string] = ["A", "B", "C"]): [PointObject, PointObject, PointObject] {
  const a = b.free(names[0], ...at(0, 0));
  const bb = b.free(names[1], ...at(side, 0));
  const c = b.must({ angle: 60, centerPointId: a.id, pointId: bb.id, type: "rotate-point" }, names[2]);
  return [a, bb, c];
}

/** Square ABCD from A, B (C, D rotations), dynamic. */
function square(b: Builder, at: At, side = 4, origin: readonly [number, number] = [0, 0]): [PointObject, PointObject, PointObject, PointObject] {
  const a = b.free("A", ...at(origin[0], origin[1]));
  const bb = b.free("B", ...at(origin[0] + side, origin[1]));
  const c = b.must({ angle: -90, centerPointId: bb.id, pointId: a.id, type: "rotate-point" }, "C");
  const d = b.must({ angle: 90, centerPointId: a.id, pointId: bb.id, type: "rotate-point" }, "D");
  return [a, bb, c, d];
}

function regularPolygon(b: Builder, at: At, sides: number, radius: number, names: readonly string[]): { o: PointObject; vertices: PointObject[] } {
  const o = b.free("O", ...at(0, 0));
  const first = b.free(names[0]!, ...at(radius * Math.cos(-Math.PI / 2 - Math.PI / sides), radius * Math.sin(-Math.PI / 2 - Math.PI / sides)));
  const vertices = [first];
  for (let index = 1; index < sides; index += 1) {
    vertices.push(b.must({ angle: (360 / sides) * index, centerPointId: o.id, pointId: first.id, type: "rotate-point" }, names[index]!));
  }
  return { o, vertices };
}

function joinClosed(b: Builder, points: readonly PointObject[], mark = 0): void {
  points.forEach((point, index) => b.segment(point, points[(index + 1) % points.length]!, mark ? { equalMark: mark } : {}));
}

/** Hidden point making a right angle at `foot` with `along` (rotation by ±90°): the line foot–point is perpendicular to foot–along. */
function perpendicularAt(b: Builder, foot: PointObject, along: PointObject, name: string, angle = 90): PointObject {
  return b.must({ angle, centerPointId: foot.id, pointId: along.id, type: "rotate-point" }, name, false);
}

/** A line through `foot`, perpendicular to foot–along, drawn evenly on both sides (two hidden ±90° points). */
function perpendicularLine(b: Builder, foot: PointObject, along: PointObject, options: Parameters<Builder["line"]>[2] = {}, scale = 1) {
  const far = scale === 1 ? along : b.must({ centerPointId: foot.id, factor: scale, pointId: along.id, type: "dilate-point" }, "s", false);
  const p = perpendicularAt(b, foot, far, "p", 90);
  const q = perpendicularAt(b, foot, far, "q", -90);
  return { line: b.line(q, p, options), p, q };
}

/* Shared solid helpers ----------------------------------------------------- */

type Vec3 = readonly [number, number, number];
type Extras = NonNullable<Solid["extras"]> | undefined;
const withExtras = (extras: Extras) => (extras ? { extras } : {});

/** Draws a solid, then gives its vertices by name so extra marks can be added. */
function solidThen(name: string, solid: Solid, then?: (p: (vertex: string) => PointObject, b: Builder) => void): CommandResult {
  const before = new Set(Object.keys(store().objects));
  const drawn = drawSolid(solid, name);
  if (!drawn.ok || !then) return drawn;

  const created = Object.values(store().objects).filter((object): object is PointObject => object.type === "point" && !before.has(object.id));
  const byName = new Map(created.map((point) => [point.name!.replace(/^([A-Z])\d+/, "$1"), point]));
  const builder = new Builder();
  then((vertex) => {
    const point = byName.get(vertex);
    if (!point) throw new Error(`Không có đỉnh ${vertex}`);
    return point;
  }, builder);
  builder.commit(name);
  return drawn;
}

const pyramidFaces = (n: number) => [Array.from({ length: n }, (_, i) => i), ...Array.from({ length: n }, (_, i) => [n, i, (i + 1) % n])];
const prismFaces = (n: number) => [
  Array.from({ length: n }, (_, i) => i),
  Array.from({ length: n }, (_, i) => n + i),
  ...Array.from({ length: n }, (_, i) => [i, (i + 1) % n, n + ((i + 1) % n), n + i]),
];
const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

/** S.ABCD with a parallelogram base (Bài 10–12, lớp 11). */
function pyramidParallelogram(extras: Extras): Solid {
  const A: Vec3 = [0, 0, 0], B: Vec3 = [4, 0, 0], C: Vec3 = [5.2, 3, 0], D: Vec3 = [1.2, 3, 0];
  return { ...withExtras(extras), faces: pyramidFaces(4), names: ["A", "B", "C", "D", "S"], vertices: [A, B, C, D, [2.2, 1.2, 4.2]] };
}

function regularSquarePyramid(a: number, h: number, extras: Extras): Solid {
  return { ...withExtras(extras), faces: pyramidFaces(4), names: ["A", "B", "C", "D", "S"], vertices: [[0, 0, 0], [a, 0, 0], [a, a, 0], [0, a, 0], [a / 2, a / 2, h]] };
}

function cube(a: number, extras: Extras): Solid {
  return {
    ...withExtras(extras),
    faces: prismFaces(4),
    names: ["A", "B", "C", "D", "A'", "B'", "C'", "D'"],
    vertices: [[0, 0, 0], [a, 0, 0], [a, a, 0], [0, a, 0], [0, 0, a], [a, 0, a], [a, a, a], [0, a, a]],
  };
}

/* Templates ------------------------------------------------------------------ */

const T: LessonTemplate[] = [
  /* ---------- Lớp 6 ---------- */
  plane("g6-point-line", "Điểm thuộc, không thuộc đường thẳng", "A, B ∈ d; M ∉ d", () =>
    fresh((b, at) => {
      const a = b.free("A", ...at(0, 0));
      const bb = b.free("B", ...at(3, 0.6));
      b.line(a, bb, { label: "d", labelPos: 1.1 });
      b.free("M", ...at(1.5, 2.2));
      return "A, B thuộc đường thẳng d; M không thuộc d";
    })),
  plane("g6-collinear", "Ba điểm thẳng hàng", "A, B, C thẳng hàng; D không thẳng hàng với A, B", () =>
    fresh((b, at) => {
      const a = b.free("A", ...at(0, 0));
      const c = b.free("C", ...at(6, 1.5));
      const line = b.line(a, c);
      b.onObject(line, ...at(2.8, 0.7), "B");
      b.free("D", ...at(2.5, 2.8));
      return "A, B, C cùng thuộc một đường thẳng: ba điểm thẳng hàng";
    })),
  plane("g6-rays", "Tia. Hai tia đối nhau", "Tia Ox, Oy đối nhau; điểm nằm giữa", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const x = b.free("x", ...at(4, 0), false);
      const y = b.must({ centerPointId: o.id, pointId: x.id, type: "reflect-point-point" }, "y", false);
      b.ray(o, x, { label: "x", labelPos: 1, labelSide: "below" });
      b.ray(o, y, { label: "y", labelPos: 1, labelSide: "below" });
      b.free("A", ...at(2, 0));
      b.free("B", ...at(-2.5, 0));
      return "Hai tia Ox, Oy chung gốc O và tạo thành đường thẳng: hai tia đối nhau";
    })),
  plane("g6-between", "Điểm nằm giữa hai điểm", "B nằm giữa A và C", () =>
    fresh((b, at) => {
      const a = b.free("A", ...at(0, 0));
      const c = b.free("C", ...at(6, 0));
      const ac = b.segment(a, c);
      b.onObject(ac, ...at(2.4, 0), "B");
      return "Điểm B nằm giữa hai điểm A và C";
    })),
  plane("g6-segment", "Đoạn thẳng. Độ dài đoạn thẳng", "Đoạn AB dài 5 cm", () =>
    fresh((b, at) => {
      const a = b.free("A", ...at(0, 0));
      const bb = b.free("B", ...at(5, 0));
      b.segment(a, bb, { label: "5 cm", labelSide: "below" });
      return "Đoạn thẳng AB có độ dài 5 cm";
    })),
  plane("g6-midpoint", "Trung điểm của đoạn thẳng", "M là trung điểm AB: MA = MB", () =>
    fresh((b, at) => {
      const a = b.free("A", ...at(0, 0));
      const bb = b.free("B", ...at(6, 0));
      const m = b.must({ pointAId: a.id, pointBId: bb.id, type: "midpoint" }, "M");
      b.segment(a, m, { equalMark: 1 });
      b.segment(m, bb, { equalMark: 1 });
      return "M là trung điểm của đoạn thẳng AB: MA = MB = AB/2";
    })),
  plane("g6-angle", "Góc xOy", "Đỉnh O, hai cạnh Ox, Oy", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const x = b.free("x", ...at(4.5, 0), false);
      const y = b.free("y", ...at(2.2, 3.4), false);
      b.ray(o, x, { label: "x", labelPos: 1, labelSide: "below" });
      b.ray(o, y, { label: "y", labelPos: 1, labelSide: "above" });
      b.angle(x, o, y, { measure: false });
      return "Góc xOy có đỉnh O, hai cạnh là hai tia Ox, Oy";
    })),
  plane("g6-angle-kinds", "Góc nhọn, vuông, tù, bẹt", "Bốn loại góc theo số đo", () =>
    fresh((b, at) => {
      const kinds: readonly [string, number, number][] = [["O", 0, 50], ["P", 5, 90], ["Q", 10.5, 130], ["R", 17.5, 180]];
      kinds.forEach(([name, x0, degrees]) => {
        const v = b.free(name, ...at(x0, 0));
        const a = b.free(`${name.toLowerCase()}1`, ...at(x0 + 3, 0), false);
        const c = b.must({ angle: degrees, centerPointId: v.id, pointId: a.id, type: "rotate-point" }, `${name.toLowerCase()}2`, false);
        b.segment(v, a);
        b.segment(v, c);
        if (degrees === 90) b.rightAngle(a, v, c);
        else b.angle(a, v, c, { measure: true, radius: 0.6 });
      });
      return "Góc nhọn (< 90°), góc vuông (= 90°), góc tù (từ 90° đến 180°), góc bẹt (= 180°)";
    })),
  plane("g6-equilateral", "Tam giác đều", "Ba cạnh bằng nhau, ba góc bằng 60°", () =>
    fresh((b, at) => {
      const [a, bb, c] = equilateral(b, at, 4);
      b.segment(a, bb, { equalMark: 1 });
      b.segment(bb, c, { equalMark: 1 });
      b.segment(c, a, { equalMark: 1 });
      return "Tam giác đều ABC: AB = BC = CA";
    })),
  plane("g6-square", "Hình vuông", "Bốn cạnh bằng nhau, bốn góc vuông", () =>
    fresh((b, at) => {
      const [a, bb, c, d] = square(b, at, 4);
      joinClosed(b, [a, bb, c, d], 1);
      b.rightAngle(d, a, bb);
      b.rightAngle(a, bb, c);
      b.rightAngle(bb, c, d);
      b.rightAngle(c, d, a);
      return "Hình vuông ABCD: bốn cạnh bằng nhau, bốn góc vuông";
    })),
  plane("g6-hexagon", "Lục giác đều", "Sáu cạnh bằng nhau, chia thành 6 tam giác đều", () =>
    fresh((b, at) => {
      const { o, vertices } = regularPolygon(b, at, 6, 2.6, ["A", "B", "C", "D", "E", "F"]);
      joinClosed(b, vertices, 1);
      [0, 1, 2].forEach((i) => b.segment(vertices[i]!, vertices[i + 3]!, true));
      void o;
      return "Lục giác đều ABCDEF: sáu cạnh bằng nhau, ba đường chéo chính cắt nhau tại O";
    })),
  plane("g6-rectangle", "Hình chữ nhật", "Bốn góc vuông, các cạnh đối bằng nhau", () =>
    fresh((b, at) => {
      const [a, bb, c, d] = polygonOf(b, at, ["A", "B", "C", "D"], [[0, 0], [5, 0], [5, 3], [0, 3]], [1, 2, 1, 2]);
      b.rightAngle(d, a, bb);
      b.rightAngle(a, bb, c);
      b.rightAngle(bb, c, d);
      b.rightAngle(c, d, a);
      return "Hình chữ nhật ABCD: AB = CD, AD = BC, bốn góc vuông";
    })),
  plane("g6-rhombus", "Hình thoi", "Bốn cạnh bằng nhau, hai đường chéo vuông góc", () =>
    fresh((b, at) => {
      const [a, bb, c, d] = polygonOf(b, at, ["A", "B", "C", "D"], [[0, 0], [3, -2], [6, 0], [3, 2]], [1, 1, 1, 1]);
      b.segment(a, c, true);
      b.segment(bb, d, true);
      return "Hình thoi ABCD: bốn cạnh bằng nhau, AC ⊥ BD";
    })),
  plane("g6-parallelogram", "Hình bình hành", "Các cạnh đối song song và bằng nhau", () =>
    fresh((b, at) => {
      polygonOf(b, at, ["A", "B", "C", "D"], [[0, 0], [5, 0], [6.5, 3], [1.5, 3]], [1, 2, 1, 2]);
      return "Hình bình hành ABCD: AB = CD, AD = BC";
    })),
  plane("g6-isosceles-trapezoid", "Hình thang cân", "Hai cạnh bên bằng nhau, hai góc kề đáy bằng nhau", () =>
    fresh((b, at) => {
      const [a, bb, c, d] = polygonOf(b, at, ["A", "B", "C", "D"], [[0, 0], [6, 0], [4.5, 3], [1.5, 3]], [0, 1, 0, 1]);
      b.angle(bb, a, d, { measure: false });
      b.angle(c, bb, a, { measure: false });
      return "Hình thang cân ABCD (AB ∥ CD): AD = BC, góc A = góc B";
    })),
  plane("g6-trapezoid-area", "Diện tích hình thang", "Đường cao DH, S = (a + b)·h/2", () =>
    fresh((b, at) => {
      const [a, bb, c, d] = polygonOf(b, at, ["A", "B", "C", "D"], [[0, 0], [7, 0], [5, 3], [1.5, 3]]);
      const h = b.must({ linePointAId: a.id, linePointBId: bb.id, pointId: d.id, type: "projection-point" }, "H");
      b.segment(d, h, { dashed: true, label: "h", labelSide: "below" });
      b.rightAngle(d, h, bb);
      void c;
      return "Diện tích hình thang: S = (AB + CD)·DH / 2";
    })),
  plane("g6-parallelogram-area", "Diện tích hình bình hành", "Đường cao DH, S = a·h", () =>
    fresh((b, at) => {
      const [a, bb, , d] = polygonOf(b, at, ["A", "B", "C", "D"], [[0, 0], [5, 0], [6.5, 3], [1.5, 3]]);
      const h = b.must({ linePointAId: a.id, linePointBId: bb.id, pointId: d.id, type: "projection-point" }, "H");
      b.segment(d, h, { dashed: true, label: "h", labelSide: "below" });
      b.rightAngle(d, h, bb);
      return "Diện tích hình bình hành: S = AB·DH";
    })),
  plane("g6-axis-symmetry", "Hình có trục đối xứng", "Tam giác cân có trục đối xứng AH", () =>
    fresh((b, at) => {
      const bb = b.free("B", ...at(0, 0));
      const c = b.free("C", ...at(6, 0));
      const h = b.must({ pointAId: bb.id, pointBId: c.id, type: "midpoint" }, "H");
      const top = b.free("t", ...at(3, 5.2), false);
      const axis = b.line(h, top, { dashed: "dashdot", color: "#c2410c", label: "d", labelPos: 1.15 });
      const a = b.onObject(axis, ...at(3, 4), "A");
      b.segment(a, bb, { equalMark: 1 });
      b.segment(a, c, { equalMark: 1 });
      b.segment(bb, h, { equalMark: 2 });
      b.segment(h, c, { equalMark: 2 });
      b.rightAngle(a, h, c);
      return "Tam giác cân ABC nhận đường thẳng AH làm trục đối xứng";
    })),
  plane("g6-reflection-line", "Hình đối xứng qua một đường thẳng", "Tam giác A'B'C' đối xứng với ABC qua d", () =>
    fresh((b, at) => {
      const p = b.free("p", ...at(4, -1), false);
      const q = b.free("q", ...at(4, 4.5), false);
      const d = b.line(p, q, { dashed: "dashdot", color: "#c2410c", label: "d", labelPos: 1 });
      const pts = [b.free("A", ...at(1, 3)), b.free("B", ...at(0, 0.5)), b.free("C", ...at(2.8, 1))];
      const images = pts.map((point) => b.must({ lineId: d.id, pointId: point.id, type: "reflect-line-point" }, `${point.name}'`));
      joinClosed(b, pts);
      joinClosed(b, images);
      return "Hai tam giác ABC và A'B'C' đối xứng nhau qua đường thẳng d";
    })),
  plane("g6-center-symmetry", "Hình có tâm đối xứng", "Hình bình hành nhận O làm tâm đối xứng", () =>
    fresh((b, at) => {
      const [a, bb, c, d] = polygonOf(b, at, ["A", "B", "C", "D"], [[0, 0], [5, 0], [6.5, 3], [1.5, 3]]);
      b.segment(a, c, true);
      b.segment(bb, d, true);
      b.point({ pointAId: a.id, pointBId: c.id, type: "midpoint" }, "O");
      return "Hình bình hành ABCD có tâm đối xứng O (giao điểm hai đường chéo)";
    })),
  plane("g6-reflection-point", "Hình đối xứng qua một điểm", "Tam giác A'B'C' đối xứng với ABC qua O", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(3.5, 1.5));
      const pts = [b.free("A", ...at(1, 3)), b.free("B", ...at(0, 0.8)), b.free("C", ...at(2.5, 1.2))];
      const images = pts.map((point) => b.must({ centerPointId: o.id, pointId: point.id, type: "reflect-point-point" }, `${point.name}'`));
      joinClosed(b, pts);
      joinClosed(b, images);
      pts.forEach((point, index) => b.segment(point, images[index]!, { color: "#94a3b8", dashed: true, width: 1 }));
      return "Hai tam giác ABC và A'B'C' đối xứng nhau qua điểm O";
    })),

  /* ---------- Lớp 7 ---------- */
  plane("g7-supplementary", "Hai góc kề bù", "xOz + zOy = 180°", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const x = b.free("x", ...at(-4, 0), false);
      const y = b.must({ centerPointId: o.id, pointId: x.id, type: "reflect-point-point" }, "y", false);
      const z = b.free("z", ...at(1.6, 3), false);
      [[x, "x"], [y, "y"], [z, "z"]].forEach(([p, n]) => b.ray(o, p as PointObject, { label: n as string, labelPos: 1, labelSide: n === "z" ? "above" : "below" }));
      b.angle(z, o, x, { measure: true, radius: 0.7 });
      b.angle(y, o, z, { measure: true, radius: 0.55 });
      return "Hai góc kề bù xOz và zOy có tổng số đo bằng 180°";
    })),
  plane("g7-vertical", "Hai góc đối đỉnh", "Hai đường thẳng cắt nhau tạo hai cặp góc đối đỉnh", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const a = b.free("x", ...at(3.5, 1.2), false);
      const c = b.free("y", ...at(1.2, 3.2), false);
      const a2 = b.must({ centerPointId: o.id, pointId: a.id, type: "reflect-point-point" }, "x'", false);
      const c2 = b.must({ centerPointId: o.id, pointId: c.id, type: "reflect-point-point" }, "y'", false);
      b.line(a2, a, { label: "x", labelPos: 1 });
      b.line(c2, c, { label: "y", labelPos: 1 });
      b.angle(a, o, c, { arcs: 1, measure: false });
      b.angle(a2, o, c2, { arcs: 1, measure: false });
      b.angle(c, o, a2, { arcs: 2, measure: false });
      b.angle(c2, o, a, { arcs: 2, measure: false });
      return "Hai góc đối đỉnh thì bằng nhau: xOy = x'Oy', yOx' = y'Ox";
    })),
  plane("g7-bisector", "Tia phân giác của một góc", "Ot là tia phân giác của góc xOy", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const x = b.free("x", ...at(4.5, 0), false);
      const y = b.free("y", ...at(1.4, 4), false);
      const t = b.must({ pointAId: x.id, pointCId: y.id, type: "angle-bisector-point", vertexPointId: o.id }, "t", false);
      b.ray(o, x, { label: "x", labelPos: 1, labelSide: "below" });
      b.ray(o, y, { label: "y", labelPos: 1 });
      b.ray(o, t, { color: "#c2410c", label: "t", labelPos: 1 });
      b.angle(x, o, t, { measure: false, radius: 0.6 });
      b.angle(t, o, y, { measure: false, radius: 0.75 });
      return "Tia Ot nằm giữa Ox, Oy và xOt = tOy: Ot là tia phân giác của góc xOy";
    })),
  plane("g7-parallel-angles", "Hai đường thẳng song song, góc so le trong, đồng vị", "a ∥ b, đường thẳng c cắt a, b tại M, N", () =>
    fresh((b, at) => {
      const a1 = b.free("a1", ...at(-1, 3), false);
      const a2 = b.free("a2", ...at(6, 3), false);
      const la = b.line(a1, a2, { label: "a", labelPos: 1.1 });
      const b1 = b.free("b1", ...at(-1, 0), false);
      const b2 = b.must({ lineId: la.id, pointId: b1.id, type: "parallel-line-point" }, "b2", false);
      const lb = b.line(b1, b2, { label: "b", labelPos: 1.1 });
      const c1 = b.free("c1", ...at(1, -1.2), false);
      const c2 = b.free("c2", ...at(4, 4.5), false);
      const lc = b.line(c1, c2, { label: "c", labelPos: 1.05 });
      const m = b.must({ index: 0, sourceAId: la.id, sourceBId: lc.id, type: "intersection" }, "M");
      const n = b.must({ index: 0, sourceAId: lb.id, sourceBId: lc.id, type: "intersection" }, "N");
      b.angle(a1, m, n, { measure: false, radius: 0.55 });
      b.angle(b2, n, m, { measure: false, radius: 0.55 });
      b.angle(c2, m, a2, { arcs: 2, measure: false, radius: 0.5 });
      b.angle(m, n, b2, { arcs: 2, measure: false, radius: 0.5 });
      return "a ∥ b: các cặp góc so le trong bằng nhau, các cặp góc đồng vị bằng nhau";
    })),
  plane("g7-euclid", "Tiên đề Euclid", "Qua M ngoài a chỉ có một đường thẳng b ∥ a", () =>
    fresh((b, at) => {
      const a1 = b.free("a1", ...at(0, 0), false);
      const a2 = b.free("a2", ...at(6, 0.4), false);
      const la = b.line(a1, a2, { label: "a", labelPos: 1.05 });
      const m = b.free("M", ...at(2.5, 2.5));
      const n = b.must({ lineId: la.id, pointId: m.id, type: "parallel-line-point" }, "n", false);
      b.line(m, n, { color: "#c2410c", label: "b", labelPos: 1.1 });
      return "Qua điểm M nằm ngoài đường thẳng a, chỉ có một đường thẳng b song song với a";
    })),
  plane("g7-perp-parallel", "Từ vuông góc đến song song", "a ⊥ c, b ⊥ c thì a ∥ b", () =>
    fresh((b, at) => {
      const c1 = b.free("c1", ...at(0, 0), false);
      const c2 = b.free("c2", ...at(7, 0), false);
      const lc = b.line(c1, c2, { label: "c", labelPos: 1.05 });
      const m = b.onObject(lc, ...at(2, 0), "M");
      const n = b.onObject(lc, ...at(5, 0), "N");
      const { p: ma } = perpendicularLine(b, m, n, { label: "a", labelPos: 0.95 }, 0.8);
      const { p: nb } = perpendicularLine(b, n, c2, { label: "b", labelPos: 0.95 }, 0.4);
      b.rightAngle(ma, m, n);
      b.rightAngle(nb, n, c2);
      return "Hai đường thẳng phân biệt cùng vuông góc với c thì song song với nhau";
    })),
  plane("g7-bisectors-supplementary", "Phân giác của hai góc kề bù", "Hai tia phân giác vuông góc với nhau (định lí)", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const x = b.free("x", ...at(-4, 0), false);
      const y = b.must({ centerPointId: o.id, pointId: x.id, type: "reflect-point-point" }, "y", false);
      const z = b.free("z", ...at(1.2, 3.5), false);
      const m = b.must({ pointAId: x.id, pointCId: z.id, type: "angle-bisector-point", vertexPointId: o.id }, "m", false);
      const n = b.must({ pointAId: z.id, pointCId: y.id, type: "angle-bisector-point", vertexPointId: o.id }, "n", false);
      [[x, "x"], [y, "y"], [z, "z"]].forEach(([p, l]) => b.ray(o, p as PointObject, { label: l as string, labelPos: 1, labelSide: l === "z" ? "above" : "below" }));
      b.ray(o, m, { color: "#c2410c", dashed: true, label: "m", labelPos: 1 });
      b.ray(o, n, { color: "#c2410c", dashed: true, label: "n", labelPos: 1 });
      b.rightAngle(m, o, n);
      return "Định lí: hai tia phân giác của hai góc kề bù vuông góc với nhau";
    })),
  plane("g7-angle-sum", "Tổng các góc trong một tam giác", "A + B + C = 180°", () =>
    withTriangle("tam giác 6 4.5 65", (a, bb, c, b) => {
      b.angle(bb, a, c, { measure: true });
      b.angle(c, bb, a, { measure: true });
      b.angle(a, c, bb, { measure: true });
      return "Tổng ba góc của tam giác ABC bằng 180°";
    })),
  plane("g7-exterior-angle", "Góc ngoài của tam giác", "ACx = A + B", () =>
    withTriangle("tam giác 5 4.5 60", (a, bb, c, b) => {
      const x = b.must({ factor: 1.8, centerPointId: bb.id, pointId: c.id, type: "dilate-point" }, "x", false);
      b.segment(c, x, { label: "x", labelPos: 1 });
      b.angle(x, c, a, { measure: false, radius: 0.5, arcs: 2 });
      b.angle(c, a, bb, { measure: false });
      b.angle(a, bb, c, { measure: false });
      return "Góc ngoài ACx bằng tổng hai góc trong không kề với nó: ACx = A + B";
    })),
  plane("g7-sss", "Trường hợp cạnh – cạnh – cạnh", "ΔABC = ΔA'B'C' (c.c.c)", () => congruentPair("sss")),
  plane("g7-sas", "Trường hợp cạnh – góc – cạnh", "ΔABC = ΔA'B'C' (c.g.c)", () => congruentPair("sas")),
  plane("g7-asa", "Trường hợp góc – cạnh – góc", "ΔABC = ΔA'B'C' (g.c.g)", () => congruentPair("asa")),
  plane("g7-right-congruent", "Hai tam giác vuông bằng nhau", "Cạnh huyền – cạnh góc vuông", () =>
    fresh((b, at) => {
      const make = (dx: number, suffix: string) => {
        const a = b.free(`A${suffix}`, ...at(dx, 0));
        const bb = b.free(`B${suffix}`, ...at(dx + 3, 0));
        const c = b.free(`C${suffix}`, ...at(dx, 4));
        b.segment(a, bb, { equalMark: 1 });
        b.segment(bb, c, { equalMark: 2 });
        b.segment(c, a);
        b.rightAngle(bb, a, c);
      };
      make(0, "");
      make(5, "'");
      return "Hai tam giác vuông có cạnh huyền và một cạnh góc vuông tương ứng bằng nhau thì bằng nhau";
    })),
  plane("g7-isosceles", "Tam giác cân", "AB = AC, góc B = góc C, AH là đường cao, trung tuyến", () =>
    fresh((b, at) => {
      const bb = b.free("B", ...at(0, 0));
      const c = b.free("C", ...at(6, 0));
      const h = b.must({ pointAId: bb.id, pointBId: c.id, type: "midpoint" }, "H");
      const k = perpendicularAt(b, h, c, "k");
      const axis = b.line(h, k, { visible: false });
      const a = b.onObject(axis, ...at(3, 4.2), "A");
      b.segment(a, bb, { equalMark: 1 });
      b.segment(a, c, { equalMark: 1 });
      b.segment(bb, c);
      b.segment(a, h, true);
      b.angle(c, bb, a, { measure: false });
      b.angle(a, c, bb, { measure: false });
      b.rightAngle(a, h, c);
      return "Tam giác ABC cân tại A: AB = AC, góc B = góc C; AH vừa là đường cao vừa là trung tuyến";
    })),
  plane("g7-perp-bisector", "Đường trung trực của đoạn thẳng", "M thuộc trung trực d của AB: MA = MB", () =>
    fresh((b, at) => {
      const a = b.free("A", ...at(0, 0));
      const bb = b.free("B", ...at(6, 0));
      const i = b.must({ pointAId: a.id, pointBId: bb.id, type: "midpoint" }, "I");
      const ab = b.segment(a, bb);
      const { line: d, p: k } = perpendicularLine(b, i, bb, { color: "#c2410c", label: "d", labelPos: 0.06 }, 1.3);
      const m = b.onObject(d, ...at(3, 3.2), "M");
      b.segment(m, a, { dashed: true, equalMark: 2 });
      b.segment(m, bb, { dashed: true, equalMark: 2 });
      b.rightAngle(k, i, bb);
      void ab;
      return "Điểm M nằm trên đường trung trực d của AB thì MA = MB";
    })),
  plane("g7-perp-oblique", "Đường vuông góc và đường xiên", "AH ⊥ d, AB là đường xiên, AH < AB", () =>
    fresh((b, at) => {
      const p = b.free("p", ...at(-1, 0), false);
      const q = b.free("q", ...at(7, 0), false);
      const d = b.line(p, q, { label: "d", labelPos: 1.05 });
      const a = b.free("A", ...at(2, 3.5));
      const h = b.must({ lineId: d.id, pointId: a.id, type: "line-projection-point" }, "H");
      const bb = b.onObject(d, ...at(5, 0), "B");
      b.segment(a, h);
      b.segment(a, bb);
      b.segment(h, bb, { color: "#c2410c", label: "hình chiếu", labelSide: "below" });
      b.rightAngle(a, h, bb);
      return "AH là đường vuông góc, AB là đường xiên, HB là hình chiếu của AB trên d: AH < AB";
    })),
  plane("g7-triangle-inequality", "Bất đẳng thức tam giác", "|b − c| < a < b + c", () =>
    withTriangle("tam giác 6 4 50", (a, bb, c, b) => {
      b.segment(bb, c, { label: "a", labelSide: "above", sloped: true });
      b.segment(c, a, { label: "b", labelSide: "above", sloped: true });
      b.segment(a, bb, { label: "c", labelSide: "below" });
      return "Trong một tam giác, mỗi cạnh nhỏ hơn tổng và lớn hơn hiệu hai cạnh còn lại";
    })),
  plane("g7-angle-bisectors", "Ba đường phân giác, tâm I", "Ba đường phân giác đồng quy tại I cách đều ba cạnh", () =>
    withTriangle("tam giác 6 5 60", (a, bb, c, b) => {
      const i = b.must({ ...tri(a, bb, c), type: "incenter" }, "I");
      [a, bb, c].forEach((v) => b.segment(v, i, { color: "#c2410c" }));
      b.angle(bb, a, i, { measure: false, radius: 0.6 });
      b.angle(i, a, c, { measure: false, radius: 0.7 });
      return "Ba đường phân giác của tam giác ABC cùng đi qua điểm I";
    })),
  plane("g7-perp-bisectors", "Ba đường trung trực, tâm O", "Ba đường trung trực đồng quy tại O cách đều ba đỉnh", () =>
    withTriangle("tam giác 6 5 65", (a, bb, c, b) => {
      const o = b.must({ ...tri(a, bb, c), type: "circumcenter-point" }, "O");
      ([[a, bb, "M"], [bb, c, "N"], [c, a, "P"]] as const).forEach(([p, q, name]) => {
        const m = b.must({ pointAId: p.id, pointBId: q.id, type: "midpoint" }, name);
        b.segment(o, m, { color: "#c2410c", dashed: true });
        b.rightAngle(o, m, q);
      });
      b.circleThrough(o, a, { color: "#94a3b8" });
      return "Ba đường trung trực của tam giác ABC cùng đi qua O: OA = OB = OC";
    })),

  /* ---------- Lớp 8 ---------- */
  plane("g8-quadrilateral", "Tứ giác lồi", "A + B + C + D = 360°, hai đường chéo", () =>
    fresh((b, at) => {
      const [a, bb, c, d] = polygonOf(b, at, ["A", "B", "C", "D"], [[0, 0], [5.5, -0.5], [6.5, 3.2], [1.2, 3.8]]);
      b.segment(a, c, true);
      b.segment(bb, d, true);
      b.angle(bb, a, d, { measure: true });
      b.angle(c, bb, a, { measure: true });
      b.angle(d, c, bb, { measure: true });
      b.angle(a, d, c, { measure: true });
      return "Tổng bốn góc của tứ giác ABCD bằng 360°";
    })),
  plane("g8-isosceles-trapezoid", "Hình thang cân", "AD = BC, AC = BD, hai góc kề đáy bằng nhau", () =>
    fresh((b, at) => {
      const [a, bb, c, d] = polygonOf(b, at, ["A", "B", "C", "D"], [[0, 0], [7, 0], [5.2, 3], [1.8, 3]], [0, 1, 0, 1]);
      b.segment(a, c, { dashed: true });
      b.segment(bb, d, { dashed: true });
      b.angle(bb, a, d, { measure: false });
      b.angle(c, bb, a, { measure: false });
      return "Hình thang cân ABCD: hai cạnh bên bằng nhau, hai đường chéo bằng nhau";
    })),
  plane("g8-rectangle", "Hình chữ nhật", "Hai đường chéo bằng nhau, cắt nhau tại trung điểm O", () =>
    fresh((b, at) => {
      const [a, bb, c, d] = polygonOf(b, at, ["A", "B", "C", "D"], [[0, 0], [6, 0], [6, 3.5], [0, 3.5]]);
      const o = b.must({ pointAId: a.id, pointBId: c.id, type: "midpoint" }, "O");
      [a, bb, c, d].forEach((v) => b.segment(o, v, { equalMark: 1 }));
      b.rightAngle(d, a, bb);
      return "Hình chữ nhật ABCD: OA = OB = OC = OD";
    })),
  plane("g8-right-median", "Trung tuyến ứng với cạnh huyền", "AM = BC/2 trong tam giác vuông", () =>
    withTriangle("tam giác vuông 4 3", (a, bb, c, b) => {
      const m = b.must({ pointAId: bb.id, pointBId: c.id, type: "midpoint" }, "M");
      b.segment(a, m, { equalMark: 1 });
      b.segment(bb, m, { equalMark: 1 });
      b.segment(m, c, { equalMark: 1 });
      b.rightAngle(bb, a, c);
      return "Trong tam giác vuông, trung tuyến ứng với cạnh huyền bằng nửa cạnh huyền";
    })),
  plane("g8-rhombus", "Hình thoi", "Hai đường chéo vuông góc tại O và là phân giác các góc", () =>
    fresh((b, at) => {
      const [a, bb, c, d] = polygonOf(b, at, ["A", "B", "C", "D"], [[0, 0], [3.2, -2.2], [6.4, 0], [3.2, 2.2]], [1, 1, 1, 1]);
      b.segment(a, c);
      b.segment(bb, d);
      const o = b.must({ pointAId: a.id, pointBId: c.id, type: "midpoint" }, "O");
      b.rightAngle(c, o, d);
      return "Hình thoi ABCD: AC ⊥ BD tại O";
    })),
  plane("g8-square-diagonals", "Hình vuông", "Hai đường chéo bằng nhau, vuông góc tại trung điểm", () =>
    fresh((b, at) => {
      const [a, bb, c, d] = square(b, at, 4);
      joinClosed(b, [a, bb, c, d], 1);
      b.segment(a, c);
      b.segment(bb, d);
      const o = b.must({ pointAId: a.id, pointBId: c.id, type: "midpoint" }, "O");
      b.rightAngle(c, o, d);
      b.rightAngle(d, a, bb);
      return "Hình vuông ABCD: AC = BD, AC ⊥ BD tại trung điểm O";
    })),
  plane("g8-thales", "Định lí Thalès trong tam giác", "MN ∥ BC thì AM/AB = AN/AC", () =>
    withTriangle("tam giác 6 5 60", (a, bb, c, b) => {
      const m = b.must({ centerPointId: a.id, factor: 0.6, pointId: bb.id, type: "dilate-point" }, "M");
      const n = b.must({ centerPointId: a.id, factor: 0.6, pointId: c.id, type: "dilate-point" }, "N");
      b.segment(m, n, { color: "#c2410c" });
      return "MN ∥ BC ⇒ AM/AB = AN/AC (định lí Thalès)";
    })),
  plane("g8-bisector-property", "Tính chất đường phân giác", "AD là phân giác: DB/DC = AB/AC", () =>
    withTriangle("tam giác 6 4 70", (a, bb, c, b) => {
      const bc = b.line(bb, c, { visible: false });
      const t = b.must({ pointAId: bb.id, pointCId: c.id, type: "angle-bisector-point", vertexPointId: a.id }, "t", false);
      const at = b.line(a, t, { visible: false });
      const d = b.must({ index: 0, sourceAId: at.id, sourceBId: bc.id, type: "intersection" }, "D");
      b.segment(a, d, { color: "#c2410c" });
      b.angle(bb, a, d, { measure: false, radius: 0.6 });
      b.angle(d, a, c, { measure: false, radius: 0.6 });
      return "AD là đường phân giác của tam giác ABC: DB/DC = AB/AC";
    })),
  plane("g8-similar-parallel", "Hai tam giác đồng dạng", "MN ∥ BC ⇒ ΔAMN ∽ ΔABC", () =>
    withTriangle("tam giác 6 5 55", (a, bb, c, b) => {
      const m = b.must({ centerPointId: a.id, factor: 0.55, pointId: bb.id, type: "dilate-point" }, "M");
      const n = b.must({ centerPointId: a.id, factor: 0.55, pointId: c.id, type: "dilate-point" }, "N");
      b.segment(m, n, { color: "#c2410c" });
      b.angle(n, m, a, { measure: false, radius: 0.4 });
      b.angle(c, bb, a, { measure: false, radius: 0.4 });
      return "Đường thẳng song song với một cạnh tạo thành tam giác đồng dạng: ΔAMN ∽ ΔABC";
    })),
  plane("g8-similar-cases", "Các trường hợp đồng dạng", "ΔA'B'C' ∽ ΔABC (tỉ số k = 1,6)", () =>
    fresh((b, at) => {
      const o = b.free("o", ...at(-2, -1), false);
      const pts = [b.free("A", ...at(0.8, 2.5)), b.free("B", ...at(0, 0)), b.free("C", ...at(2.6, 0.2))];
      const images = pts.map((p) => b.must({ centerPointId: o.id, factor: 1.6, pointId: p.id, type: "dilate-point" }, `${p.name}'`));
      joinClosed(b, pts);
      joinClosed(b, images);
      [pts, images].forEach(([a, bb, c]) => {
        b.angle(c!, bb!, a!, { measure: false, radius: 0.4 });
        b.angle(a!, c!, bb!, { arcs: 2, measure: false, radius: 0.4 });
      });
      return "ΔA'B'C' ∽ ΔABC: các góc tương ứng bằng nhau, các cạnh tương ứng tỉ lệ (k = 1,6)";
    })),
  plane("g8-pythagoras", "Định lí Pythagore", "BC² = AB² + AC²: hình vuông dựng trên ba cạnh", () =>
    fresh((b, at) => {
      const a = b.free("A", ...at(0, 0));
      const bb = b.free("B", ...at(3, 0));
      const c = b.free("C", ...at(0, 4));
      joinClosed(b, [a, bb, c]);
      b.rightAngle(bb, a, c);
      const sq = (p: PointObject, q: PointObject, n1: string, n2: string, fill: string) => {
        const r = b.must({ angle: -90, centerPointId: q.id, pointId: p.id, type: "rotate-point" }, n1);
        const s = b.must({ angle: 90, centerPointId: p.id, pointId: q.id, type: "rotate-point" }, n2);
        b.polygon([p, q, r, s], { fill, fillOpacity: 0.15 });
      };
      sq(bb, a, "D", "E", "#2563eb");
      sq(a, c, "F", "G", "#16a34a");
      sq(c, bb, "H", "K", "#c2410c");
      return "Định lí Pythagore: BC² = AB² + AC²";
    })),
  plane("g8-homothety", "Hình đồng dạng (phép vị tự)", "A'B'C'D' là ảnh của ABCD, tâm O, k = 2", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const pts = [b.free("A", ...at(1.2, 0.4)), b.free("B", ...at(2.6, 0.2)), b.free("C", ...at(2.8, 1.6)), b.free("D", ...at(1.4, 1.8))];
      const images = pts.map((p) => b.must({ centerPointId: o.id, factor: 2, pointId: p.id, type: "dilate-point" }, `${p.name}'`));
      joinClosed(b, pts);
      joinClosed(b, images);
      images.forEach((p) => b.segment(o, p, { color: "#94a3b8", dashed: true, width: 1 }));
      return "Hình A'B'C'D' đồng dạng phối cảnh với ABCD: OA' = 2·OA, …";
    })),
  space("g8-pyr-tri-apothem", "Hình chóp tam giác đều, trung đoạn", "S.ABC đều, H trọng tâm đáy, SM là trung đoạn", () => {
    const a = 4, h = 3.6;
    const A: Vec3 = [0, 0, 0], B: Vec3 = [a, 0, 0], C: Vec3 = [a / 2, (a * Math.sqrt(3)) / 2, 0];
    const H: Vec3 = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, 0];
    return solidThen("Chóp tam giác đều S.ABC", {
      extras: { points: [{ at: H, name: "H" }, { at: mid(A, B), name: "M" }], rightAngles: [["S", "H", "M"], ["S", "M", "B"]], segments: [["S", "H"], ["S", "M"], ["C", "M"]] },
      faces: pyramidFaces(3), names: ["A", "B", "C", "S"], vertices: [A, B, C, [H[0], H[1], h]],
    });
  }),
  space("g8-pyr-square-apothem", "Hình chóp tứ giác đều, trung đoạn", "S.ABCD đều, SO ⊥ đáy, SM là trung đoạn", () => {
    const a = 4;
    return solidThen("Chóp tứ giác đều S.ABCD", regularSquarePyramid(a, 3.6, {
      points: [{ at: [a / 2, a / 2, 0], name: "O" }, { at: [a / 2, 0, 0], name: "M" }],
      rightAngles: [["S", "O", "M"], ["S", "M", "B"]],
      segments: [["S", "O"], ["S", "M"], ["O", "M"]],
    }));
  }),

  /* ---------- Lớp 9 ---------- */
  plane("g9-trig-ratios", "Tỉ số lượng giác của góc nhọn", "Cạnh đối, cạnh kề, cạnh huyền của góc B", () =>
    fresh((b, at) => {
      const a = b.free("A", ...at(0, 0));
      const bb = b.free("B", ...at(5, 0));
      const c = b.free("C", ...at(0, 3.5));
      b.segment(a, bb, { label: "cạnh kề", labelSide: "below" });
      b.segment(a, c, { label: "cạnh đối", labelSide: "above", sloped: true });
      b.segment(bb, c, { label: "cạnh huyền", labelSide: "above", sloped: true });
      b.rightAngle(bb, a, c);
      b.angle(c, bb, a, { label: "α", measure: false, radius: 0.7 });
      return "sin α = đối/huyền, cos α = kề/huyền, tan α = đối/kề, cot α = kề/đối";
    })),
  plane("g9-side-angle", "Hệ thức giữa cạnh và góc trong tam giác vuông", "b = a·sin B = c·tan B", () =>
    fresh((b, at) => {
      const a = b.free("A", ...at(0, 0));
      const bb = b.free("B", ...at(5, 0));
      const c = b.free("C", ...at(0, 3.5));
      b.segment(a, bb, { label: "c", labelSide: "below" });
      b.segment(a, c, { label: "b", labelSide: "above", sloped: true });
      b.segment(bb, c, { label: "a", labelSide: "above", sloped: true });
      b.rightAngle(bb, a, c);
      b.angle(c, bb, a, { measure: false, radius: 0.7 });
      b.angle(a, c, bb, { arcs: 2, measure: false, radius: 0.6 });
      return "b = a·sin B = a·cos C, b = c·tan B = c·cot C";
    })),
  plane("g9-circle", "Đường tròn (O; R)", "Điểm nằm trong, trên, ngoài đường tròn", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const circle = b.circleRadius(o, 2.5);
      const a = b.onCircle(circle, o, 2.5, 35, "A");
      b.segment(o, a, { label: "R", labelSide: "above", sloped: true });
      b.free("M", ...at(-0.9, -0.8));
      b.free("N", ...at(3.6, -1.6));
      return "OM < R: M nằm trong; OA = R: A nằm trên; ON > R: N nằm ngoài đường tròn";
    })),
  plane("g9-chord", "Cung và dây", "OH ⊥ AB thì H là trung điểm của dây AB", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const circle = b.circleRadius(o, 3);
      const a = b.onCircle(circle, o, 3, 200, "A");
      const bb = b.onCircle(circle, o, 3, 320, "B");
      const h = b.must({ linePointAId: a.id, linePointBId: bb.id, pointId: o.id, type: "projection-point" }, "H");
      b.segment(a, h, { equalMark: 1 });
      b.segment(h, bb, { equalMark: 1 });
      b.segment(o, h);
      b.segment(o, a, true);
      b.segment(o, bb, true);
      b.rightAngle(o, h, bb);
      b.arc(o, a, bb, true, "#c2410c");
      return "Đường kính vuông góc với dây thì đi qua trung điểm của dây";
    })),
  plane("g9-sector", "Hình quạt tròn", "Quạt OAB, góc ở tâm n°: ℓ = πRn/180", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const a = b.free("A", ...at(3.5, 0));
      const bb = b.must({ angle: 70, centerPointId: o.id, pointId: a.id, type: "rotate-point" }, "B");
      b.segment(o, a, { label: "R", labelSide: "below" });
      b.segment(o, bb);
      b.arc(o, a, bb, true);
      b.angle(a, o, bb, { measure: true, radius: 0.6 });
      return "Độ dài cung n°: ℓ = πRn/180; diện tích hình quạt: S = πR²n/360";
    })),
  plane("g9-annulus", "Hình vành khuyên", "Hai đường tròn đồng tâm bán kính R và r", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const big = b.circleRadius(o, 3);
      const small = b.circleRadius(o, 1.6);
      const a = b.onCircle(big, o, 3, 30, "A");
      const c = b.onCircle(small, o, 1.6, 150, "B");
      b.segment(o, a, { label: "R", labelSide: "above", sloped: true });
      b.segment(o, c, { label: "r", labelSide: "above", sloped: true });
      return "Diện tích hình vành khuyên: S = π(R² − r²)";
    })),
  plane("g9-tangent", "Tiếp tuyến của đường tròn", "Đường thẳng a ⊥ OA tại A là tiếp tuyến", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const circle = b.circleRadius(o, 2.5);
      const a = b.onCircle(circle, o, 2.5, 60, "A");
      const oa = b.segment(o, a);
      const { q: t } = perpendicularLine(b, a, o, { color: "#c2410c", label: "a", labelPos: 0.05 });
      b.rightAngle(o, a, t);
      void oa;
      return "Đường thẳng a vuông góc với bán kính OA tại A là tiếp tuyến của (O)";
    })),
  plane("g9-line-circle", "Vị trí tương đối của đường thẳng và đường tròn", "Đường thẳng cắt (O) tại A, B; OH = d < R", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const circle = b.circleRadius(o, 2.6);
      const p = b.free("p", ...at(-4, -1.2), false);
      const q = b.free("q", ...at(4, -1.6), false);
      const line = b.line(p, q, { label: "a", labelPos: 1.05 });
      const h = b.must({ lineId: line.id, pointId: o.id, type: "line-projection-point" }, "H");
      b.point({ index: 0, sourceAId: line.id, sourceBId: circle.id, type: "intersection" }, "A");
      b.point({ index: 1, sourceAId: line.id, sourceBId: circle.id, type: "intersection" }, "B");
      b.segment(o, h, { dashed: true, label: "d", labelSide: "above", sloped: true });
      b.rightAngle(o, h, q);
      return "d < R: đường thẳng cắt đường tròn; d = R: tiếp xúc; d > R: không giao nhau";
    })),
  plane("g9-two-circles-cut", "Hai đường tròn cắt nhau", "(O) và (O') cắt nhau tại A, B; OO' ⊥ AB", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const o2 = b.free("O'", ...at(3.6, 0));
      const c1 = b.circleRadius(o, 2.5);
      const c2 = b.circleRadius(o2, 2);
      const a = b.must({ index: 0, sourceAId: c1.id, sourceBId: c2.id, type: "intersection" }, "A");
      const bb = b.must({ index: 1, sourceAId: c1.id, sourceBId: c2.id, type: "intersection" }, "B");
      b.segment(o, o2);
      b.segment(a, bb, true);
      return "Đường nối tâm OO' là trung trực của dây chung AB";
    })),
  plane("g9-two-circles-touch", "Hai đường tròn tiếp xúc ngoài", "Tiếp điểm A nằm trên đường nối tâm", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const a = b.free("A", ...at(2.2, 0));
      const o2 = b.must({ centerPointId: a.id, factor: -0.75, pointId: o.id, type: "dilate-point" }, "O'");
      b.circleThrough(o, a);
      b.circleThrough(o2, a);
      b.segment(o, o2);
      return "Hai đường tròn tiếp xúc ngoài tại A: OO' = R + R'";
    })),
  plane("g9-common-tangents", "Tiếp tuyến chung của hai đường tròn", "Hai tiếp tuyến chung ngoài", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const o2 = b.free("O'", ...at(6, 0));
      const c1 = b.circleRadius(o, 2);
      const c2 = b.circleRadius(o2, 1.2);
      [0, 1].forEach((index) => {
        const p = b.must({ circleAId: c1.id, circleBId: c2.id, end: 0, tangentIndex: index, type: "common-tangent-point" }, index ? "C" : "A");
        const q = b.must({ circleAId: c1.id, circleBId: c2.id, end: 1, tangentIndex: index, type: "common-tangent-point" }, index ? "D" : "B");
        b.line(p, q, "#c2410c");
      });
      b.segment(o, o2, true);
      return "AB, CD là hai tiếp tuyến chung ngoài của (O) và (O')";
    })),
  plane("g9-inscribed-same-arc", "Các góc nội tiếp cùng chắn một cung", "ACB = ADB", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const circle = b.circleRadius(o, 3);
      const a = b.onCircle(circle, o, 3, 210, "A");
      const bb = b.onCircle(circle, o, 3, 330, "B");
      const c = b.onCircle(circle, o, 3, 70, "C");
      const d = b.onCircle(circle, o, 3, 120, "D");
      b.segment(a, bb);
      [c, d].forEach((p) => { b.segment(a, p); b.segment(bb, p); });
      b.angle(a, c, bb, { measure: false, radius: 0.5 });
      b.angle(a, d, bb, { measure: false, radius: 0.5 });
      return "Các góc nội tiếp cùng chắn cung AB thì bằng nhau";
    })),
  plane("g9-equilateral-circles", "Đường tròn ngoại tiếp, nội tiếp tam giác đều", "Cùng tâm O, R = 2r", () =>
    fresh((b, at) => {
      const [a, bb, c] = equilateral(b, at, 5);
      joinClosed(b, [a, bb, c]);
      const o = b.must({ ...tri(a, bb, c), type: "centroid-point" }, "O");
      const m = b.must({ pointAId: a.id, pointBId: bb.id, type: "midpoint" }, "M");
      b.circleThrough(o, a);
      b.circleThrough(o, m, { color: "#c2410c" });
      b.segment(c, m, true);
      b.rightAngle(c, m, bb);
      return "Tam giác đều cạnh a: R = a√3/3, r = a√3/6";
    })),
  plane("g9-rectangle-circle", "Hình chữ nhật nội tiếp đường tròn", "Tâm O là giao điểm hai đường chéo", () =>
    fresh((b, at) => {
      const [a, , c] = polygonOf(b, at, ["A", "B", "C", "D"], [[0, 0], [6, 0], [6, 3.5], [0, 3.5]]);
      const o = b.must({ pointAId: a.id, pointBId: c.id, type: "midpoint" }, "O");
      b.segment(a, c, true);
      b.circleThrough(o, a);
      return "Hình chữ nhật ABCD nội tiếp đường tròn tâm O, bán kính AC/2";
    })),
  plane("g9-regular-hexagon", "Lục giác đều nội tiếp đường tròn", "Cạnh bằng bán kính R", () =>
    fresh((b, at) => {
      const { o, vertices } = regularPolygon(b, at, 6, 3, ["A", "B", "C", "D", "E", "F"]);
      joinClosed(b, vertices);
      b.circleThrough(o, vertices[0]!);
      b.segment(o, vertices[0]!, { dashed: true, label: "R", labelSide: "above", sloped: true });
      return "Lục giác đều nội tiếp (O; R) có cạnh bằng R";
    })),
  plane("g9-regular-pentagon", "Ngũ giác đều", "Năm cạnh bằng nhau, năm góc bằng 108°", () =>
    fresh((b, at) => {
      const { o, vertices } = regularPolygon(b, at, 5, 3, ["A", "B", "C", "D", "E"]);
      joinClosed(b, vertices, 1);
      b.circleThrough(o, vertices[0]!, { color: "#94a3b8" });
      return "Ngũ giác đều ABCDE nội tiếp đường tròn (O)";
    })),
  graph("g8-linear", "Đồ thị hàm số bậc nhất", "y = 2x − 1 và y = −x + 2", "y = 2x - 1 x từ -1 đến 2.5"),
  space("cube", "Hình lập phương", "ABCD.A'B'C'D' cạnh 3", () => solidThen("Hình lập phương", cube(3, undefined))),
  graph("g9-parabola", "Đồ thị y = ax² (a > 0, a < 0)", "y = x²/2 và y = −x²/2", "y = x^2/2 x từ -3 đến 3"),

  /* ---------- Lớp 10 ---------- */
  plane("g10-unit-semicircle", "Giá trị lượng giác của góc 0°–180°", "Nửa đường tròn đơn vị, M(cos α; sin α)", () =>
    fresh((b, at) => {
      const { o } = b.axes(at(0, 0), [-4, 4.2], [-0.8, 4]);
      const a = b.free("A", ...at(3, 0));
      const a2 = b.free("A'", ...at(-3, 0));
      b.arc(o, a, a2, true);
      const m = b.must({ angle: 130, centerPointId: o.id, pointId: a.id, type: "rotate-point" }, "M");
      const ox = b.line(o, a, { visible: false });
      const h = b.must({ lineId: ox.id, pointId: m.id, type: "line-projection-point" }, "H");
      const oyPoint = b.free("oy", ...at(0, 3), false);
      const oy = b.line(o, oyPoint, { visible: false });
      const k = b.must({ lineId: oy.id, pointId: m.id, type: "line-projection-point" }, "K");
      b.segment(o, m);
      b.segment(m, h, true);
      b.segment(m, k, true);
      b.angle(a, o, m, { label: "α", measure: false, radius: 0.5 });
      return "M(x₀; y₀) trên nửa đường tròn đơn vị: cos α = x₀, sin α = y₀";
    })),
  plane("g10-triangle-relations", "Hệ thức lượng trong tam giác", "Định lí côsin, sin: a/sin A = 2R", () =>
    withTriangle("tam giác 6 4.5 65", (a, bb, c, b) => {
      b.segment(bb, c, { label: "a", labelSide: "above", sloped: true });
      b.segment(c, a, { label: "b", labelSide: "above", sloped: true });
      b.segment(a, bb, { label: "c", labelSide: "below" });
      const o = b.must({ ...tri(a, bb, c), type: "circumcenter-point" }, "O");
      b.circleThrough(o, a, { color: "#94a3b8" });
      b.segment(o, bb, { dashed: true, label: "R", labelSide: "above", sloped: true });
      b.angle(bb, a, c, { label: "A", measure: false, radius: 0.5 });
      return "a² = b² + c² − 2bc·cos A;  a/sin A = b/sin B = c/sin C = 2R";
    })),
  plane("g10-vectors-equal", "Vectơ, hai vectơ bằng nhau", "Hình bình hành: AB→ = DC→", () =>
    fresh((b, at) => {
      const coords: readonly (readonly [number, number])[] = [[0, 0], [5, 0], [6.5, 3], [1.5, 3]];
      const [a, bb, c, d] = ["A", "B", "C", "D"].map((n, i) => b.free(n, ...at(coords[i]![0], coords[i]![1])));
      b.vector(a!, bb!, { label: "$\\vec{a}$", labelSide: "below" });
      b.vector(d!, c!, { label: "$\\vec{a}$", labelSide: "above" });
      b.segment(a!, d!, { color: "#94a3b8", dashed: true });
      b.segment(bb!, c!, { color: "#94a3b8", dashed: true });
      return "ABCD là hình bình hành: AB→ = DC→ (cùng hướng, cùng độ dài)";
    })),
  plane("g10-vector-parallelogram", "Quy tắc hình bình hành", "AB→ + AD→ = AC→", () =>
    fresh((b, at) => {
      const a = b.free("A", ...at(0, 0));
      const bb = b.free("B", ...at(5, 0));
      const d = b.free("D", ...at(1.5, 3));
      const cc = b.free("C", ...at(6.5, 3));
      b.vector(a, bb);
      b.vector(a, d);
      b.vector(a, cc, { color: "#c2410c" });
      b.segment(bb, cc, { color: "#94a3b8", dashed: true });
      b.segment(d, cc, { color: "#94a3b8", dashed: true });
      return "Quy tắc hình bình hành: AB→ + AD→ = AC→";
    })),
  plane("g10-vector-triangle", "Quy tắc ba điểm", "AB→ + BC→ = AC→", () =>
    fresh((b, at) => {
      const a = b.free("A", ...at(0, 0));
      const bb = b.free("B", ...at(3, 2.5));
      const c = b.free("C", ...at(6, 0.5));
      b.vector(a, bb);
      b.vector(bb, c);
      b.vector(a, c, { color: "#c2410c" });
      return "Quy tắc ba điểm: AB→ + BC→ = AC→";
    })),
  plane("g10-vector-centroid", "Trọng tâm tam giác và vectơ", "GA→ + GB→ + GC→ = 0→", () =>
    withTriangle("tam giác 6 5 60", (a, bb, c, b) => {
      const g = b.must({ ...tri(a, bb, c), type: "centroid-point" }, "G");
      [a, bb, c].forEach((v) => b.vector(g, v, { color: "#c2410c" }));
      return "G là trọng tâm tam giác ABC: GA→ + GB→ + GC→ = 0→";
    })),
  plane("g10-vector-coordinates", "Vectơ trong mặt phẳng tọa độ", "OM→ = x·i→ + y·j→", () =>
    fresh((b, at) => {
      const { o } = b.axes(at(0, 0), [-1, 5], [-1, 4]);
      const i = b.free("i", ...at(1, 0), false);
      const j = b.free("j", ...at(0, 1), false);
      b.vector(o, i, { color: "#2563eb", label: "$\\vec{i}$", labelSide: "below", width: 2.5 });
      b.vector(o, j, { color: "#2563eb", label: "$\\vec{j}$", labelSide: "above", width: 2.5 });
      const m = b.free("M", ...at(4, 3));
      const ox = b.line(o, i, { visible: false });
      const oy = b.line(o, j, { visible: false });
      const h = b.must({ lineId: ox.id, pointId: m.id, type: "line-projection-point" }, "H");
      const k = b.must({ lineId: oy.id, pointId: m.id, type: "line-projection-point" }, "K");
      b.vector(o, m, { color: "#c2410c" });
      b.segment(m, h, true);
      b.segment(m, k, true);
      return "M(x; y) ⇔ OM→ = x·i→ + y·j→";
    })),
  plane("g10-dot-product", "Tích vô hướng, góc giữa hai vectơ", "a→·b→ = |a→|·|b→|·cos(a→, b→)", () =>
    fresh((b, at) => {
      const o = b.free("O", ...at(0, 0));
      const a = b.free("A", ...at(5, 0.5));
      const bb = b.free("B", ...at(2, 3.5));
      b.vector(o, a, { label: "$\\vec{a}$", labelSide: "below" });
      b.vector(o, bb, { label: "$\\vec{b}$", labelSide: "above", sloped: true });
      b.angle(a, o, bb, { measure: false, label: "α", radius: 0.7 });
      return "Góc giữa hai vectơ a→ = OA→, b→ = OB→ là góc AOB";
    })),
  plane("g10-line-equation", "Phương trình đường thẳng", "Vectơ pháp tuyến n→, vectơ chỉ phương u→", () =>
    fresh((b, at) => {
      b.axes(at(0, 0), [-1, 6], [-1, 4.5]);
      const p = b.free("A", ...at(0.5, 3.5));
      const q = b.free("B", ...at(5, 0.8));
      const line = b.line(p, q, { label: "Δ", labelPos: 1.1 });
      const m = b.onObject(line, ...at(2.75, 2.15), "M");
      const u = b.must({ centerPointId: m.id, factor: 0.45, pointId: q.id, type: "dilate-point" }, "u", false);
      const n = b.must({ lineId: line.id, pointId: m.id, type: "perpendicular-line-point" }, "n", false);
      b.vector(m, u, { color: "#2563eb", label: "$\\vec{u}$", labelSide: "above", sloped: true });
      b.vector(m, n, { color: "#c2410c", label: "$\\vec{n}$", labelSide: "above", sloped: true });
      b.rightAngle(n, m, u);
      return "Đường thẳng Δ có vectơ chỉ phương u→ và vectơ pháp tuyến n→ ⊥ u→";
    })),
  plane("g10-distance-point-line", "Khoảng cách từ một điểm đến đường thẳng", "d(M, Δ) = MH", () =>
    fresh((b, at) => {
      b.axes(at(0, 0), [-1, 6], [-1, 4.5]);
      const p = b.free("p", ...at(0, 1), false);
      const q = b.free("q", ...at(5.5, 2.6), false);
      const line = b.line(p, q, { label: "Δ", labelPos: 1.05 });
      const m = b.free("M", ...at(1.8, 4));
      const h = b.must({ lineId: line.id, pointId: m.id, type: "line-projection-point" }, "H");
      b.segment(m, h, { dashed: true, label: "d", labelSide: "above", sloped: true });
      b.rightAngle(m, h, q);
      return "d(M, Δ) = |a·x₀ + b·y₀ + c| / √(a² + b²)";
    })),
  plane("g10-circle-coords", "Đường tròn trong mặt phẳng tọa độ", "(x − a)² + (y − b)² = R², tiếp tuyến tại M", () =>
    fresh((b, at) => {
      b.axes(at(0, 0), [-1, 6], [-1, 5]);
      const i = b.free("I", ...at(2.5, 2));
      const circle = b.circleRadius(i, 1.8);
      const m = b.onCircle(circle, i, 1.8, 40, "M");
      b.segment(i, m, { label: "R", labelSide: "above", sloped: true });
      const { q: t } = perpendicularLine(b, m, i, { color: "#c2410c" });
      b.rightAngle(i, m, t);
      return "Đường tròn tâm I(a; b), bán kính R; tiếp tuyến tại M vuông góc với IM";
    })),
  plane("g10-ellipse", "Elip", "MF₁ + MF₂ = 2a", () =>
    fresh((b, at) => {
      b.axes(at(0, 0), [-4.6, 4.8], [-3, 3.2]);
      const f1 = b.free("F₁", ...at(-2.6, 0));
      const f2 = b.free("F₂", ...at(2.6, 0));
      const m = b.free("M", ...at(1.6, 1.9));
      b.ellipse(f1, f2, m);
      b.segment(m, f1, { color: "#c2410c" });
      b.segment(m, f2, { color: "#c2410c" });
      return "Elip (E): x²/a² + y²/b² = 1; MF₁ + MF₂ = 2a";
    })),
  plane("g10-hyperbola", "Hypebol", "|MF₁ − MF₂| = 2a", () =>
    fresh((b, at) => {
      b.axes(at(0, 0), [-5, 5.2], [-3.2, 3.4]);
      const f1 = b.free("F₁", ...at(-3, 0));
      const f2 = b.free("F₂", ...at(3, 0));
      const m = b.free("M", ...at(2.6, 1.6));
      b.hyperbola(f1, f2, m);
      b.segment(m, f1, { color: "#c2410c" });
      b.segment(m, f2, { color: "#c2410c" });
      return "Hypebol (H): x²/a² − y²/b² = 1; |MF₁ − MF₂| = 2a";
    })),
  plane("g10-parabola-conic", "Parabol (đường conic)", "y² = 2px: tiêu điểm F, đường chuẩn Δ", () => {
    const geometry = store();
    geometry.beginHistoryTransaction("create", "Parabol y² = 4x");
    const top = runCommand("y = 2*sqrt(x) x từ 0 đến 4");
    const bottom = runCommand("y = -2*sqrt(x) x từ 0 đến 4");
    const result = fresh((b) => {
      const f = b.free("F", 1, 0);
      const d1 = b.free("d1", -1, -4, false);
      const d2 = b.free("d2", -1, 4, false);
      b.line(d1, d2, { dashed: true, label: "Δ", labelPos: 0.95 });
      const m = b.free("M", 2.25, 3);
      const h = b.free("H", -1, 3);
      b.segment(m, f, { color: "#c2410c" });
      b.segment(m, h, { color: "#c2410c", dashed: true });
      return "Parabol y² = 4x: MF = d(M, Δ), F(1; 0), Δ: x = −1";
    });
    geometry.commitHistoryTransaction();
    return top.ok && bottom.ok ? result : { message: "Không vẽ được parabol", ok: false };
  }),
  graph("g10-quadratic", "Hàm số bậc hai", "y = x² − 4x + 3: đỉnh I(2; −1)", "y = x^2 - 4x + 3 x từ -0.5 đến 4.5"),

  /* ---------- Lớp 11 ---------- */
  space("g11-intersection-planes", "Giao tuyến của hai mặt phẳng", "S.ABCD đáy hình bình hành: (SAC) ∩ (SBD) = SO", () =>
    solidThen("S.ABCD", pyramidParallelogram({ points: [{ at: [2.6, 1.5, 0], name: "O" }], segments: [["A", "C"], ["B", "D"], ["S", "O"]] }))),
  space("g11-parallel-lines", "Hai đường thẳng song song", "(SAB) ∩ (SCD) = Sx ∥ AB ∥ CD", () =>
    solidThen("S.ABCD", pyramidParallelogram({ points: [{ at: [6.2, 1.2, 4.2], name: "x" }, { at: [-1.6, 1.2, 4.2], name: "x'" }], segments: [["x'", "x"]] }))),
  space("g11-line-plane-parallel", "Đường thẳng song song với mặt phẳng", "M, N trung điểm SA, SB: MN ∥ (ABCD)", () => {
    const S: Vec3 = [2.2, 1.2, 4.2];
    return solidThen("S.ABCD", pyramidParallelogram({ points: [{ at: mid(S, [0, 0, 0]), name: "M" }, { at: mid(S, [4, 0, 0]), name: "N" }], segments: [["M", "N"]] }));
  }),
  space("g11-oblique-prism", "Hình lăng trụ", "ABC.A'B'C': các cạnh bên song song và bằng nhau", () => {
    const base: Vec3[] = [[0, 0, 0], [4, 0, 0], [1.6, 3, 0]];
    const shift: Vec3 = [1.2, 0.6, 3.6];
    return solidThen("Lăng trụ ABC.A'B'C'", { faces: prismFaces(3), names: ["A", "B", "C", "A'", "B'", "C'"], vertices: [...base, ...base.map((p) => [p[0] + shift[0], p[1] + shift[1], p[2] + shift[2]] as Vec3)] });
  }),
  space("g11-parallelepiped", "Hình hộp", "ABCD.A'B'C'D': các mặt là hình bình hành", () => {
    const base: Vec3[] = [[0, 0, 0], [4, 0, 0], [5, 2.6, 0], [1, 2.6, 0]];
    const shift: Vec3 = [1, 0.4, 3.2];
    return solidThen("Hình hộp ABCD.A'B'C'D'", { faces: prismFaces(4), names: ["A", "B", "C", "D", "A'", "B'", "C'", "D'"], vertices: [...base, ...base.map((p) => [p[0] + shift[0], p[1] + shift[1], p[2] + shift[2]] as Vec3)] });
  }),
  space("g11-parallel-projection", "Phép chiếu song song, hình biểu diễn", "Tứ diện ABCD, G trọng tâm BCD, M trung điểm CD", () => {
    const A: Vec3 = [1.8, 1.2, 4], B: Vec3 = [0, 0, 0], C: Vec3 = [4.4, 0, 0], D: Vec3 = [2.4, 3.2, 0];
    const G: Vec3 = [(B[0] + C[0] + D[0]) / 3, (B[1] + C[1] + D[1]) / 3, 0];
    return solidThen("Tứ diện ABCD", { extras: { points: [{ at: G, name: "G" }, { at: mid(C, D), name: "M" }], segments: [["A", "G"], ["B", "M"]] }, faces: pyramidFaces(3).map((f) => f.map((i) => (i === 3 ? 0 : i + 1))), names: ["A", "B", "C", "D"], vertices: [A, B, C, D] });
  }),
  space("g11-perpendicular-lines", "Hai đường thẳng vuông góc", "Lập phương: AC ⊥ B'D'", () =>
    solidThen("Lập phương ABCD.A'B'C'D'", cube(3, { segments: [["A", "C"], ["B'", "D'"], ["A'", "C'"]] }))),
  space("g11-angle-line-plane", "Góc giữa đường thẳng và mặt phẳng", "SA ⊥ (ABCD): góc (SC, (ABCD)) = SCA", () =>
    solidThen("S.ABCD", { extras: { rightAngles: [["S", "A", "C"]], segments: [["A", "C"]] }, faces: pyramidFaces(4), names: ["A", "B", "C", "D", "S"], vertices: [[0, 0, 0], [4, 0, 0], [4, 4, 0], [0, 4, 0], [0, 0, 4]] }, (p, b) => {
      b.angle(p("S"), p("C"), p("A"), { color: "#c2410c", measure: false, radius: 0.6 });
    })),
  space("g11-dihedral", "Góc nhị diện", "Chóp đều S.ABCD: góc nhị diện [S, CD, O] = SMO", () => {
    const a = 4;
    return solidThen("Chóp tứ giác đều S.ABCD", regularSquarePyramid(a, 3.4, {
      points: [{ at: [a / 2, a / 2, 0], name: "O" }, { at: [a, a / 2, 0], name: "M" }],
      rightAngles: [["S", "O", "M"]],
      segments: [["S", "O"], ["S", "M"], ["O", "M"]],
    }), (p, b) => b.angle(p("S"), p("M"), p("O"), { color: "#c2410c", measure: false, radius: 0.5 }));
  }),
  space("g11-distance-point-plane", "Khoảng cách từ điểm đến mặt phẳng", "SA ⊥ đáy, AH ⊥ SB: d(A, (SBC)) = AH", () => {
    const a = 4, h = 4;
    const S: Vec3 = [0, 0, h], B: Vec3 = [a, 0, 0];
    const t = (0 * (B[0] - S[0]) + 0 + (0 - S[2]) * (B[2] - S[2])) / ((B[0] - S[0]) ** 2 + (B[2] - S[2]) ** 2);
    const H: Vec3 = [S[0] + t * (B[0] - S[0]), 0, S[2] + t * (B[2] - S[2])];
    return solidThen("S.ABCD", { extras: { points: [{ at: H, name: "H" }], rightAngles: [["S", "A", "B"], ["A", "H", "B"]], segments: [["A", "H"]] }, faces: pyramidFaces(4), names: ["A", "B", "C", "D", "S"], vertices: [[0, 0, 0], [a, 0, 0], [a, a, 0], [0, a, 0], S] });
  }),
  space("g11-distance-skew", "Khoảng cách giữa hai đường thẳng chéo nhau", "Lập phương: d(AA', BD) = AO", () =>
    solidThen("Lập phương ABCD.A'B'C'D'", cube(3, { points: [{ at: [1.5, 1.5, 0], name: "O" }], rightAngles: [["A", "O", "B"]], segments: [["B", "D"], ["A", "O"]] }))),
  space("g11-frustum", "Hình chóp cụt đều", "ABCD.A'B'C'D', đường cao OO'", () => {
    const a = 4.4, c = 2.2, h = 3;
    const o = (a - c) / 2;
    return solidThen("Chóp cụt ABCD.A'B'C'D'", {
      extras: { points: [{ at: [a / 2, a / 2, 0], name: "O" }, { at: [a / 2, a / 2, h], name: "O'" }], segments: [["O", "O'"]] },
      faces: prismFaces(4),
      names: ["A", "B", "C", "D", "A'", "B'", "C'", "D'"],
      vertices: [[0, 0, 0], [a, 0, 0], [a, a, 0], [0, a, 0], [o, o, h], [o + c, o, h], [o + c, o + c, h], [o, o + c, h]],
    });
  }),
  plane("g11-unit-circle", "Đường tròn lượng giác", "M trên đường tròn đơn vị: cos α, sin α", () =>
    fresh((b, at) => {
      const { o } = b.axes(at(0, 0), [-4, 4.2], [-4, 4.2]);
      const a = b.free("A", ...at(3, 0));
      const circle = b.circleThrough(o, a);
      const m = b.onCircle(circle, o, 3, 50, "M");
      const ox = b.line(o, a, { visible: false });
      const h = b.must({ lineId: ox.id, pointId: m.id, type: "line-projection-point" }, "H");
      const oy = b.line(o, b.free("oy", ...at(0, 3), false), { visible: false });
      const k = b.must({ lineId: oy.id, pointId: m.id, type: "line-projection-point" }, "K");
      b.segment(o, m);
      b.segment(m, h, true);
      b.segment(m, k, true);
      b.angle(a, o, m, { label: "α", measure: false, radius: 0.5 });
      return "Đường tròn lượng giác: M(cos α; sin α)";
    })),
  graph("g11-cos", "Đồ thị y = cos x", "Hàm số lượng giác", "y = cos(x) x từ -pi đến 2pi"),
  graph("g11-tan", "Đồ thị y = tan x", "Tiệm cận x = π/2 + kπ", "y = tan(x) x từ -4.5 đến 4.5"),

  /* ---------- Lớp 12 ---------- */
  space("g12-space-vectors", "Vectơ trong không gian (quy tắc hình hộp)", "AB→ + AD→ + AA'→ = AC'→", () =>
    solidThen("Hình hộp ABCD.A'B'C'D'", { faces: prismFaces(4), names: ["A", "B", "C", "D", "A'", "B'", "C'", "D'"], vertices: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0], [0, 0, 2.6], [4, 0, 2.6], [4, 3, 2.6], [0, 3, 2.6]] }, (p, b) => {
      ["B", "D", "A'"].forEach((v) => b.vector(p("A"), p(v), { color: "#2563eb", width: 2.5 }));
      b.vector(p("A"), p("C'"), { color: "#c2410c", width: 2.5 });
    })),
  space("g12-oxyz", "Hệ trục tọa độ Oxyz", "Điểm M(x; y; z) và các hình chiếu", () =>
    fresh((b) => {
      const { at, o } = b.axes3d([0, 0], [3.6, 4.6, 3.8]);
      const P = [2.4, 3, 2.6] as const;
      const m = b.free("M", ...at(P[0], P[1], P[2]));
      const m1 = b.free("M₁", ...at(P[0], P[1], 0));
      const mx = b.free("x₀", ...at(P[0], 0, 0));
      const my = b.free("y₀", ...at(0, P[1], 0));
      const mz = b.free("z₀", ...at(0, 0, P[2]));
      b.segment(m, m1, true);
      b.segment(m1, mx, true);
      b.segment(m1, my, true);
      b.segment(m, mz, true);
      b.vector(o, m, { color: "#c2410c" });
      return "M(x; y; z) ⇔ OM→ = x·i→ + y·j→ + z·k→";
    })),
  space("g12-unit-vectors", "Vectơ đơn vị i→, j→, k→", "Tọa độ của vectơ trong Oxyz", () =>
    fresh((b) => {
      const { at, o } = b.axes3d([0, 0], [3.4, 4.2, 3.6]);
      const i = b.free("i", ...at(1.4, 0, 0), false);
      const j = b.free("j", ...at(0, 1.4, 0), false);
      const k = b.free("k", ...at(0, 0, 1.4), false);
      b.vector(o, i, { color: "#2563eb", label: "$\\vec{i}$", labelSide: "above", width: 2.5 });
      b.vector(o, j, { color: "#2563eb", label: "$\\vec{j}$", labelSide: "below", width: 2.5 });
      b.vector(o, k, { color: "#2563eb", label: "$\\vec{k}$", labelSide: "above", sloped: true, width: 2.5 });
      const a = b.free("A", ...at(2, 3, 1.8));
      b.vector(o, a, { color: "#c2410c", label: "$\\vec{a}$", labelSide: "above", sloped: true });
      return "a→ = (x; y; z) ⇔ a→ = x·i→ + y·j→ + z·k→";
    })),
  space("g12-plane-intercepts", "Phương trình mặt phẳng (đoạn chắn)", "x/a + y/b + z/c = 1 qua A, B, C trên ba trục", () =>
    fresh((b) => {
      const { at } = b.axes3d([0, 0], [4, 5, 4.2]);
      const a = b.free("A", ...at(3, 0, 0));
      const bb = b.free("B", ...at(0, 3.6, 0));
      const c = b.free("C", ...at(0, 0, 3));
      b.polygon([a, bb, c], { color: "#c2410c", fill: "#fb923c", fillOpacity: 0.18 });
      return "Mặt phẳng (ABC): x/a + y/b + z/c = 1";
    })),
  space("g12-line-in-space", "Đường thẳng trong không gian", "Δ đi qua M, vectơ chỉ phương u→", () =>
    fresh((b) => {
      const { at } = b.axes3d([0, 0], [3.6, 4.6, 3.8]);
      const p = b.free("p", ...at(2.4, -0.4, 0.4), false);
      const q = b.free("q", ...at(-0.8, 4, 3.6), false);
      const line = b.line(p, q, { label: "Δ", labelPos: 0.95 });
      const m = b.onObject(line, ...at(1.4, 1, 1.4), "M");
      const u = b.must({ centerPointId: m.id, factor: 0.35, pointId: q.id, type: "dilate-point" }, "u", false);
      b.vector(m, u, { color: "#c2410c", label: "$\\vec{u}$", labelSide: "above", sloped: true, width: 2.5 });
      return "Δ: x = x₀ + at, y = y₀ + bt, z = z₀ + ct";
    })),
  graph("g12-rational-quadratic", "Hàm phân thức bậc hai/bậc nhất", "y = (x² − 2x + 2)/(x − 1): tiệm cận xiên y = x − 1", "y = (x^2 - 2x + 2)/(x - 1) x từ -3 đến 5"),
  graph("g12-cubic-2", "Hàm bậc ba y = −x³ + 3x² − 1", "Hai cực trị", "y = -x^3 + 3x^2 - 1 x từ -1 đến 3.2"),
];

export const CURRICULUM_TEMPLATES: readonly LessonTemplate[] = T;

/* Congruent triangles: same shape translated, with the marks of each case. */
function congruentPair(kind: "sss" | "sas" | "asa"): CommandResult {
  return fresh((b, at) => {
    const v = b.vector(b.free("v0", ...at(0, 0), false), b.free("v1", ...at(5.5, 0), false), { visible: false });
    const pts = [b.free("A", ...at(0.8, 3)), b.free("B", ...at(0, 0)), b.free("C", ...at(3.4, 0.2))];
    const images = pts.map((p) => b.must({ pointId: p.id, type: "translate-vector-point", vectorId: v.id }, `${p.name}'`));
    const draw = (t: PointObject[]) => {
      const [a, bb, c] = t as [PointObject, PointObject, PointObject];
      b.segment(a, bb, { equalMark: kind === "asa" ? 0 : 1 });
      b.segment(bb, c, { equalMark: 2 });
      b.segment(c, a, { equalMark: kind === "sss" ? 3 : 0 });
      if (kind === "sas") b.angle(c, bb, a, { measure: false, radius: 0.5 });
      if (kind === "asa") {
        b.angle(c, bb, a, { measure: false, radius: 0.5 });
        b.angle(a, c, bb, { arcs: 2, measure: false, radius: 0.5 });
      }
    };
    draw(pts);
    draw(images);
    return kind === "sss"
      ? "ΔABC = ΔA'B'C' (c.c.c): ba cạnh tương ứng bằng nhau"
      : kind === "sas"
        ? "ΔABC = ΔA'B'C' (c.g.c): AB = A'B', góc B = góc B', BC = B'C'"
        : "ΔABC = ΔA'B'C' (g.c.g): góc B = góc B', BC = B'C', góc C = góc C'";
  });
}

/* Kết nối tri thức với cuộc sống: grade → chapter → lesson → figures ---------- */

export const CURRICULUM: readonly CurriculumGrade[] = [
  {
    grade: 6,
    chapters: [
      { title: "Chương IV. Một số hình phẳng trong thực tiễn", lessons: [
        { title: "Bài 18. Hình tam giác đều. Hình vuông. Hình lục giác đều", templateIds: ["g6-equilateral", "g6-square", "g6-hexagon"] },
        { title: "Bài 19. Hình chữ nhật. Hình thoi. Hình bình hành. Hình thang cân", templateIds: ["g6-rectangle", "g6-rhombus", "g6-parallelogram", "g6-isosceles-trapezoid"] },
        { title: "Bài 20. Chu vi và diện tích của một số tứ giác đã học", templateIds: ["g6-trapezoid-area", "g6-parallelogram-area"] },
      ] },
      { title: "Chương V. Tính đối xứng của hình phẳng trong tự nhiên", lessons: [
        { title: "Bài 21. Hình có trục đối xứng", templateIds: ["g6-axis-symmetry", "g6-reflection-line"] },
        { title: "Bài 22. Hình có tâm đối xứng", templateIds: ["g6-center-symmetry", "g6-reflection-point"] },
      ] },
      { title: "Chương VIII. Những hình hình học cơ bản", lessons: [
        { title: "Bài 32. Điểm và đường thẳng", templateIds: ["g6-point-line", "g6-collinear"] },
        { title: "Bài 33. Điểm nằm giữa hai điểm. Tia", templateIds: ["g6-between", "g6-rays"] },
        { title: "Bài 34. Đoạn thẳng. Độ dài đoạn thẳng", templateIds: ["g6-segment"] },
        { title: "Bài 35. Trung điểm của đoạn thẳng", templateIds: ["g6-midpoint"] },
        { title: "Bài 36. Góc", templateIds: ["g6-angle"] },
        { title: "Bài 37. Số đo góc", templateIds: ["g6-angle-kinds"] },
      ] },
    ],
  },
  {
    grade: 7,
    chapters: [
      { title: "Chương III. Góc và đường thẳng song song", lessons: [
        { title: "Bài 8. Góc ở vị trí đặc biệt. Tia phân giác của một góc", templateIds: ["g7-supplementary", "g7-vertical", "g7-bisector"] },
        { title: "Bài 9. Hai đường thẳng song song và dấu hiệu nhận biết", templateIds: ["g7-parallel-angles"] },
        { title: "Bài 10. Tiên đề Euclid. Tính chất của hai đường thẳng song song", templateIds: ["g7-euclid", "g7-perp-parallel"] },
        { title: "Bài 11. Định lí và chứng minh định lí", templateIds: ["g7-bisectors-supplementary"] },
      ] },
      { title: "Chương IV. Tam giác bằng nhau", lessons: [
        { title: "Bài 12. Tổng các góc trong một tam giác", templateIds: ["g7-angle-sum", "g7-exterior-angle"] },
        { title: "Bài 13. Hai tam giác bằng nhau. Trường hợp bằng nhau thứ nhất", templateIds: ["g7-sss"] },
        { title: "Bài 14. Trường hợp bằng nhau thứ hai và thứ ba", templateIds: ["g7-sas", "g7-asa"] },
        { title: "Bài 15. Các trường hợp bằng nhau của tam giác vuông", templateIds: ["g7-right-congruent"] },
        { title: "Bài 16. Tam giác cân. Đường trung trực của đoạn thẳng", templateIds: ["g7-isosceles", "g7-perp-bisector"] },
      ] },
      { title: "Chương IX. Quan hệ giữa các yếu tố trong một tam giác", lessons: [
        { title: "Bài 31. Quan hệ giữa góc và cạnh đối diện", templateIds: ["g7-angle-sum"] },
        { title: "Bài 32. Quan hệ giữa đường vuông góc và đường xiên", templateIds: ["g7-perp-oblique"] },
        { title: "Bài 33. Quan hệ giữa ba cạnh của một tam giác", templateIds: ["g7-triangle-inequality"] },
        { title: "Bài 34. Sự đồng quy của ba đường trung tuyến, ba đường phân giác", templateIds: ["medians", "g7-angle-bisectors"] },
        { title: "Bài 35. Sự đồng quy của ba đường trung trực, ba đường cao", templateIds: ["g7-perp-bisectors", "altitudes"] },
      ] },
      { title: "Chương X. Một số hình khối trong thực tiễn", lessons: [
        { title: "Bài 36. Hình hộp chữ nhật và hình lập phương", templateIds: ["box", "cube"] },
        { title: "Bài 37. Hình lăng trụ đứng tam giác và lăng trụ đứng tứ giác", templateIds: ["prism-right-tri", "prism-regular-tri", "prism-square"] },
      ] },
    ],
  },
  {
    grade: 8,
    chapters: [
      { title: "Chương III. Tứ giác", lessons: [
        { title: "Bài 10. Tứ giác", templateIds: ["g8-quadrilateral"] },
        { title: "Bài 11. Hình thang cân", templateIds: ["g8-isosceles-trapezoid"] },
        { title: "Bài 12. Hình bình hành", templateIds: ["parallelogram"] },
        { title: "Bài 13. Hình chữ nhật", templateIds: ["g8-rectangle", "g8-right-median"] },
        { title: "Bài 14. Hình thoi và hình vuông", templateIds: ["g8-rhombus", "g8-square-diagonals"] },
      ] },
      { title: "Chương IV. Định lí Thalès", lessons: [
        { title: "Bài 15. Định lí Thalès trong tam giác", templateIds: ["g8-thales"] },
        { title: "Bài 16. Đường trung bình của tam giác", templateIds: ["triangle-midline", "trapezoid-midline"] },
        { title: "Bài 17. Tính chất đường phân giác của tam giác", templateIds: ["g8-bisector-property"] },
      ] },
      { title: "Chương VII. Phương trình bậc nhất và hàm số bậc nhất", lessons: [
        { title: "Bài 28. Hàm số bậc nhất và đồ thị", templateIds: ["g8-linear"] },
      ] },
      { title: "Chương IX. Tam giác đồng dạng", lessons: [
        { title: "Bài 33. Hai tam giác đồng dạng", templateIds: ["g8-similar-parallel"] },
        { title: "Bài 34. Ba trường hợp đồng dạng của hai tam giác", templateIds: ["g8-similar-cases"] },
        { title: "Bài 35. Định lí Pythagore và ứng dụng", templateIds: ["g8-pythagoras"] },
        { title: "Bài 36. Các trường hợp đồng dạng của hai tam giác vuông", templateIds: ["right-triangle-altitude"] },
        { title: "Bài 37. Hình đồng dạng", templateIds: ["g8-homothety"] },
      ] },
      { title: "Chương X. Một số hình khối trong thực tiễn", lessons: [
        { title: "Bài 38. Hình chóp tam giác đều", templateIds: ["g8-pyr-tri-apothem", "pyr-tri-height"] },
        { title: "Bài 39. Hình chóp tứ giác đều", templateIds: ["g8-pyr-square-apothem", "pyr-square-height"] },
      ] },
    ],
  },
  {
    grade: 9,
    chapters: [
      { title: "Chương IV. Hệ thức lượng trong tam giác vuông", lessons: [
        { title: "Bài 11. Tỉ số lượng giác của góc nhọn", templateIds: ["g9-trig-ratios"] },
        { title: "Bài 12. Một số hệ thức giữa cạnh, góc trong tam giác vuông và ứng dụng", templateIds: ["g9-side-angle", "right-triangle-altitude"] },
      ] },
      { title: "Chương V. Đường tròn", lessons: [
        { title: "Bài 13. Mở đầu về đường tròn", templateIds: ["g9-circle"] },
        { title: "Bài 14. Cung và dây của một đường tròn", templateIds: ["g9-chord"] },
        { title: "Bài 15. Độ dài của cung tròn. Diện tích hình quạt tròn và hình vành khuyên", templateIds: ["g9-sector", "g9-annulus"] },
        { title: "Bài 16. Vị trí tương đối của đường thẳng và đường tròn", templateIds: ["g9-line-circle", "g9-tangent", "two-tangents"] },
        { title: "Bài 17. Vị trí tương đối của hai đường tròn", templateIds: ["g9-two-circles-cut", "g9-two-circles-touch", "g9-common-tangents"] },
      ] },
      { title: "Chương VI. Hàm số y = ax² (a ≠ 0). Phương trình bậc hai một ẩn", lessons: [
        { title: "Bài 18. Hàm số y = ax² (a ≠ 0)", templateIds: ["g9-parabola"] },
      ] },
      { title: "Chương IX. Đường tròn ngoại tiếp và đường tròn nội tiếp", lessons: [
        { title: "Bài 27. Góc nội tiếp", templateIds: ["inscribed-central", "g9-inscribed-same-arc", "semicircle-angle"] },
        { title: "Bài 28. Đường tròn ngoại tiếp và đường tròn nội tiếp của một tam giác", templateIds: ["circumcircle", "incircle", "g9-equilateral-circles"] },
        { title: "Bài 29. Tứ giác nội tiếp", templateIds: ["cyclic-quadrilateral", "g9-rectangle-circle", "square-circle"] },
        { title: "Bài 30. Đa giác đều", templateIds: ["g9-regular-hexagon", "g9-regular-pentagon"] },
      ] },
      { title: "Chương X. Một số hình khối trong thực tiễn", lessons: [
        { title: "Bài 31. Hình trụ và hình nón", templateIds: ["cylinder", "cone"] },
        { title: "Bài 32. Hình cầu", templateIds: ["sphere"] },
      ] },
    ],
  },
  {
    grade: 10,
    chapters: [
      { title: "Chương III. Hệ thức lượng trong tam giác", lessons: [
        { title: "Bài 5. Giá trị lượng giác của một góc từ 0° đến 180°", templateIds: ["g10-unit-semicircle"] },
        { title: "Bài 6. Hệ thức lượng trong tam giác", templateIds: ["g10-triangle-relations", "euler-line"] },
      ] },
      { title: "Chương IV. Vectơ", lessons: [
        { title: "Bài 7. Các khái niệm mở đầu", templateIds: ["g10-vectors-equal"] },
        { title: "Bài 8. Tổng và hiệu của hai vectơ", templateIds: ["g10-vector-triangle", "g10-vector-parallelogram"] },
        { title: "Bài 9. Tích của một vectơ với một số", templateIds: ["g10-vector-centroid"] },
        { title: "Bài 10. Vectơ trong mặt phẳng tọa độ", templateIds: ["g10-vector-coordinates"] },
        { title: "Bài 11. Tích vô hướng của hai vectơ", templateIds: ["g10-dot-product"] },
      ] },
      { title: "Chương VI. Hàm số, đồ thị và ứng dụng", lessons: [
        { title: "Bài 16. Hàm số bậc hai", templateIds: ["g10-quadratic", "parabola"] },
      ] },
      { title: "Chương VII. Phương pháp tọa độ trong mặt phẳng", lessons: [
        { title: "Bài 19. Phương trình đường thẳng", templateIds: ["g10-line-equation"] },
        { title: "Bài 20. Vị trí tương đối giữa hai đường thẳng. Góc và khoảng cách", templateIds: ["g10-distance-point-line"] },
        { title: "Bài 21. Đường tròn trong mặt phẳng tọa độ", templateIds: ["g10-circle-coords"] },
        { title: "Bài 22. Ba đường conic", templateIds: ["g10-ellipse", "g10-hyperbola", "g10-parabola-conic"] },
      ] },
    ],
  },
  {
    grade: 11,
    chapters: [
      { title: "Chương I. Hàm số lượng giác và phương trình lượng giác", lessons: [
        { title: "Bài 1. Giá trị lượng giác của góc lượng giác", templateIds: ["g11-unit-circle"] },
        { title: "Bài 3. Hàm số lượng giác", templateIds: ["sine", "g11-cos", "g11-tan"] },
      ] },
      { title: "Chương IV. Quan hệ song song trong không gian", lessons: [
        { title: "Bài 10. Đường thẳng và mặt phẳng trong không gian", templateIds: ["g11-intersection-planes"] },
        { title: "Bài 11. Hai đường thẳng song song", templateIds: ["g11-parallel-lines"] },
        { title: "Bài 12. Đường thẳng và mặt phẳng song song", templateIds: ["g11-line-plane-parallel"] },
        { title: "Bài 13. Hai mặt phẳng song song", templateIds: ["g11-oblique-prism", "g11-parallelepiped"] },
        { title: "Bài 14. Phép chiếu song song", templateIds: ["g11-parallel-projection"] },
      ] },
      { title: "Chương VI. Hàm số mũ và hàm số lôgarit", lessons: [
        { title: "Bài 19. Hàm số mũ và hàm số lôgarit", templateIds: ["exp", "log"] },
      ] },
      { title: "Chương VII. Quan hệ vuông góc trong không gian", lessons: [
        { title: "Bài 22. Hai đường thẳng vuông góc", templateIds: ["g11-perpendicular-lines"] },
        { title: "Bài 23. Đường thẳng vuông góc với mặt phẳng", templateIds: ["pyr-sa-square", "pyr-sa-tri", "tetra-right"] },
        { title: "Bài 24. Phép chiếu vuông góc. Góc giữa đường thẳng và mặt phẳng", templateIds: ["g11-angle-line-plane"] },
        { title: "Bài 25. Hai mặt phẳng vuông góc", templateIds: ["g11-dihedral", "pyr-lateral"] },
        { title: "Bài 26. Khoảng cách", templateIds: ["g11-distance-point-plane", "g11-distance-skew"] },
        { title: "Bài 27. Thể tích", templateIds: ["pyr-sa-rect", "g11-frustum", "tetra-regular", "pyr-hex"] },
      ] },
    ],
  },
  {
    grade: 12,
    chapters: [
      { title: "Chương I. Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số", lessons: [
        { title: "Bài 5. Khảo sát sự biến thiên và vẽ đồ thị của hàm số", templateIds: ["cubic", "g12-cubic-2", "quartic", "rational", "g12-rational-quadratic"] },
      ] },
      { title: "Chương II. Vectơ và hệ trục tọa độ trong không gian", lessons: [
        { title: "Bài 6. Vectơ trong không gian", templateIds: ["g12-space-vectors"] },
        { title: "Bài 7. Hệ trục tọa độ trong không gian", templateIds: ["g12-oxyz", "g12-unit-vectors"] },
        { title: "Bài 8. Biểu thức tọa độ của các phép toán vectơ", templateIds: ["g12-unit-vectors"] },
      ] },
      { title: "Chương IV. Nguyên hàm và tích phân", lessons: [
        { title: "Bài 13. Ứng dụng hình học của tích phân", templateIds: ["cone", "cylinder", "sphere"] },
      ] },
      { title: "Chương V. Phương pháp tọa độ trong không gian", lessons: [
        { title: "Bài 14. Phương trình mặt phẳng", templateIds: ["g12-plane-intercepts"] },
        { title: "Bài 15. Phương trình đường thẳng trong không gian", templateIds: ["g12-line-in-space"] },
        { title: "Bài 16. Công thức tính góc trong không gian", templateIds: ["g11-angle-line-plane", "g11-dihedral"] },
        { title: "Bài 17. Phương trình mặt cầu", templateIds: ["sphere"] },
      ] },
    ],
  },
];
