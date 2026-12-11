import { memo, useMemo } from "react";

import { useViewportStore } from "../../../app/store/viewportStore";
import type { Viewport } from "../../../core/geometry/viewport";
import { createGridLines } from "./gridMath";

type GridLayerProps = {
  readonly viewport: Viewport;
};

export const GridLayer = memo(function GridLayer({ viewport }: GridLayerProps) {
  const adaptiveGrid = useViewportStore((state) => state.adaptiveGrid);
  const gridColor = useViewportStore((state) => state.gridColor);
  const gridSize = useViewportStore((state) => state.gridSize);
  const strength = useViewportStore((state) => state.gridStrength);
  const majorGrid = useViewportStore((state) => state.majorGrid);
  const minorGrid = useViewportStore((state) => state.minorGrid);

  const lines = useMemo(
    () => createGridLines(viewport, { adaptiveGrid, gridSize, majorGrid, minorGrid }),
    [adaptiveGrid, gridSize, majorGrid, minorGrid, viewport],
  );

  return (
    <g data-layer="grid" shapeRendering="crispEdges">
      {lines.map((line) => (
        <line
          key={line.id}
          stroke={gridColor.toLowerCase() === "#0f172a" ? "rgb(var(--color-canvas-grid))" : gridColor}
          strokeOpacity={gridOpacity(line.major, strength)}
          strokeWidth={gridWidth(line.major, strength)}
          x1={line.x1}
          x2={line.x2}
          y1={line.y1}
          y2={line.y2}
        />
      ))}
    </g>
  );
});

/** 1 = the normal light grid; higher values for projectors and TVs. */
export function gridOpacity(major: boolean, strength: number): number {
  return major ? Math.min(0.85, 0.2 * strength) : Math.min(0.5, 0.08 * strength);
}

export function gridWidth(major: boolean, strength: number): number {
  const extra = Math.max(0, strength - 1);
  return major ? 1 + extra * 0.35 : 0.75 + extra * 0.2;
}
