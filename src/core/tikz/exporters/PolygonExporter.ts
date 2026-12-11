import type { PointObject, PolygonObject } from "../../geometry";
import { coveredEdgeKey, fillColorFor, formatNumber, formatPatternFill, getTikzPointReference, strokeOptions } from "../TikzFormatter";
import type { TikzObjectExporter } from "../TikzTypes";

function hasVisibleFill(object: PolygonObject): boolean {
  return object.style.fill !== "transparent" && object.style.fillOpacity > 0;
}

function hasVisibleStroke(object: PolygonObject): boolean {
  return object.style.strokeOpacity > 0 && object.style.strokeWidth > 0;
}

export const PolygonExporter: TikzObjectExporter<PolygonObject> = {
  exportObject: (object, context) => {
    const refs = object.pointIds.map((pointId) => getTikzPointReference(pointId, context));
    const names = refs.filter((name): name is string => Boolean(name));

    if (names.length < 3) {
      context.warnings.push({
        code: "TIKZ_INVALID_POLYGON",
        message: "Polygon could not be exported because fewer than three boundary points are available.",
        objectId: object.id,
      });
      return;
    }

    const path = `${names.map((name) => `(${name})`).join(" -- ")} -- cycle`;
    const colorFor = (color: string) => context.colorRegistry.getColorName(color);
    const fillVisible = context.options.preserveStyle && hasVisibleFill(object);
    const strokeVisible = hasVisibleStroke(object);
    const stroke = strokeVisible ? strokeOptions(object.style, context) : [];
    const points = object.pointIds
      .map((id) => context.scene.objects[id])
      .filter((point): point is PointObject => point?.type === "point");

    if (points.length > 0) {
      context.scene.sections.fills.push(
        ...formatPatternFill(
          path,
          object.style,
          context.options,
          colorFor,
          {
            xMax: Math.max(...points.map((point) => point.x)),
            xMin: Math.min(...points.map((point) => point.x)),
            yMax: Math.max(...points.map((point) => point.y)),
            yMin: Math.min(...points.map((point) => point.y)),
          },
          context.libraries,
        ),
      );
    }

    if (fillVisible) {
      const fill = [`fill=${fillColorFor(object.style, context)}`];

      if (object.style.fillOpacity < 0.9) {
        fill.push(`fill opacity=${formatNumber(object.style.fillOpacity, 2)}`);
      }

      const command = strokeVisible ? "\\filldraw" : "\\fill";
      context.scene.sections.fills.push(`${command}[${[...stroke, ...fill].join(", ")}] ${path};`);
      return;
    }

    if (!strokeVisible) {
      return;
    }

    // Outline: a closed path (proper corner joins). Its sides are recorded so a
    // segment drawn on the same side with the same style is not emitted again.
    const style = stroke.join(", ");
    const ids = object.pointIds.map((id) => context.nameRegistry.getPointName(id));

    ids.forEach((name, index) => {
      const next = ids[(index + 1) % ids.length];

      if (name && next) {
        context.coveredEdges.add(coveredEdgeKey(style, name, next));
      }
    });

    context.scene.sections.shapes.push(`\\draw${style ? `[${style}]` : ""} ${path};`);
  },
  objectType: "polygon",
};
