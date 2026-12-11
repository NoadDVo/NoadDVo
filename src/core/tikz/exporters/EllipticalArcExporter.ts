import type { EllipticalArcObject } from "../../geometry";
import { getEllipticalArcGeometry } from "../../geometry";
import {
  formatNumber,
  strokeOptions,
} from "../TikzFormatter";
import type { TikzObjectExporter } from "../TikzTypes";

export const EllipticalArcExporter: TikzObjectExporter<EllipticalArcObject> = {
  exportObject: (object, context) => {
    const geometry = getEllipticalArcGeometry(object, context.scene.objects);

    if (!geometry) {
      context.warnings.push({
        code: "TIKZ_INVALID_ELLIPTICAL_ARC",
        message: "Elliptical Arc could not be exported because its dependencies are unavailable or degenerate.",
        objectId: object.id,
      });
      return;
    }

    const phiDegrees = (geometry.phi * 180) / Math.PI;
    const thetaEndDegrees = (geometry.thetaEnd * 180) / Math.PI;

    const centerX = formatNumber(geometry.center.x, context.options.coordinatePrecision);
    const centerY = formatNumber(geometry.center.y, context.options.coordinatePrecision);
    const rx = formatNumber(geometry.rx, context.options.coordinatePrecision);
    const ry = formatNumber(geometry.ry, context.options.coordinatePrecision);
    const phiStr = formatNumber(phiDegrees, 1);
    const thetaEndStr = formatNumber(thetaEndDegrees, 1);

    const styleOptions = strokeOptions(object.style, context).join(", ");

    const transform = [`shift={(${centerX},${centerY})}`, ...(phiStr === "0" ? [] : [`rotate=${phiStr}`])];
    const options = `[${[styleOptions, ...transform].filter(Boolean).join(", ")}]`;

    // Radii are unitless (scale with the picture), unlike the old `x radius=2cm`.
    context.scene.sections.shapes.push(
      `\\draw${options} (${rx},0) arc[start angle=0, end angle=${thetaEndStr}, x radius=${rx}, y radius=${ry}];`,
    );
  },
  objectType: "elliptical-arc",
};
