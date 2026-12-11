import type { HyperbolaObject } from "../../geometry/types";
import { getHyperbolaGeometry } from "../../geometry/conicGeometry";
import { formatNumber, strokeOptions } from "../TikzFormatter";
import type { TikzExportContext, TikzObjectExporter } from "../TikzTypes";

export const HyperbolaExporter: TikzObjectExporter<HyperbolaObject> = {
  objectType: "hyperbola",
  exportObject: (object, context: TikzExportContext) => {
    const geometry = getHyperbolaGeometry(object, context.scene.objects);
    
    if (!geometry) {
      return;
    }

    const { center, a, b, angleDegrees, tRange } = geometry;
    const styleOptions = strokeOptions(object.style, context).join(", ");
    
    const f = (value: number) => formatNumber(value, 3);
    const rotation = formatNumber(angleDegrees, 1);
    const options = [styleOptions, `shift={(${f(center.x)},${f(center.y)})}`, ...(rotation === "0" ? [] : [`rotate=${rotation}`]), `domain=-${f(tRange)}:${f(tRange)}`, "samples=60", "variable=\\t"]
      .filter(Boolean)
      .join(", ");

    // Both branches of x^2/a^2 - y^2/b^2 = 1, parametrised by (±a cosh t, b sinh t).
    context.scene.sections.shapes.push(`\\draw[${options}] plot ({${f(a)}*cosh(\\t)}, {${f(b)}*sinh(\\t)});`);
    context.scene.sections.shapes.push(`\\draw[${options}] plot ({-${f(a)}*cosh(\\t)}, {${f(b)}*sinh(\\t)});`);
  },
};
