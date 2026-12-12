import { objectTypeVi } from "../i18n/objectTypeNames";

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
import type { GeometryObject, GeometryObjectRecord } from "./types";

/**
 * The construction protocol: objects grouped into steps (objects created within
 * 300 ms of each other — one tool action — form one step), each with a
 * Vietnamese description, in creation order.
 */
export type ConstructionStep = {
  readonly index: number;
  readonly objectIds: readonly string[];
  readonly description: string;
};

const GROUP_WINDOW_MS = 300;

export function buildConstructionSteps(objects: GeometryObjectRecord): ConstructionStep[] {
  const ordered = Object.values(objects).sort((a, b) => a.createdAt - b.createdAt);

  const groups: GeometryObject[][] = [];

  const batchOf = (object: GeometryObject) => (typeof object.metadata?.batch === "string" ? object.metadata.batch : null);

  for (const object of ordered) {
    const last = groups[groups.length - 1];
    const head = last?.[0];
    // Commands and templates tag each logical step with metadata.batch; objects
    // drawn by hand are grouped by time (one tool action).
    const sameStep = head
      ? batchOf(object) !== null || batchOf(head) !== null
        ? batchOf(object) === batchOf(head)
        : object.createdAt - head.createdAt <= GROUP_WINDOW_MS
      : false;

    if (last && sameStep) {
      last.push(object);
    } else {
      groups.push([object]);
    }
  }

  return groups
    .map((group) => {
      const shown = group.filter((object) => object.visible);
      const describe = (shown.length > 0 ? shown : group).map((object) => describeObject(object, objects)).filter(Boolean);

      return { description: summarize(describe as string[]), objectIds: group.map((object) => object.id) };
    })
    .map((step, index) => ({ ...step, index: index + 1 }));
}

function summarize(parts: readonly string[]): string {
  if (parts.length <= 3) return parts.join("; ");
  return `${parts.slice(0, 2).join("; ")}; … (+${parts.length - 2})`;
}

/** Ids of the objects that exist after `limit` steps (all when limit is null). */
export function objectIdsUpToStep(steps: readonly ConstructionStep[], limit: number | null): Set<string> | null {
  if (limit === null) return null;
  return new Set(steps.slice(0, limit).flatMap((step) => step.objectIds));
}

export function describeObject(object: GeometryObject, objects: GeometryObjectRecord): string {
  const name = (id: string | undefined) => {
    const found = id ? objects[id] : undefined;
    return found?.name ?? "?";
  };
  const round = (value: number) => String(Number(value.toFixed(2)));

  switch (object.type) {
    case "point": {
      const c = object.construction;
      const n = object.name ?? "điểm";

      if (!c) return `Điểm ${n}(${round(object.x)}; ${round(object.y)})`;

      switch (c.type) {
        case "midpoint":
          return `${n} là trung điểm ${name(c.pointAId)}${name(c.pointBId)}`;
        case "projection-point":
          return `${n} là hình chiếu của ${name(c.pointId)} lên ${name(c.linePointAId)}${name(c.linePointBId)}`;
        case "centroid-point":
          return `${n} là trọng tâm ${name(c.pointAId)}${name(c.pointBId)}${name(c.pointCId)}`;
        case "orthocenter-point":
          return `${n} là trực tâm ${name(c.pointAId)}${name(c.pointBId)}${name(c.pointCId)}`;
        case "circumcenter-point":
          return `${n} là tâm ngoại tiếp ${name(c.pointAId)}${name(c.pointBId)}${name(c.pointCId)}`;
        case "incenter":
          return `${n} là tâm nội tiếp ${name(c.pointAId)}${name(c.pointBId)}${name(c.pointCId)}`;
        case "excenter-point":
          return `${n} là tâm bàng tiếp góc ${name(c.pointAId)}`;
        case "reflect-point-point":
          return `${n} đối xứng ${name(c.pointId)} qua ${name(c.centerPointId)}`;
        case "reflect-line-point":
          return `${n} đối xứng ${name(c.pointId)} qua đường thẳng`;
        case "rotate-point":
          return `${n} = ảnh của ${name(c.pointId)} qua phép quay tâm ${name(c.centerPointId)}, góc ${c.angle}°`;
        case "dilate-point":
          return `${n} = ảnh của ${name(c.pointId)} qua phép vị tự tâm ${name(c.centerPointId)}, tỉ số ${typeof c.factor === "number" ? round(c.factor) : c.factor}`;
        case "point-on-object":
          return `${n} thuộc ${name(c.objectId)}`;
        case "tangent-point":
        case "common-tangent-point":
          return `${n} là tiếp điểm`;
        default:
          return `Dựng điểm ${n}`;
      }
    }
    case "segment":
      return `Đoạn ${name(object.startPointId)}${name(object.endPointId)}${object.equalMark ? ` (${object.equalMark} gạch)` : ""}`;
    case "line":
      return `Đường thẳng ${name(object.pointAId)}${name(object.pointBId)}`;
    case "ray":
      return `Tia ${name(object.startPointId)}${name(object.throughPointId)}`;
    case "vector":
      return `Vectơ ${object.name ?? ""}`.trim();
    case "circle":
      return object.circleKind === "three-points"
        ? `Đường tròn qua ${name(object.pointAId)}, ${name(object.pointBId)}, ${name(object.pointCId)}`
        : object.circleKind === "center-point"
          ? `Đường tròn tâm ${name(object.centerPointId)} qua ${name(object.radiusPointId)}`
          : `Đường tròn tâm ${name(object.centerPointId)}, bán kính ${round(object.radius)}`;
    case "polygon":
      return `Đa giác ${object.pointIds.map((id) => name(id)).join("")}`;
    case "angle":
      return `Góc ${name(object.pointAId)}${name(object.vertexPointId)}${name(object.pointCId)}`;
    case "arc":
      return "Cung tròn";
    case "locus":
      return `Quỹ tích của ${name(object.tracedPointId)}`;
    case "function-graph":
      return `Đồ thị y = ${object.expression}`;
    case "text":
      return "Chữ / chú thích";
    case "region":
      return "Tô miền";
    case "distance":
      return "Đo độ dài";
    case "area":
      return "Đo diện tích";
    case "slider":
      return `Thanh trượt ${object.variableName}`;
    case "ellipse":
      return `Elip tiêu điểm ${name(object.focusAId)}, ${name(object.focusBId)}`;
    case "hyperbola":
      return `Hypebol tiêu điểm ${name(object.focusAId)}, ${name(object.focusBId)}`;
    default:
      return object.name ?? capitalized(objectTypeVi(object.type));
  }
}

let batchCounter = 0;

/** A fresh id for `metadata.batch`: objects sharing it form one construction step. */
export function newStepBatch(): string {
  batchCounter += 1;
  return `b${Date.now().toString(36)}${batchCounter}`;
}

/** Tag objects as one step. */
export function tagStep<T extends GeometryObject>(objects: readonly T[], batch = newStepBatch()): T[] {
  // Objects already tagged (e.g. a solid's vertices and edges) keep their step.
  return objects.map((object) => (typeof object.metadata?.batch === "string" ? object : { ...object, metadata: { ...object.metadata, batch } }));
}
