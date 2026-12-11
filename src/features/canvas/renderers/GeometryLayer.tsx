import { Fragment, memo, useMemo } from "react";
import { buildConstructionSteps, objectIdsUpToStep } from "../../../core/geometry/constructionSteps";
import { useStepStore } from "../../steps/stepStore";
import { useUiStore } from "../../../app/store/uiStore";

import { useGeometryStore } from "../../../app/store/geometryStore";
import { geometryRendererRegistry } from "../../../core/renderer/RendererRegistry";
import type { Viewport } from "../../../core/geometry/viewport";

type GeometryLayerProps = {
  readonly viewport: Viewport;
};

const RENDER_ORDER = {
  image: 0,
  region: 5,
  polygon: 10,
  circle: 20,
  ellipse: 21,
  hyperbola: 22,
  polynomial: 23,
  locus: 24,
  "function-graph": 24,
  arc: 25,
  "elliptical-arc": 26,
  line: 30,
  ray: 40,
  segment: 50,
  vector: 60,
  angle: 65,
  point: 70,
  text: 80,
  distance: 90,
  area: 91,
  slider: 92,
} as const;

export const GeometryLayer = memo(function GeometryLayer({
  viewport,
}: GeometryLayerProps) {
  const objects = useGeometryStore((state) => state.objects);
  const selectedObjectIds = useGeometryStore((state) => state.selectedObjectIds);
  const hoveredObjectId = useGeometryStore((state) => state.hoveredObjectId);
  const appTheme = useUiStore((state) => state.appTheme);
  const stepLimit = useStepStore((state) => state.limit);
  const visibleIds = useMemo(
    () => (stepLimit === null ? null : objectIdsUpToStep(buildConstructionSteps(objects), stepLimit)),
    [objects, stepLimit],
  );
  const orderedObjects = Object.values(objects).filter((object) => !visibleIds || visibleIds.has(object.id)).sort(
    (a, b) => RENDER_ORDER[a.type] - RENDER_ORDER[b.type],
  );

  return (
    <g data-layer="geometry">
      {orderedObjects.map((object) => (
        <Fragment key={object.id}>
          {geometryRendererRegistry.renderObject(object, {
            objects,
            hoveredObjectId,
            selectedObjectIds,
            viewport,
            appTheme,
          })}
        </Fragment>
      ))}
    </g>
  );
});
