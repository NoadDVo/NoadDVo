import type { CircleObject } from "../../geometry";
import { EPSILON, getCircleGeometry } from "../../geometry";
import {
  fillColorFor,
  formatNumber,
  formatPatternFill,
  formatPoint,
  getTikzPointReference,
  strokeOptions,
} from "../TikzFormatter";
import type { TikzObjectExporter } from "../TikzTypes";

function hasVisibleStroke(object: CircleObject): boolean {
  return object.style.strokeOpacity > 0 && object.style.strokeWidth > 0;
}

export const CircleExporter: TikzObjectExporter<CircleObject> = {
  exportObject: (object, context) => {
    const geometry = getCircleGeometry(object, context.scene.objects);

    if (!geometry || geometry.radius <= EPSILON) {
      context.warnings.push({
        code: "TIKZ_INVALID_CIRCLE",
        message: "Circle could not be exported because its radius is zero or dependencies are unavailable.",
        objectId: object.id,
      });
      return;
    }

    const precision = context.options.coordinatePrecision;
    const centerId = object.circleKind === "three-points" ? null : object.centerPointId;
    const centerName = centerId ? getTikzPointReference(centerId, context) : null;
    const named = centerId && centerName && context.nameRegistry.getPointName(centerId);
    const center = named ? `(${centerName})` : formatPoint(geometry.center, precision);
    const path = `${center} circle (${formatNumber(geometry.radius, precision)})`;
    const colorFor = (color: string) => context.colorRegistry.getColorName(color);
    const fillVisible = context.options.preserveStyle && object.style.fill !== "transparent" && object.style.fillOpacity > 0;
    const stroke = hasVisibleStroke(object) ? strokeOptions(object.style, context) : null;

    const patternLines = formatPatternFill(
      path,
      object.style,
      context.options,
      colorFor,
      {
        xMax: geometry.center.x + geometry.radius,
        xMin: geometry.center.x - geometry.radius,
        yMax: geometry.center.y + geometry.radius,
        yMin: geometry.center.y - geometry.radius,
      },
      context.libraries,
    );
    context.scene.sections.fills.push(...patternLines);

    if (fillVisible) {
      const fillOptions = [`fill=${fillColorFor(object.style, context)}`];

      if (object.style.fillOpacity < 0.9) {
        fillOptions.push(`fill opacity=${formatNumber(object.style.fillOpacity, 2)}`);
      }

      if (stroke) {
        context.scene.sections.fills.push(`\\filldraw[${[...stroke, ...fillOptions].join(", ")}] ${path};`);
        return;
      }

      context.scene.sections.fills.push(`\\fill[${fillOptions.join(", ")}] ${path};`);
      return;
    }

    if (stroke) {
      context.scene.sections.shapes.push(`\\draw${stroke.length ? `[${stroke.join(", ")}]` : ""} ${path};`);
    }
  },
  objectType: "circle",
};
