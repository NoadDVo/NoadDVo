import type { PointObject, RayObject } from "../../geometry";
import { strokeOptions } from "../TikzFormatter";
import { linearPathText } from "../TikzLinear";
import type { TikzExportContext, TikzObjectExporter } from "../TikzTypes";
import { exportPathLabel } from "../TikzPathLabel";

function getPoint(objectId: string, context: TikzExportContext): PointObject | null {
  const object = context.scene.objects[objectId];

  return object?.type === "point" ? object : null;
}

export const RayExporter: TikzObjectExporter<RayObject> = {
  exportObject: (object, context) => {
    const startPoint = getPoint(object.startPointId, context);
    const throughPoint = getPoint(object.throughPointId, context);

    if (!startPoint || !throughPoint) {
      context.warnings.push({
        code: "TIKZ_INVALID_RAY",
        message: "Ray could not be exported because one or both defining points are unavailable.",
        objectId: object.id,
      });
      return;
    }

    const path = linearPathText(
      context,
      startPoint,
      throughPoint,
      context.nameRegistry.getPointName(startPoint.id),
      context.nameRegistry.getPointName(throughPoint.id),
      true,
    );

    if (!path) {
      context.warnings.push({
        code: "TIKZ_INVALID_RAY",
        message: "Ray could not be exported because it is degenerate.",
        objectId: object.id,
      });
      return;
    }

    const options = strokeOptions(object.style, context);
    context.scene.sections.shapes.push(`\\draw${options.length ? `[${options.join(", ")}]` : ""} ${path};`);

    exportPathLabel(object.pathLabel, object.startPointId, object.throughPointId, context);
  },
  objectType: "ray",
};
