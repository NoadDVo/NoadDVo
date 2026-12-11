import {
  getVectorArrowSize,
  getVectorArrowStyle,
  vectorArrowStyleToTikz,
  type VectorObject,
} from "../../geometry";
import {
  formatTikzOptions,
  strokeOptions,
  getTikzPointReference,
} from "../TikzFormatter";
import type { TikzObjectExporter } from "../TikzTypes";
import { exportPathLabel } from "../TikzPathLabel";

export const VectorExporter: TikzObjectExporter<VectorObject> = {
  exportObject: (object, context) => {
    const startName = getTikzPointReference(object.startPointId, context);
    const endName = getTikzPointReference(object.endPointId, context);

    if (!startName || !endName) {
      context.warnings.push({
        code: "TIKZ_INVALID_VECTOR",
        message: "Vector could not be exported because one or both endpoints are unavailable.",
        objectId: object.id,
      });
      return;
    }

    const arrow = vectorArrowStyleToTikz(
      getVectorArrowStyle(object),
      getVectorArrowSize(object),
    );
    if (arrow?.includes("{")) {
      context.libraries.add("arrows.meta");
    }

    const options = formatTikzOptions([
      ...(arrow ? [arrow] : []),
      ...strokeOptions(object.style, context),
    ]);

    context.scene.sections.shapes.push(
      `\\draw${options} (${startName}) -- (${endName});`,
    );

    exportPathLabel(object.pathLabel, object.startPointId, object.endPointId, context);
  },
  objectType: "vector",
};
