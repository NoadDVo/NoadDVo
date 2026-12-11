import { formatMeasure } from "../../geometry/exactNumber";
import { polygonArea, type AreaObject } from "../../geometry";
import { getPolygonPoints } from "../../geometry/derivedGeometry";
import { labelPositionToTikzAnchor } from "../../geometry/labelPlacement";
import { formatPoint } from "../TikzFormatter";
import type { TikzObjectExporter } from "../TikzTypes";

export const AreaExporter: TikzObjectExporter<AreaObject> = {
  objectType: "area",
  exportObject: (object, context) => {
    const polygon = context.scene.objects[object.polygonId];

    if (!polygon || polygon.type !== "polygon") {
      return;
    }

    const points = getPolygonPoints(polygon, context.scene.objects);

    if (!points || points.length < 3) {
      return;
    }

    const value = formatMeasure(Math.abs(polygonArea(points)), object.precision ?? 2, object.exactDisplay !== false).latex;
    const centroid = {
      x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
      y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
    };
    const vertexNames = polygon.pointIds
      .map((id) => context.scene.objects[id])
      .map((point) => (point?.type === "point" ? point.name ?? "" : ""))
      .join("");
    const subscript = polygon.name && !/\s/.test(polygon.name) ? polygon.name : vertexNames;
    const label = subscript ? `S_{${subscript}} = ${value}` : `S = ${value}`;
    const anchor = object.labelPosition === "above" ? "" : `[${labelPositionToTikzAnchor(object.labelPosition)}]`;

    context.scene.sections.measurements.push(`\\node${anchor} at ${formatPoint(centroid, 2)} {$${label}$};`);
  },
};
