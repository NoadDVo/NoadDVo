import { useGeometryStore } from "../../app/store/geometryStore";
import { runCommand, type CommandResult } from "../commands/commandLine";
import { project } from "../commands/solids";
import { newStepBatch } from "../geometry/constructionSteps";
import { recomputeConstructedPoint } from "../geometry/constructions";
import {
  DEFAULT_GEOMETRY_STYLE,
  type ArcObject,
  type ArrowTip,
  type CircleObject,
  type ConstructionDefinition,
  type DashStyle,
  type EllipseObject,
  type GeometryObject,
  type GeometryObjectRecord,
  type HyperbolaObject,
  type LineObject,
  type PathLabel,
  type PointObject,
  type PolygonObject,
  type RayObject,
  type SegmentObject,
  type VectorObject,
} from "../geometry/types";
import { createNamedDerivedPoint, createNamedFreePoint } from "../tools/PointTool";

/**
 * Helpers for the figure library: every figure is built from real constructions,
 * so it stays dynamic (drag a free point and everything follows).
 */

export const store = () => useGeometryStore.getState();

const INK = "#0b0f14";
const SOFT = "#475569";

export function base(prefix: string, dependencies: readonly string[]) {
  const now = Date.now();

  return {
    createdAt: now,
    dependencies: [...dependencies],
    dependents: [] as string[],
    id: `${prefix}-tpl-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    locked: false,
    style: { ...DEFAULT_GEOMETRY_STYLE, stroke: INK, strokeWidth: 2 },
    updatedAt: now,
    visible: true,
  };
}

export type LineOptions = {
  readonly dashed?: boolean | DashStyle;
  readonly color?: string;
  readonly width?: number;
  readonly equalMark?: number;
  readonly arrowStart?: ArrowTip;
  readonly arrowEnd?: ArrowTip;
  /** Text along the line, e.g. "a" or "$2\\sqrt3$". */
  readonly label?: string;
  readonly labelSide?: PathLabel["side"];
  readonly labelPos?: number;
  readonly sloped?: boolean;
  readonly visible?: boolean;
  /** Name shown in the object list (e.g. "Trục Ox"). */
  readonly name?: string;
};

function lineStyle(options: LineOptions) {
  const dash: DashStyle = options.dashed === true ? "dashed" : options.dashed ? options.dashed : "solid";

  return {
    ...DEFAULT_GEOMETRY_STYLE,
    dash,
    stroke: options.color ?? INK,
    strokeWidth: options.width ?? 2,
    ...(options.arrowStart ? { arrowStart: options.arrowStart } : {}),
    ...(options.arrowEnd ? { arrowEnd: options.arrowEnd } : {}),
  };
}

function pathLabel(options: LineOptions): { pathLabel?: PathLabel } {
  return options.label
    ? { pathLabel: { pos: options.labelPos ?? 0.5, side: options.labelSide ?? "above", sloped: options.sloped ?? false, text: options.label } }
    : {};
}

export type AngleOptions = {
  readonly arcs?: number;
  /** Show the size in degrees (projected solids: never). */
  readonly measure?: boolean;
  readonly label?: string;
  readonly radius?: number;
  readonly color?: string;
};

/** Adds constructions one after another; each sees the ones before it. One undo step. */
export class Builder {
  private objects: GeometryObjectRecord;
  private readonly created: GeometryObject[] = [];
  private batch = newStepBatch();

  constructor() {
    this.objects = store().objects;
  }

  /** Objects as they stand now (existing figure + what this builder made). */
  get current(): GeometryObjectRecord {
    return this.objects;
  }

  /** New replay step (Các bước): what follows is drawn together. */
  step(): this {
    this.batch = newStepBatch();
    return this;
  }

  point(construction: ConstructionDefinition, name: string, visible = true): PointObject | null {
    this.step();
    const position = recomputeConstructedPoint(construction, this.objects);

    if (!position) return null;

    const point = createNamedDerivedPoint(position, this.objects, construction, { namePrefix: name, visible });
    return this.add(point);
  }

  /** Same as point() but throws when the construction fails (used where the figure guarantees it). */
  must(construction: ConstructionDefinition, name: string, visible = true): PointObject {
    const point = this.point(construction, name, visible);
    if (!point) throw new Error(`Không dựng được điểm ${name}`);
    return point;
  }

  free(name: string, x: number, y: number, visible = true): PointObject {
    this.step();
    const point = createNamedFreePoint({ x, y }, this.objects);
    return this.add({ ...point, name, visible });
  }

  /** A point on a circle (it stays on it when dragged), at `degrees` from the centre. */
  onCircle(circle: CircleObject, center: PointObject, radius: number, degrees: number, name: string): PointObject {
    this.step();
    const t = (degrees * Math.PI) / 180;
    const point = createNamedDerivedPoint(
      { x: center.x + radius * Math.cos(t), y: center.y + radius * Math.sin(t) },
      this.objects,
      { objectId: circle.id, type: "point-on-object" },
      { namePrefix: name },
    );
    return this.add(point);
  }

  /** A point that stays on a segment / line / ray (draggable along it). */
  onObject(object: GeometryObject, x: number, y: number, name: string): PointObject {
    this.step();
    const point = createNamedDerivedPoint({ x, y }, this.objects, { objectId: object.id, type: "point-on-object" }, { namePrefix: name });
    return this.add(point);
  }

  circleRadius(center: PointObject, radius: number, options: { readonly dashed?: boolean; readonly color?: string } = {}): CircleObject {
    this.step();
    return this.add({
      ...base("circle", [center.id]),
      centerPointId: center.id,
      circleKind: "center-radius",
      radius,
      style: { ...DEFAULT_GEOMETRY_STYLE, dash: options.dashed ? "dashed" : "solid", stroke: options.color ?? INK, strokeWidth: 2 },
      type: "circle",
    });
  }

  circleThrough(center: PointObject, through: PointObject, options: { readonly dashed?: boolean; readonly color?: string } = {}): CircleObject {
    this.step();
    return this.add({
      ...base("circle", [center.id, through.id]),
      centerPointId: center.id,
      circleKind: "center-point",
      radiusPointId: through.id,
      style: { ...DEFAULT_GEOMETRY_STYLE, dash: options.dashed ? "dashed" : "solid", stroke: options.color ?? INK, strokeWidth: 2 },
      type: "circle",
    });
  }

  arc(center: PointObject, start: PointObject, end: PointObject, counterclockwise = true, color = INK): ArcObject {
    this.step();
    return this.add({
      ...base("arc", [center.id, start.id, end.id]),
      centerPointId: center.id,
      direction: counterclockwise ? "counterclockwise" : "clockwise",
      endPointId: end.id,
      startPointId: start.id,
      style: { ...DEFAULT_GEOMETRY_STYLE, stroke: color, strokeWidth: 2 },
      type: "arc",
    } as ArcObject);
  }

  polygon(points: readonly PointObject[], options: { readonly fill?: string; readonly fillOpacity?: number; readonly dashed?: boolean; readonly color?: string } = {}): PolygonObject {
    this.step();
    return this.add({
      ...base("polygon", points.map((point) => point.id)),
      closed: true,
      name: points.map((point) => point.name).join(""),
      pointIds: points.map((point) => point.id),
      style: {
        ...DEFAULT_GEOMETRY_STYLE,
        dash: options.dashed ? "dashed" : "solid",
        fill: options.fill ?? "transparent",
        fillOpacity: options.fill ? options.fillOpacity ?? 0.18 : 0,
        stroke: options.color ?? INK,
        strokeWidth: 2,
      },
      type: "polygon",
    });
  }

  segment(a: PointObject, b: PointObject, dashedOrOptions: boolean | LineOptions = false, equalMark?: number): SegmentObject {
    const options: LineOptions = typeof dashedOrOptions === "boolean" ? { dashed: dashedOrOptions, ...(equalMark ? { equalMark } : {}) } : dashedOrOptions;
    this.step();
    return this.add({
      ...base("segment", [a.id, b.id]),
      endPointId: b.id,
      ...(options.equalMark ? { equalMark: options.equalMark } : {}),
      ...pathLabel(options),
      startPointId: a.id,
      style: lineStyle(options),
      type: "segment",
      visible: options.visible ?? true,
      ...(options.name ? { name: options.name } : {}),
    });
  }

  line(a: PointObject, b: PointObject, colorOrOptions: string | LineOptions = INK): LineObject {
    const options: LineOptions = typeof colorOrOptions === "string" ? { color: colorOrOptions } : colorOrOptions;
    this.step();
    return this.add({
      ...base("line", [a.id, b.id]),
      ...pathLabel(options),
      pointAId: a.id,
      pointBId: b.id,
      style: lineStyle(options),
      type: "line",
      visible: options.visible ?? true,
      ...(options.name ? { name: options.name } : {}),
    });
  }

  ray(start: PointObject, through: PointObject, options: LineOptions = {}): RayObject {
    this.step();
    return this.add({
      ...base("ray", [start.id, through.id]),
      ...pathLabel(options),
      startPointId: start.id,
      style: lineStyle(options),
      throughPointId: through.id,
      type: "ray",
      visible: options.visible ?? true,
      ...(options.name ? { name: options.name } : {}),
    });
  }

  vector(start: PointObject, end: PointObject, options: LineOptions = {}): VectorObject {
    this.step();
    return this.add({
      ...base("vector", [start.id, end.id]),
      ...pathLabel(options),
      endPointId: end.id,
      startPointId: start.id,
      style: lineStyle(options),
      type: "vector",
      visible: options.visible ?? true,
      ...(options.name ? { name: options.name } : {}),
    });
  }

  angle(a: PointObject, vertex: PointObject, c: PointObject, arcsOrOptions: number | AngleOptions = 1): void {
    const options: AngleOptions = typeof arcsOrOptions === "number" ? { arcs: arcsOrOptions } : arcsOrOptions;
    this.add({
      ...base("angle", [a.id, vertex.id, c.id]),
      arcCount: options.arcs ?? 1,
      ...(options.label ? { label: options.label, name: options.label } : {}),
      pointAId: a.id,
      pointCId: c.id,
      radius: options.radius ?? 0.45,
      showLabel: options.measure ?? true,
      showRightAngleMarker: false,
      style: { ...DEFAULT_GEOMETRY_STYLE, stroke: options.color ?? INK, strokeWidth: 2 },
      type: "angle",
      vertexPointId: vertex.id,
    } as GeometryObject);
  }

  rightAngle(a: PointObject, vertex: PointObject, c: PointObject): void {
    this.add({ ...base("angle", [a.id, vertex.id, c.id]), pointAId: a.id, pointCId: c.id, radius: 0.3, showRightAngleMarker: true, type: "angle", vertexPointId: vertex.id } as GeometryObject);
  }

  ellipse(focusA: PointObject, focusB: PointObject, on: PointObject): EllipseObject {
    this.step();
    return this.add({ ...base("ellipse", [focusA.id, focusB.id, on.id]), focusAId: focusA.id, focusBId: focusB.id, pointOnEllipseId: on.id, type: "ellipse" } as EllipseObject);
  }

  hyperbola(focusA: PointObject, focusB: PointObject, on: PointObject): HyperbolaObject {
    this.step();
    return this.add({ ...base("hyperbola", [focusA.id, focusB.id, on.id]), focusAId: focusA.id, focusBId: focusB.id, pointOnHyperbolaId: on.id, type: "hyperbola" } as HyperbolaObject);
  }

  /** Oxy axes through `origin` (math units), arrows at the positive ends, labels x, y. */
  axes(origin: readonly [number, number], xRange: readonly [number, number], yRange: readonly [number, number], originName = "O"): { readonly o: PointObject; readonly unit: (x: number, y: number) => readonly [number, number] } {
    const [ox, oy] = origin;
    const o = this.free(originName, ox, oy);
    const x0 = this.free("x0", ox + xRange[0], oy, false);
    const x1 = this.free("x1", ox + xRange[1], oy, false);
    const y0 = this.free("y0", ox, oy + yRange[0], false);
    const y1 = this.free("y1", ox, oy + yRange[1], false);
    this.segment(x0, x1, { name: "Trục Ox", arrowEnd: "stealth", color: SOFT, label: "x", labelPos: 0.97, labelSide: "below", width: 1.5 });
    this.segment(y0, y1, { name: "Trục Oy", arrowEnd: "stealth", color: SOFT, label: "y", labelPos: 0.97, labelSide: "below", sloped: false, width: 1.5 });
    return { o, unit: (x, y) => [ox + x, oy + y] };
  }

  /**
   * Oxyz in the textbook oblique view: Oz up, Oy to the right, Ox towards the
   * viewer (down-left). Returns a projector for (x, y, z).
   */
  axes3d(origin: readonly [number, number], length: readonly [number, number, number] = [3, 4, 3.5]): { readonly o: PointObject; readonly at: (x: number, y: number, z: number) => readonly [number, number] } {
    const at = (x: number, y: number, z: number) => {
      const p = project([y, -x, z]);
      return [origin[0] + p.x, origin[1] + p.y] as const;
    };
    const o = this.free("O", ...at(0, 0, 0));
    const ends = [
      [this.free("ex", ...at(length[0], 0, 0), false), "x"],
      [this.free("ey", ...at(0, length[1], 0), false), "y"],
      [this.free("ez", ...at(0, 0, length[2]), false), "z"],
    ] as const;
    ends.forEach(([end, name]) => this.segment(o, end, { name: `Trục O${name}`, arrowEnd: "stealth", color: SOFT, label: name, labelPos: 1, labelSide: name === "z" ? "above" : "below", width: 1.5 }));
    return { at, o };
  }

  /** Right-angle marks join the step of the segment just drawn. */
  private add<T extends GeometryObject>(object: T): T {
    const tagged = { ...object, metadata: { ...object.metadata, batch: this.batch } } as T;
    this.objects = { ...this.objects, [tagged.id]: tagged };
    this.created.push(tagged);
    return tagged;
  }

  commit(description: string): void {
    if (this.created.length === 0) return;
    const geometry = store();
    geometry.beginHistoryTransaction("construction", description);
    this.created.forEach((object) => geometry.addObject(object));
    geometry.commitHistoryTransaction();
  }
}

/** Builds on an empty corner of the page: one undo step, shifted beside existing points. */
export function fresh(build: (builder: Builder, at: (x: number, y: number) => readonly [number, number]) => string): CommandResult {
  const existing = Object.values(store().objects).filter((object): object is PointObject => object.type === "point");
  const dx = existing.length > 0 ? Math.ceil(Math.max(...existing.map((point) => point.x)) + 4) : 0;
  const builder = new Builder();
  const message = build(builder, (x, y) => [x + dx, y]);
  builder.commit(message);
  return { message, ok: true };
}

/** Vertices of the polygon the last command created. */
export function lastPolygonPoints(): PointObject[] {
  const objects = store().objects;
  const polygon = Object.values(objects)
    .filter((object) => object.type === "polygon")
    .sort((a, b) => b.createdAt - a.createdAt)[0];

  return polygon?.type === "polygon"
    ? polygon.pointIds.map((id) => objects[id]).filter((object): object is PointObject => object?.type === "point")
    : [];
}

/** Runs a shape command (tam giác…, hình vuông…), then adds to it. */
export function withShape(command: string, count: number, then: (points: PointObject[], builder: Builder) => string): CommandResult {
  const made = runCommand(command);

  if (!made.ok) return made;

  const points = lastPolygonPoints();

  if (points.length < count) return { message: `Không tạo được hình (${command})`, ok: false };

  const builder = new Builder();
  const message = then(points, builder);
  builder.commit(message);
  return { message, ok: true };
}

export function withTriangle(command: string, then: (a: PointObject, b: PointObject, c: PointObject, builder: Builder) => string): CommandResult {
  return withShape(command, 3, ([a, b, c], builder) => then(a!, b!, c!, builder));
}

export const tri = (a: PointObject, b: PointObject, c: PointObject) => ({ pointAId: a.id, pointBId: b.id, pointCId: c.id });

/** Latest point with this name (solids name their vertices A, B, …, A', …). */
export function pointNamed(name: string): PointObject | null {
  const points = Object.values(store().objects).filter((object): object is PointObject => object.type === "point" && object.name === name);
  return points.sort((a, b) => b.createdAt - a.createdAt)[0] ?? null;
}
