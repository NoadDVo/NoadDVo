import { angleRadians, isRightAngle, type AngleObject, type PointObject } from "../../geometry";
import { fillColorFor } from "../TikzFormatter";
import { emitAngleArcs, emitRightAngle } from "../TikzMarks";
import type { TikzExportContext, TikzObjectExporter } from "../TikzTypes";

const greekLabelMap: Record<string, string> = {
  "α": "\\alpha",
  "β": "\\beta",
  "γ": "\\gamma",
  "δ": "\\delta",
  "θ": "\\theta",
  "φ": "\\varphi",
};

function getPoint(objectId: string, context: TikzExportContext): PointObject | null {
  const object = context.scene.objects[objectId];

  return object?.type === "point" ? object : null;
}

/**
 * Angle label in math mode (the caller wraps it in $...$):
 *   name only  -> \alpha
 *   measure    -> 60^\circ
 *   both       -> \alpha = 60^\circ
 * (The old output `\text{60^\circ}` does not compile: `^` is illegal in text mode.)
 */
export function formatAngleLabel(label: string | undefined, degrees: number, showMeasure: boolean): string | null {
  const measure = `${degrees}^\\circ`;
  const trimmed = label?.trim();

  if (!trimmed) {
    return showMeasure ? measure : null;
  }

  const name = greekLabelMap[trimmed] ?? trimmed;

  return showMeasure ? `${name} = ${measure}` : name;
}

export const AngleExporter: TikzObjectExporter<AngleObject> = {
  exportObject: (object, context) => {
    const pointA = getPoint(object.pointAId, context);
    const vertex = getPoint(object.vertexPointId, context);
    const pointC = getPoint(object.pointCId, context);
    const named =
      context.nameRegistry.getPointName(object.pointAId) &&
      context.nameRegistry.getPointName(object.vertexPointId) &&
      context.nameRegistry.getPointName(object.pointCId);

    if (!pointA || !vertex || !pointC || !named) {
      context.warnings.push({
        code: "TIKZ_INVALID_ANGLE",
        message: "Angle could not be exported because one or more defining points are unavailable.",
        objectId: object.id,
      });
      return;
    }

    const isRight = object.showRightAngleMarker || isRightAngle(pointA, vertex, pointC);
    // An angle marked as right is 90° even when drawn in a projection (3D solids):
    // never print the projected size (45°, 135°…) next to its square.
    const degrees = object.showRightAngleMarker ? 90 : Math.round((angleRadians(pointA, vertex, pointC) * 180) / Math.PI);
    const label = object.style.labelVisible ? formatAngleLabel(object.label ?? object.name, degrees, object.showLabel ?? true) : null;
    const fillVisible = context.options.preserveStyle && object.style.fill !== "transparent" && object.style.fillOpacity > 0;

    if (isRight) {
      // A right angle is marked by its square only; a name (not "90°") is added as a label.
      emitRightAngle(context, object.pointAId, object.vertexPointId, object.pointCId, object.style.stroke);

      if (label && label !== "90^\\circ") {
        emitAngleArcs(context, object.pointAId, object.vertexPointId, object.pointCId, {
          drawArc: false,
          label: label.replace(/\s*=\s*90\^\\circ$/, ""),
          radiusMm: Math.max(2, object.radius * 10),
        });
      }
      return;
    }

    emitAngleArcs(context, object.pointAId, object.vertexPointId, object.pointCId, {
      arcs: object.arcCount ?? 1,
      color: object.style.stroke,
      fill: fillVisible ? fillColorFor(object.style, context) : null,
      fillOpacity: object.style.fillOpacity,
      label,
      radiusMm: Math.max(2, object.radius * 10),
    });
  },
  objectType: "angle",
};
