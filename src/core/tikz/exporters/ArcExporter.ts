import type { ArcObject } from "../../geometry";
import { getArcGeometry } from "../../geometry";
import { formatAngle, formatNumber, formatPoint, strokeOptions } from "../TikzFormatter";
import type { TikzObjectExporter } from "../TikzTypes";

export const ArcExporter: TikzObjectExporter<ArcObject> = {
  exportObject: (object, context) => {
    const geometry = getArcGeometry(object, context.scene.objects);

    if (!geometry) {
      context.warnings.push({
        code: "TIKZ_INVALID_ARC",
        message: "Arc could not be exported because its dependencies are unavailable or degenerate.",
        objectId: object.id,
      });
      return;
    }

    // Normalise to a start angle in [-180, 180) and a sweep of at most 360°,
    // so we never print things like `end angle=409.4`.
    let start = geometry.startAngleDegrees;
    while (start >= 180) start -= 360;
    while (start < -180) start += 360;

    let sweep = geometry.endAngleDegrees - geometry.startAngleDegrees;

    if (object.direction === "counterclockwise") {
      while (sweep <= 0) sweep += 360;
    } else {
      while (sweep >= 0) sweep -= 360;
    }

    while (sweep > 360) sweep -= 360;
    while (sweep < -360) sweep += 360;

    const precision = context.options.coordinatePrecision;
    const options = strokeOptions(object.style, context);
    const startPoint = context.scene.objects[(object as unknown as { startPointId?: string }).startPointId ?? ""];
    const startName = startPoint?.type === "point" ? context.nameRegistry.getPointName(startPoint.id) : null;
    const usesNamedStart =
      startName && startPoint?.type === "point" && Math.hypot(startPoint.x - geometry.startPoint.x, startPoint.y - geometry.startPoint.y) < 1e-6;
    const from = usesNamedStart ? `(${startName})` : formatPoint(geometry.startPoint, precision);

    context.scene.sections.shapes.push(
      `\\draw${options.length ? `[${options.join(", ")}]` : ""} ${from} arc[start angle=${formatAngle(start)}, end angle=${formatAngle(start + sweep)}, radius=${formatNumber(geometry.radius, precision)}];`,
    );
  },
  objectType: "arc",
};
