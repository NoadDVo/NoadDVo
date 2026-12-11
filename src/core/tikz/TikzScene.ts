import { getCircleGeometry, type GeometryObject, type GeometryObjectRecord, type PointObject } from "../geometry";
import type { TikzOptions } from "./TikzOptions";
import type { TikzScene } from "./TikzTypes";

const objectOrder: Record<GeometryObject["type"], number> = {
  region: 10,
  line: 20,
  segment: 30,
  ray: 40,
  vector: 50,
  circle: 60,
  arc: 70,
  "elliptical-arc": 75,
  polygon: 80,
  angle: 90,
  point: 100,
  text: 110,
  image: 115,
  ellipse: 120,
  hyperbola: 121,
  polynomial: 122,
  slider: 123,
  locus: 124,
  "function-graph": 125,
  distance: 124,
  area: 125,
};

export function buildTikzScene(
  objects: GeometryObjectRecord,
  options: Pick<TikzOptions, "showHiddenObjects">,
): TikzScene {
  const orderedObjects = Object.values(objects)
    .filter((object) => options.showHiddenObjects || object.visible)
    .sort((a, b) => {
      const orderDelta = objectOrder[a.type] - objectOrder[b.type];

      if (orderDelta !== 0) {
        return orderDelta;
      }

      const createdDelta = a.createdAt - b.createdAt;

      return createdDelta === 0 ? a.id.localeCompare(b.id) : createdDelta;
    });

  const points = orderedObjects.filter(
    (object): object is PointObject => object.type === "point",
  );

  return {
    bounds: computeFigureBounds(orderedObjects, objects),
    objects,
    orderedObjects,
    points,
    sections: {
      coordinates: [],
      fills: [],
      labels: [],
      marks: [],
      measurements: [],
      points: [],
      shapes: [],
    },
  };
}

/**
 * Bounding box of the finite part of the figure (points and circles), with a small
 * margin. Infinite lines and rays are clipped to it so they extend just beyond the
 * figure instead of to an arbitrary fixed window.
 */
function computeFigureBounds(
  orderedObjects: readonly GeometryObject[],
  objects: GeometryObjectRecord,
): TikzScene["bounds"] {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const include = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return;
    }

    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  };

  orderedObjects.forEach((object) => {
    if (object.type === "point") {
      include(object.x, object.y);
    } else if (object.type === "circle") {
      const geometry = getCircleGeometry(object, objects);

      if (geometry) {
        include(geometry.center.x - geometry.radius, geometry.center.y - geometry.radius);
        include(geometry.center.x + geometry.radius, geometry.center.y + geometry.radius);
      }
    } else if ("startPointId" in object || "pointAId" in object) {
      ["startPointId", "endPointId", "throughPointId", "pointAId", "pointBId"].forEach((key) => {
        const id = (object as Record<string, unknown>)[key];
        const point = typeof id === "string" ? objects[id] : undefined;

        if (point?.type === "point") {
          include(point.x, point.y);
        }
      });
    }
  });

  if (!Number.isFinite(minX)) {
    return { maxX: 5, maxY: 5, minX: -5, minY: -5 };
  }

  const margin = Math.max(0.6, 0.12 * Math.max(maxX - minX, maxY - minY));

  return { maxX: maxX + margin, maxY: maxY + margin, minX: minX - margin, minY: minY - margin };
}
