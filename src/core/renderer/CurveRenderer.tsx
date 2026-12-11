import { dashArray } from "./dashArray";
import type { ReactNode } from "react";

import { sampleFunctionGraph, sampleLocus, type Point } from "../geometry/curves";
import type { FunctionGraphObject, GeometryObject, LocusObject } from "../geometry/types";
import { worldToScreen } from "../geometry/viewport";
import type { GeometryRenderer, GeometryRendererContext } from "./RendererRegistry";

function renderPolylines(object: GeometryObject, polylines: readonly Point[][], context: GeometryRendererContext): ReactNode {
  const d = polylines
    .map((line) =>
      line
        .map((point, index) => {
          const screen = worldToScreen(point, context.viewport);
          return `${index === 0 ? "M" : "L"} ${screen.x.toFixed(2)} ${screen.y.toFixed(2)}`;
        })
        .join(" "),
    )
    .join(" ");
  const isSelected = context.selectedObjectIds?.includes(object.id) ?? false;

  return (
    <g data-object-id={object.id} data-object-type={object.type} key={object.id}>
      {isSelected ? <path d={d} fill="none" stroke="#7ddcff" strokeOpacity={0.42} strokeWidth={object.style.strokeWidth + 6} /> : null}
      <path
        d={d}
        fill="none"
        stroke={object.style.stroke}
        strokeDasharray={dashArray(object.style.dash)}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity={object.style.strokeOpacity}
        strokeWidth={object.style.strokeWidth}
      />
    </g>
  );
}

export const LocusRenderer: GeometryRenderer<LocusObject> = {
  objectType: "locus",
  render: (object, context) => renderPolylines(object, sampleLocus(object, context.objects), context),
};

export const FunctionGraphRenderer: GeometryRenderer<FunctionGraphObject> = {
  objectType: "function-graph",
  render: (object, context) => renderPolylines(object, sampleFunctionGraph(object), context),
};
