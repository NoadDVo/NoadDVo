import type { EllipseObject } from "../../geometry/types";
import { getEllipseGeometry } from "../../geometry/conicGeometry";
import { strokeOptions, formatPatternFill, formatNumber } from "../TikzFormatter";
import type { TikzExportContext, TikzObjectExporter } from "../TikzTypes";

export const EllipseExporter: TikzObjectExporter<EllipseObject> = {
  objectType: "ellipse",
  exportObject: (object, context: TikzExportContext) => {
    const geometry = getEllipseGeometry(object, context.scene.objects);
    
    if (!geometry) {
      return;
    }

    const { center, rx, ry, angleDegrees } = geometry;
    const colorFor = (color: string) => context.colorRegistry.getColorName(color);

    const hasPattern = object.style.pattern && object.style.pattern.type !== "none";
    const precision = context.options.coordinatePrecision;
    const c = `(${formatNumber(center.x, precision)},${formatNumber(center.y, precision)})`;
    const angleText = formatNumber(angleDegrees, 1);
    // `ellipse[x radius, y radius, rotate]` keeps the rotation local to this path.
    const path = `${c} ellipse[x radius=${formatNumber(rx, precision)}, y radius=${formatNumber(ry, precision)}${angleText === "0" ? "" : `, rotate=${angleText}`}]`;

    if (object.style.fill !== "transparent" && object.style.fillOpacity > 0) {
      context.scene.sections.shapes.push(`\\fill[${context.options.preserveColors ? colorFor(object.style.fill) : "white"}, fill opacity=${formatNumber(object.style.fillOpacity, 2)}] ${path};`);
    }

    if (hasPattern) {
      const maxR = Math.max(rx, ry);
      const bb = {
        xMin: center.x - maxR,
        xMax: center.x + maxR,
        yMin: center.y - maxR,
        yMax: center.y + maxR,
      };
      const patternLines = formatPatternFill(
        path,
        object.style,
        context.options,
        colorFor,
        bb,
        context.libraries,
      );
      
      patternLines.forEach(line => {
        context.scene.sections.fills.push(line);
      });

      if (object.style.strokeOpacity > 0 && object.style.strokeWidth > 0) {
        const strokeStyle = { ...object.style, fill: "transparent", fillOpacity: 0 };
        const strokeText = strokeOptions(strokeStyle, context).join(", ");
        context.scene.sections.shapes.push(`\\draw${strokeText ? `[${strokeText}]` : ""} ${path};`);
      }
    } else {
      if (object.style.strokeOpacity > 0 && object.style.strokeWidth > 0) {
        const strokeStyle = { ...object.style, fill: "transparent", fillOpacity: 0 };
        const strokeText = strokeOptions(strokeStyle, context).join(", ");
        context.scene.sections.shapes.push(`\\draw${strokeText ? `[${strokeText}]` : ""} ${path};`);
      }
    }
  },
};
