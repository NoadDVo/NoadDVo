import { useGeometryStore } from "../../app/store/geometryStore";
import { runCommand, type CommandResult } from "../commands/commandLine";
import { createSolid } from "../commands/solids";
import { newStepBatch } from "../geometry/constructionSteps";
import { recomputeConstructedPoint } from "../geometry/constructions";
import {
  DEFAULT_GEOMETRY_STYLE,
  type CircleObject,
  type ConstructionDefinition,
  type GeometryObject,
  type GeometryObjectRecord,
  type LineObject,
  type PointObject,
  type PolygonObject,
  type SegmentObject,
} from "../geometry/types";
import { createNamedDerivedPoint, createNamedFreePoint } from "../tools/PointTool";
import { createRoundSolid } from "../commands/roundSolids";

/**
 * Figure library: lesson templates built from real constructions (they stay
 * dynamic — drag a vertex and everything follows) and the user's own saved
 * figures (localStorage).
 */
export type TemplateCategory = "plane" | "space" | "graph";

export const TEMPLATE_CATEGORIES: readonly { readonly id: TemplateCategory; readonly label: string }[] = [
  { id: "plane", label: "Hình phẳng" },
  { id: "space", label: "Hình không gian" },
  { id: "graph", label: "Đồ thị" },
];

export type LessonTemplate = {
  readonly category: TemplateCategory;
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly build: () => CommandResult;
};

/* Helpers ------------------------------------------------------------------ */

const store = () => useGeometryStore.getState();

/** Builds on an empty corner of the page: one undo step, shifted beside existing points. */
function fresh(build: (builder: Builder, at: (x: number, y: number) => readonly [number, number]) => string): CommandResult {
  const existing = Object.values(store().objects).filter((object): object is PointObject => object.type === "point");
  const dx = existing.length > 0 ? Math.ceil(Math.max(...existing.map((point) => point.x)) + 4) : 0;
  const builder = new Builder();
  const message = build(builder, (x, y) => [x + dx, y]);
  builder.commit(message);
  return { message, ok: true };
}

/** Vertices of the polygon the last command created. */
function lastPolygonPoints(): PointObject[] {
  const objects = store().objects;
  const polygon = Object.values(objects)
    .filter((object) => object.type === "polygon")
    .sort((a, b) => b.createdAt - a.createdAt)[0];

  return polygon?.type === "polygon"
    ? polygon.pointIds.map((id) => objects[id]).filter((object): object is PointObject => object?.type === "point")
    : [];
}

