import { readableObjectName } from "../../core/geometry/objectLabel";
import type { GeometryObject, GeometryObjectRecord } from "../../core/geometry";

export type ObjectTreeFilter =
  | "all"
  | "points"
  | "lines"
  | "circles"
  | "construction"
  | "measurements"
  | "hidden"
  | "locked";

export type ObjectTreeSection = {
  readonly id: string;
  readonly label: string;
  readonly objects: readonly GeometryObject[];
};

export const objectTreeFilters: readonly {
  readonly id: ObjectTreeFilter;
  readonly label: string;
}[] = [
  { id: "all", label: "Tất cả" },
  { id: "points", label: "Điểm" },
  { id: "lines", label: "Đường" },
  { id: "circles", label: "Đường tròn" },
  { id: "construction", label: "Dựng" },
  { id: "measurements", label: "Số đo" },
  { id: "hidden", label: "Ẩn" },
  { id: "locked", label: "Khóa" },
];

const sectionLabels: readonly {
  readonly id: string;
  readonly label: string;
  readonly accepts: (object: GeometryObject) => boolean;
}[] = [
  { accepts: (object) => object.type === "point", id: "points", label: "Điểm" },
  { accepts: (object) => object.type === "segment", id: "segments", label: "Đoạn thẳng" },
  { accepts: (object) => object.type === "line", id: "lines", label: "Đường thẳng" },
  { accepts: (object) => object.type === "ray", id: "rays", label: "Tia" },
  { accepts: (object) => object.type === "vector", id: "vectors", label: "Vectơ" },
  { accepts: (object) => object.type === "circle", id: "circles", label: "Đường tròn" },
  { accepts: (object) => object.type === "arc", id: "arcs", label: "Cung" },
  { accepts: (object) => object.type === "polygon", id: "polygons", label: "Đa giác" },
  { accepts: (object) => object.type === "region", id: "regions", label: "Miền tô" },
  { accepts: (object) => object.type === "angle", id: "angles", label: "Góc" },
  { accepts: (object) => object.type === "text", id: "text", label: "Chữ" },
  { accepts: (object) => object.type === "slider", id: "sliders", label: "Thanh trượt" },
  { accepts: (object) => object.type === "function-graph" || object.type === "locus" || object.type === "polynomial", id: "curves", label: "Đồ thị, quỹ tích" },
  { accepts: (object) => object.type === "distance" || object.type === "area", id: "measures", label: "Số đo" },
];

function isLineLike(object: GeometryObject): boolean {
  return ["segment", "line", "ray", "vector"].includes(object.type);
}

export function matchesFilter(object: GeometryObject, filter: ObjectTreeFilter): boolean {
  if (filter === "all") {
    return true;
  }

  if (filter === "points") {
    return object.type === "point";
  }

  if (filter === "lines") {
    return isLineLike(object);
  }

  if (filter === "circles") {
    return object.type === "circle";
  }

  if (filter === "construction") {
    return object.dependencies.length > 0;
  }

  if (filter === "measurements") {
    return false;
  }

  if (filter === "hidden") {
    return !object.visible;
  }

  return object.locked;
}

export function countObjectsPerFilter(
  objects: GeometryObjectRecord,
): Readonly<Record<ObjectTreeFilter, number>> {
  const allObjects = Object.values(objects);
  const visibleObjects = allObjects.filter((o) => o.visible);

  return {
    all: visibleObjects.length,
    circles: visibleObjects.filter((o) => o.type === "circle").length,
    construction: visibleObjects.filter((o) => o.dependencies.length > 0).length,
    hidden: allObjects.filter((o) => !o.visible).length,
    lines: visibleObjects.filter((o) => isLineLike(o)).length,
    locked: allObjects.filter((o) => o.locked).length,
    measurements: 0,
    points: visibleObjects.filter((o) => o.type === "point").length,
  };
}

function matchesSearch(object: GeometryObject, query: string): boolean {
  const normalizedQuery = query.trim().toLowerCase();

  if (!normalizedQuery) {
    return true;
  }

  return [object.name, object.type, object.id]
    .filter((value): value is string => Boolean(value))
    .some((value) => value.toLowerCase().includes(normalizedQuery));
}

export function getObjectDisplayName(object: GeometryObject, objects?: GeometryObjectRecord): string {
  return readableObjectName(object, objects);
}

export function createObjectTreeSections(
  objects: GeometryObjectRecord,
  filter: ObjectTreeFilter,
  query: string,
): readonly ObjectTreeSection[] {
  const orderedObjects = Object.values(objects)
    .filter((object) => {
      // Always hide internal/ghost derived points (visible === false) unless user explicitly browsing hidden items
      if (filter !== "hidden" && object.visible === false) return false;
      return matchesFilter(object, filter);
    })
    .filter((object) => matchesSearch(object, query))
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));

  return sectionLabels
    .map((section) => ({
      id: section.id,
      label: section.label,
      objects: orderedObjects.filter(section.accepts),
    }))
    .filter((section) => section.objects.length > 0);
}
