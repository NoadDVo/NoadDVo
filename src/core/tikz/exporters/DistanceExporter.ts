import { formatMeasure } from "../../geometry/exactNumber";
import { distance, type DistanceObject } from "../../geometry";
import { labelPositionToTikzAnchor } from "../../geometry/labelPlacement";
import { getTikzPointReference } from "../TikzFormatter";
import type { TikzObjectExporter } from "../TikzTypes";

export const DistanceExporter: TikzObjectExporter<DistanceObject> = {
  objectType: "distance",
  exportObject: (object, context) => {
    let point1;
    let point2;
    let prefix = "";

    if (object.distanceKind === "segment" && object.segmentId) {
      const segment = context.scene.objects[object.segmentId];

      if (segment && segment.type === "segment") {
        point1 = context.scene.objects[segment.startPointId];
        point2 = context.scene.objects[segment.endPointId];
      }
    } else if (object.distanceKind === "two-points" && object.pointAId && object.pointBId) {
      point1 = context.scene.objects[object.pointAId];
      point2 = context.scene.objects[object.pointBId];
    }

    if (!point1 || point1.type !== "point" || !point2 || point2.type !== "point") {
      return;
    }

    if (point1.name && point2.name) {
      prefix = `${point1.name}${point2.name} = `;
    }

    const value = formatMeasure(distance(point1, point2), object.precision ?? 2, object.exactDisplay !== false).latex;
    const ref1 = getTikzPointReference(point1.id, context);
    const ref2 = getTikzPointReference(point2.id, context);
    // Math mode, a valid TikZ anchor keyword ("above left", not "above-left"), and
    // `sloped` so the measurement reads along the segment.
    const anchor = labelPositionToTikzAnchor(object.labelPosition);

    context.scene.sections.measurements.push(
      `\\path (${ref1}) -- (${ref2}) node[midway, sloped, ${anchor}] {$${prefix}${value}$};`,
    );
  },
};