function base(prefix: string, dependencies: readonly string[]) {
  const now = Date.now();

  return {
    createdAt: now,
    dependencies: [...dependencies],
    dependents: [] as string[],
    id: `${prefix}-tpl-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    locked: false,
    style: { ...DEFAULT_GEOMETRY_STYLE, stroke: "#0b0f14", strokeWidth: 2 },
    updatedAt: now,
    visible: true,
  };
}

/** Adds constructions one after another; each sees the ones before it. One undo step. */
class Builder {
  private objects: GeometryObjectRecord;
  private readonly created: GeometryObject[] = [];
  private batch = newStepBatch();

  constructor() {
    this.objects = store().objects;
  }

  point(construction: ConstructionDefinition, name: string, visible = true): PointObject | null {
    this.batch = newStepBatch();
    const position = recomputeConstructedPoint(construction, this.objects);

    if (!position) return null;

    const point = createNamedDerivedPoint(position, this.objects, construction, { namePrefix: name, visible });
    return this.add(point);
  }

  free(name: string, x: number, y: number): PointObject {
    this.batch = newStepBatch();
    const point = createNamedFreePoint({ x, y }, this.objects);
    return this.add({ ...point, name });
  }

  /** A point on a circle (it stays on it when dragged), at `degrees` from the centre. */
  onCircle(circle: CircleObject, center: PointObject, radius: number, degrees: number, name: string): PointObject {
    this.batch = newStepBatch();
    const t = (degrees * Math.PI) / 180;
    const point = createNamedDerivedPoint(
      { x: center.x + radius * Math.cos(t), y: center.y + radius * Math.sin(t) },
      this.objects,
      { objectId: circle.id, type: "point-on-object" },
      { namePrefix: name },
    );
    return this.add(point);
  }

  circleRadius(center: PointObject, radius: number): CircleObject {
    this.batch = newStepBatch();
    return this.add({ ...base("circle", [center.id]), centerPointId: center.id, circleKind: "center-radius", radius, type: "circle" });
  }

  polygon(points: readonly PointObject[]): PolygonObject {
    this.batch = newStepBatch();
    return this.add({
      ...base("polygon", points.map((point) => point.id)),
      closed: true,
      name: points.map((point) => point.name).join(""),
      pointIds: points.map((point) => point.id),
      style: { ...DEFAULT_GEOMETRY_STYLE, fill: "transparent", fillOpacity: 0, stroke: "#0b0f14", strokeWidth: 2 },
      type: "polygon",
    });
  }

  angle(a: PointObject, vertex: PointObject, c: PointObject, arcs = 1): void {
    this.add({ ...base("angle", [a.id, vertex.id, c.id]), arcCount: arcs, pointAId: a.id, pointCId: c.id, radius: 0.45, showRightAngleMarker: false, type: "angle", vertexPointId: vertex.id });
  }

  segment(a: PointObject, b: PointObject, dashed = false, equalMark?: number): SegmentObject {
    this.batch = newStepBatch();
    return this.add({
      ...base("segment", [a.id, b.id]),
      endPointId: b.id,
      ...(equalMark ? { equalMark } : {}),
      startPointId: a.id,
      style: { ...DEFAULT_GEOMETRY_STYLE, dash: dashed ? "dashed" : "solid", stroke: "#0b0f14", strokeWidth: 2 },
      type: "segment",
    });
  }

  line(a: PointObject, b: PointObject, color = "#0b0f14"): LineObject {
    this.batch = newStepBatch();
    return this.add({ ...base("line", [a.id, b.id]), pointAId: a.id, pointBId: b.id, style: { ...DEFAULT_GEOMETRY_STYLE, stroke: color, strokeWidth: 2 }, type: "line" });
  }

  circleThrough(center: PointObject, through: PointObject): CircleObject {
    this.batch = newStepBatch();
    return this.add({ ...base("circle", [center.id, through.id]), centerPointId: center.id, circleKind: "center-point", radiusPointId: through.id, type: "circle" });
  }

  rightAngle(a: PointObject, vertex: PointObject, c: PointObject): void {
    this.add({ ...base("angle", [a.id, vertex.id, c.id]), pointAId: a.id, pointCId: c.id, radius: 0.3, showRightAngleMarker: true, type: "angle", vertexPointId: vertex.id });
  }

  /** Right-angle marks join the step of the segment just drawn. */
  private add<T extends GeometryObject>(object: T): T {
    const tagged = { ...object, metadata: { ...object.metadata, batch: this.batch } } as T;
    this.objects = { ...this.objects, [tagged.id]: tagged };
    this.created.push(tagged);
    return tagged;
  }

  commit(description: string): void {
    const geometry = store();
    geometry.beginHistoryTransaction("construction", description);
    this.created.forEach((object) => geometry.addObject(object));
    geometry.commitHistoryTransaction();
  }
}

function withTriangle(command: string, then: (a: PointObject, b: PointObject, c: PointObject, builder: Builder) => string): CommandResult {
  const made = runCommand(command);

  if (!made.ok) return made;

  const [a, b, c] = lastPolygonPoints();

  if (!a || !b || !c) return { message: "Không tạo được tam giác", ok: false };

  const builder = new Builder();
  const message = then(a, b, c, builder);
  builder.commit(message);
  return { message, ok: true };
}

const tri = (a: PointObject, b: PointObject, c: PointObject) => ({ pointAId: a.id, pointBId: b.id, pointCId: c.id });

/* Lesson templates --------------------------------------------------------- */

const PLANE_BASE: readonly Omit<LessonTemplate, "category">[] = [
  {
    build: () =>
      withTriangle("tam giác 6 4.5 65", (a, b, c, builder) => {
        const g = builder.point({ ...tri(a, b, c), type: "centroid-point" }, "G");
        const h = builder.point({ ...tri(a, b, c), type: "orthocenter-point" }, "H");
        const o = builder.point({ ...tri(a, b, c), type: "circumcenter-point" }, "O");
        if (o) builder.circleThrough(o, a);
        if (o && h) builder.line(o, h, "#c2410c");
        void g;
        return "Đường thẳng Euler: O, G, H thẳng hàng";
      }),
    description: "Trọng tâm, trực tâm, tâm ngoại tiếp thẳng hàng",
    id: "euler-line",
    name: "Đường thẳng Euler",
  },
  {
    build: () =>
      withTriangle("tam giác 6 5 55", (a, b, c, builder) => {
        const feet = [
          builder.point({ linePointAId: b.id, linePointBId: c.id, pointId: a.id, type: "projection-point" }, "D"),
          builder.point({ linePointAId: c.id, linePointBId: a.id, pointId: b.id, type: "projection-point" }, "E"),
          builder.point({ linePointAId: a.id, linePointBId: b.id, pointId: c.id, type: "projection-point" }, "F"),
        ];
        const [d, e, f] = feet;
        if (d) { builder.segment(a, d); builder.rightAngle(a, d, c); }
        if (e) { builder.segment(b, e); builder.rightAngle(b, e, a); }
        if (f) { builder.segment(c, f); builder.rightAngle(c, f, b); }
        builder.point({ ...tri(a, b, c), type: "orthocenter-point" }, "H");
        return "Ba đường cao AD, BE, CF đồng quy tại trực tâm H";
      }),
    description: "Ba đường cao và trực tâm H, có ký hiệu góc vuông",
    id: "altitudes",
    name: "Ba đường cao, trực tâm",
  },
  {
    build: () =>
      withTriangle("tam giác 6 5 60", (a, b, c, builder) => {
        const i = builder.point({ ...tri(a, b, c), type: "incenter" }, "I");
        if (!i) return "Không dựng được tâm nội tiếp";
        const d = builder.point({ linePointAId: b.id, linePointBId: c.id, pointId: i.id, type: "projection-point" }, "D");
        const e = builder.point({ linePointAId: c.id, linePointBId: a.id, pointId: i.id, type: "projection-point" }, "E");
        const f = builder.point({ linePointAId: a.id, linePointBId: b.id, pointId: i.id, type: "projection-point" }, "F");
        if (d) builder.circleThrough(i, d);
        [d, e, f].forEach((foot) => foot && builder.segment(i, foot, true));
        return "Đường tròn nội tiếp (I) tiếp xúc ba cạnh tại D, E, F";
      }),
    description: "Tâm I và ba tiếp điểm D, E, F",
    id: "incircle",
    name: "Đường tròn nội tiếp",
  },
  {
    build: () =>
      withTriangle("tam giác vuông 4 3", (a, b, c, builder) => {
        const h = builder.point({ linePointAId: b.id, linePointBId: c.id, pointId: a.id, type: "projection-point" }, "H");
        if (h) { builder.segment(a, h); builder.rightAngle(a, h, c); }
        builder.rightAngle(b, a, c);
        return "Tam giác ABC vuông tại A, đường cao AH (hệ thức lượng)";
      }),
    description: "Hệ thức lượng trong tam giác vuông",
    id: "right-triangle-altitude",
    name: "Tam giác vuông, đường cao AH",
  },
  {
    build: () =>
      withTriangle("tam giác 6 4.5 70", (a, b, c, builder) => {
        const m = builder.point({ pointAId: b.id, pointBId: c.id, type: "midpoint" }, "M");
        const n = builder.point({ pointAId: c.id, pointBId: a.id, type: "midpoint" }, "N");
        const p = builder.point({ pointAId: a.id, pointBId: b.id, type: "midpoint" }, "P");
        if (m) builder.segment(a, m);
        if (n) builder.segment(b, n);
        if (p) builder.segment(c, p);
        builder.point({ ...tri(a, b, c), type: "centroid-point" }, "G");
        return "Ba đường trung tuyến đồng quy tại trọng tâm G";
      }),
    description: "Ba trung tuyến, trọng tâm G",
    id: "medians",
    name: "Ba trung tuyến, trọng tâm",
  },
];


const PLANE_EXTRA: readonly LessonTemplate[] = [
  {
    build: () =>
      withTriangle("tam giác 6 4.5 65", (a, b, c, builder) => {
        const o = builder.point({ ...tri(a, b, c), type: "circumcenter-point" }, "O");
        if (o) builder.circleThrough(o, a);
        return "Đường tròn (O) ngoại tiếp tam giác ABC";
      }),
    category: "plane",
    description: "Tâm O là giao ba đường trung trực",
    id: "circumcircle",
    name: "Đường tròn ngoại tiếp",
  },
  {
    build: () =>
      fresh((builder, at) => {
        const o = builder.free("O", ...at(0, 0));
        const circle = builder.circleRadius(o, 2);
        const m = builder.free("M", ...at(5, 0));
        const a = builder.point({ branch: 0, circleId: circle.id, pointId: m.id, type: "tangent-point" }, "A");
        const b = builder.point({ branch: 1, circleId: circle.id, pointId: m.id, type: "tangent-point" }, "B");
        if (a && b) {
          builder.segment(m, a, false, 1);
          builder.segment(m, b, false, 1);
          builder.segment(o, a);
          builder.segment(o, b);
          builder.rightAngle(o, a, m);
          builder.rightAngle(o, b, m);
        }
        builder.segment(o, m);
        return "Hai tiếp tuyến MA, MB của (O): MA = MB, OA ⊥ MA";
      }),
    category: "plane",
    description: "Từ điểm M ngoài đường tròn, MA = MB",
    id: "two-tangents",
    name: "Hai tiếp tuyến từ điểm ngoài",
  },
  {
    build: () =>
      fresh((builder, at) => {
        const o = builder.free("O", ...at(0, 0));
        const circle = builder.circleRadius(o, 3);
        const pts = [["A", 210], ["B", 320], ["C", 30], ["D", 130]].map(([name, deg]) => builder.onCircle(circle, o, 3, deg as number, name as string));
        builder.polygon(pts);
        builder.segment(pts[0]!, pts[2]!);
        builder.segment(pts[1]!, pts[3]!);
        return "Tứ giác ABCD nội tiếp (O): hai góc đối bù nhau";
      }),
    category: "plane",
    description: "Bốn đỉnh trên đường tròn, kéo được trên đường tròn",
    id: "cyclic-quadrilateral",
    name: "Tứ giác nội tiếp",
  },
  {
    build: () =>
      fresh((builder, at) => {
        const o = builder.free("O", ...at(0, 0));
        const circle = builder.circleRadius(o, 3);
        const a = builder.onCircle(circle, o, 3, 180, "A");
        const b = builder.onCircle(circle, o, 3, 0, "B");
        const c = builder.onCircle(circle, o, 3, 60, "C");
        builder.polygon([a, b, c]);
        builder.rightAngle(a, c, b);
        return "Góc nội tiếp chắn nửa đường tròn là góc vuông";
      }),
    category: "plane",
    description: "AB là đường kính, góc ACB = 90°",
    id: "semicircle-angle",
    name: "Góc nội tiếp chắn nửa đường tròn",
  },
  {
    build: () =>
      fresh((builder, at) => {
        const o = builder.free("O", ...at(0, 0));
        const circle = builder.circleRadius(o, 3);
        const a = builder.onCircle(circle, o, 3, 200, "A");
        const b = builder.onCircle(circle, o, 3, 340, "B");
        const c = builder.onCircle(circle, o, 3, 100, "C");
        builder.segment(c, a);
        builder.segment(c, b);
        builder.segment(o, a);
        builder.segment(o, b);
        builder.angle(a, c, b, 1);
        builder.angle(a, o, b, 2);
        return "Góc ở tâm AOB gấp đôi góc nội tiếp ACB";
      }),
    category: "plane",
    description: "Góc ở tâm và góc nội tiếp cùng chắn cung AB",
    id: "inscribed-central",
    name: "Góc nội tiếp và góc ở tâm",
  },
  {
    build: () =>
      withTriangle("tam giác 6 4.5 65", (a, b, c, builder) => {
        const m = builder.point({ pointAId: a.id, pointBId: b.id, type: "midpoint" }, "M");
        const n = builder.point({ pointAId: a.id, pointBId: c.id, type: "midpoint" }, "N");
        if (m && n) builder.segment(m, n);
        return "MN là đường trung bình: MN ∥ BC, MN = BC/2";
      }),
    category: "plane",
    description: "M, N là trung điểm AB, AC",
    id: "triangle-midline",
    name: "Đường trung bình tam giác",
  },
  {
    build: () => {
      const made = runCommand("bình hành 5 3 60");
      if (!made.ok) return made;
      const [a, b, c, d] = lastPolygonPoints();
      if (!a || !b || !c || !d) return { message: "Không tạo được hình bình hành", ok: false };
      const builder = new Builder();
      builder.segment(a, c);
      builder.segment(b, d);
      builder.point({ pointAId: a.id, pointBId: c.id, type: "midpoint" }, "O");
      builder.commit("Hai đường chéo cắt nhau tại trung điểm O");
      return { message: "Hình bình hành: hai đường chéo cắt nhau tại trung điểm O của mỗi đường", ok: true };
    },
    category: "plane",
    description: "Hai đường chéo cắt nhau tại trung điểm mỗi đường",
    id: "parallelogram",
    name: "Hình bình hành và đường chéo",
  },
  {
    build: () => {
      const made = runCommand("thang cân 6 3 3");
      if (!made.ok) return made;
      const [a, b, c, d] = lastPolygonPoints();
      if (!a || !b || !c || !d) return { message: "Không tạo được hình thang", ok: false };
      const builder = new Builder();
      const m = builder.point({ pointAId: a.id, pointBId: d.id, type: "midpoint" }, "M");
      const n = builder.point({ pointAId: b.id, pointBId: c.id, type: "midpoint" }, "N");
      if (m && n) builder.segment(m, n);
      builder.commit("Đường trung bình hình thang");
      return { message: "MN là đường trung bình hình thang: MN = (AB + CD)/2", ok: true };
    },
    category: "plane",
    description: "M, N là trung điểm hai cạnh bên",
    id: "trapezoid-midline",
    name: "Đường trung bình hình thang",
  },
  {
    build: () => {
      const made = runCommand("hình vuông 4");
      if (!made.ok) return made;
      const [a, b, c, d] = lastPolygonPoints();
      if (!a || !b || !c || !d) return { message: "Không tạo được hình vuông", ok: false };
      const builder = new Builder();
      builder.segment(a, c);
      builder.segment(b, d);
      const o = builder.point({ pointAId: a.id, pointBId: c.id, type: "midpoint" }, "O");
      if (o) builder.circleThrough(o, a);
      builder.commit("Đường tròn ngoại tiếp hình vuông");
      return { message: "Hình vuông nội tiếp đường tròn tâm O", ok: true };
    },
    category: "plane",
    description: "Tâm O là giao hai đường chéo",
    id: "square-circle",
    name: "Hình vuông nội tiếp đường tròn",
  },
];

const solid = (id: string, name: string, description: string, build: () => CommandResult): LessonTemplate => ({ build, category: "space", description, id, name });

const SPACE: readonly LessonTemplate[] = [
  solid("pyr-square-height", "Chóp tứ giác đều S.ABCD", "Tâm O của đáy, đường cao SO, hai đường chéo", () => createSolid("chóp tứ giác đều có đường cao", [4, 3.5])),
  solid("pyr-tri-height", "Chóp tam giác đều S.ABC", "G trọng tâm đáy, SG ⊥ (ABC), trung tuyến AM", () => createSolid("chóp tam giác đều có đường cao", [4, 3.5])),
  solid("pyr-sa-square", "Chóp S.ABCD, SA ⊥ đáy (vuông)", "Đáy hình vuông, SA vuông góc đáy", () => createSolid("chóp sa vuông góc", [3, 4])),
  solid("pyr-sa-rect", "Chóp S.ABCD, SA ⊥ đáy (chữ nhật)", "Đáy hình chữ nhật AB = 4, AD = 3", () => createSolid("chóp đáy chữ nhật sa vuông góc", [4, 3, 4])),
  solid("pyr-sa-tri", "Chóp S.ABC, SA ⊥ (ABC)", "Đáy tam giác vuông tại B", () => createSolid("chóp tam giác sa vuông góc", [4, 3, 4])),
  solid("pyr-lateral", "Chóp có mặt bên ⊥ đáy", "(SAB) ⊥ (ABCD), H trung điểm AB, SH ⊥ đáy", () => createSolid("chóp mặt bên vuông góc đáy", [4, 3.5])),
  solid("tetra-right", "Tứ diện vuông OABC", "OA, OB, OC đôi một vuông góc", () => createSolid("tứ diện vuông", [3, 3, 3])),
  solid("tetra-regular", "Tứ diện đều ABCD", "Mọi cạnh bằng nhau", () => createSolid("tứ diện đều", [4])),
  solid("cube-diagonal", "Lập phương ABCD.A'B'C'D'", "Có đường chéo AC' và BD'", () => createSolid("lập phương có đường chéo", [3])),
  solid("box", "Hình hộp chữ nhật", "ABCD.A'B'C'D', kích thước 4 × 3 × 2", () => createSolid("hình hộp", [4, 3, 2])),
  solid("prism-right-tri", "Lăng trụ đứng tam giác vuông", "ABC.A'B'C', vuông tại A", () => createSolid("lăng trụ đứng tam giác vuông", [3, 3, 4])),
  solid("prism-regular-tri", "Lăng trụ tam giác đều", "ABC.A'B'C'", () => createSolid("lăng trụ tam giác đều", [3, 4])),
  solid("prism-square", "Lăng trụ tứ giác đều", "ABCD.A'B'C'D'", () => createSolid("lăng trụ tứ giác đều", [3, 4])),
  solid("pyr-hex", "Chóp lục giác đều", "S.ABCDEF", () => createSolid("chóp lục giác đều", [2, 4])),
  solid("cone", "Hình nón", "Đỉnh S, đáy tâm O, nửa sau đáy nét đứt", () => createRoundSolid("hình nón", [2, 4])),
  solid("cylinder", "Hình trụ", "Hai đáy tâm O, O'", () => createRoundSolid("hình trụ", [2, 4])),
  solid("sphere", "Hình cầu", "Tâm O, đường xích đạo", () => createRoundSolid("hình cầu", [2.5])),
];

const GRAPHS: readonly LessonTemplate[] = [
  { build: () => runCommand("y = x^2 - 2x - 1 x từ -1.5 đến 3.5"), category: "graph", description: "Parabol, đỉnh (1; −2)", id: "parabola", name: "y = x² − 2x − 1" },
  { build: () => runCommand("y = x^3 - 3x x từ -2.2 đến 2.2"), category: "graph", description: "Hàm bậc ba, hai cực trị", id: "cubic", name: "y = x³ − 3x" },
  { build: () => runCommand("y = (x+1)/(x-1) x từ -4 đến 5"), category: "graph", description: "Hàm phân thức, tiệm cận x = 1, y = 1", id: "rational", name: "y = (x + 1)/(x − 1)" },
  { build: () => runCommand("y = x^4 - 2x^2 x từ -1.8 đến 1.8"), category: "graph", description: "Hàm trùng phương", id: "quartic", name: "y = x⁴ − 2x²" },
  { build: () => runCommand("y = sin(x) x từ -pi đến 2pi"), category: "graph", description: "Hàm lượng giác", id: "sine", name: "y = sin x" },
  { build: () => runCommand("y = 2^x x từ -3 đến 3"), category: "graph", description: "Hàm mũ", id: "exp", name: "y = 2ˣ" },
  { build: () => runCommand("y = ln(x) x từ 0.05 đến 6"), category: "graph", description: "Hàm lôgarit", id: "log", name: "y = ln x" },
];

/** Whatever a template does inside, inserting it is one undo step. */
function asOneStep(template: LessonTemplate): LessonTemplate {
  return {
    ...template,
    build: () => {
      const geometry = store();
      geometry.beginHistoryTransaction("create", template.name);

      try {
        const result = template.build();
        if (result.ok) {
          store().commitHistoryTransaction();
        } else {
          store().cancelHistoryTransaction();
        }
        return result;
      } catch (error) {
        store().cancelHistoryTransaction();
        throw error;
      }
    },
  };
}

export const LESSON_TEMPLATES: readonly LessonTemplate[] = [
  ...PLANE_BASE.map((template) => ({ ...template, category: "plane" as const })),
  ...PLANE_EXTRA,
  ...SPACE,
  ...GRAPHS,
].map(asOneStep);

/* User templates ----------------------------------------------------------- */

const STORAGE_KEY = "ndv.templates";

export type UserTemplate = { readonly id: string; readonly name: string; readonly createdAt: number; readonly objects: GeometryObjectRecord };

export function listUserTemplates(): UserTemplate[] {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as UserTemplate[]) : [];
  } catch {
    return [];
  }
}

function writeUserTemplates(templates: readonly UserTemplate[]): boolean {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(templates));
    return true;
  } catch {
    return false;
  }
}

/** Save the selection (with everything it depends on), or the whole figure. */
export function saveUserTemplate(name: string): CommandResult {
  const { objects, selectedObjectIds } = store();
  const ids = new Set<string>();
  const visit = (id: string) => {
    if (ids.has(id) || !objects[id]) return;
    ids.add(id);
    objects[id]!.dependencies.forEach(visit);
  };

  (selectedObjectIds.length > 0 ? selectedObjectIds : Object.keys(objects)).forEach(visit);

  if (ids.size === 0) return { message: "Chưa có hình để lưu", ok: false };

  const picked = Object.fromEntries([...ids].map((id) => [id, objects[id]!]));
  const template: UserTemplate = { createdAt: Date.now(), id: `tpl-${Date.now().toString(36)}`, name: name.trim() || "Mẫu của tôi", objects: picked };
  const saved = writeUserTemplates([template, ...listUserTemplates()].slice(0, 50));

  return saved ? { message: `Đã lưu mẫu "${template.name}" (${ids.size} đối tượng)`, ok: true } : { message: "Không lưu được (bộ nhớ trình duyệt đầy?)", ok: false };
}

export function deleteUserTemplate(id: string): void {
  writeUserTemplates(listUserTemplates().filter((template) => template.id !== id));
}

/**
 * Insert a saved template: new ids (references rewritten), names made unique,
 * placed to the right of the current figure. One undo step.
 */
export function insertUserTemplate(template: UserTemplate): CommandResult {
  const current = store().objects;
  const taken = new Set(Object.values(current).map((object) => object.name).filter(Boolean));
  const stamp = Date.now().toString(36);
  let json = JSON.stringify(template.objects);

  Object.keys(template.objects).forEach((id, index) => {
    json = json.split(`"${id}"`).join(`"${id.split("-tplc-")[0]}-tplc-${stamp}${index}"`);
  });

  const objects = dependencyOrder(Object.values(JSON.parse(json) as GeometryObjectRecord));
  const points = objects.filter((object): object is PointObject => object.type === "point");
  const existingPoints = Object.values(current).filter((object): object is PointObject => object.type === "point");
  const dx = existingPoints.length > 0 && points.length > 0
    ? Math.ceil(Math.max(...existingPoints.map((p) => p.x)) + 1 - Math.min(...points.map((p) => p.x)))
    : 0;
  const clash = objects.some((object) => object.name && taken.has(object.name));
  let suffix = "";

  if (clash) {
    for (let index = 1; ; index += 1) {
      if (objects.every((object) => !object.name || !taken.has(object.name.replace(/^([A-Z])/, `$1${index}`)))) {
        suffix = String(index);
        break;
      }
    }
  }

  const now = Date.now();
  const prepared = objects.map((object, index): GeometryObject => {
    const renamed = suffix && object.name && /^[A-Z]/.test(object.name) ? object.name.replace(/^([A-Z])/, `$1${suffix}`) : object.name;
    const moved = object.type === "point" && dx !== 0 ? { x: object.x + dx, exactX: undefined } : {};

    return { ...object, ...moved, createdAt: now + index, dependents: [], ...(renamed ? { name: renamed } : {}), updatedAt: now } as GeometryObject;
  });
  const geometry = store();

  geometry.beginHistoryTransaction("create", `Mẫu ${template.name}`);
  prepared.forEach((object) => geometry.addObject(object));
  geometry.commitHistoryTransaction();
  return { message: `Đã chèn mẫu "${template.name}"`, ok: true };
}

/** Parents before children (objects created in the same millisecond can tie on createdAt). */
function dependencyOrder(objects: readonly GeometryObject[]): GeometryObject[] {
  const byId = new Map(objects.map((object) => [object.id, object]));
  const done = new Set<string>();
  const ordered: GeometryObject[] = [];
  const visit = (object: GeometryObject) => {
    if (done.has(object.id)) return;
    done.add(object.id);
    object.dependencies.forEach((id) => {
      const parent = byId.get(id);
      if (parent) visit(parent);
    });
    ordered.push(object);
  };

  [...objects].sort((a, b) => a.createdAt - b.createdAt).forEach(visit);
  return ordered;
}
