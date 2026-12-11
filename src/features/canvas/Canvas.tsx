import { useEffect, useRef } from "react";

import { useGeometryStore } from "../../app/store/geometryStore";
import { useViewportStore } from "../../app/store/viewportStore";
import { toolManager } from "../../core/tools/ToolManager";
import { ContextMenuOverlay } from "../context-menu/ContextMenuOverlay";
import { GridLayer } from "./grid";
import { useCanvasGestures } from "./interactions/GestureLayer";
import { HoverInfoLayer } from "./overlays/HoverInfoLayer";
import { PreviewLayer } from "./overlays";
import { SelectionLayer } from "./overlays/SelectionLayer";
import { TextCreationOverlay } from "./overlays/TextCreationOverlay";
import { GeometryLayer } from "./renderers";
import { AxisLayer } from "./svg";
import { SVGPatternDefs } from "./svg/SVGPatternDefs";

export function Canvas() {
  const containerRef = useRef<HTMLElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const viewport = useViewportStore((state) => state.viewport);
  const pointerWorld = useViewportStore((state) => state.pointerWorld);
  const showGrid = useViewportStore((state) => state.showGrid);
  const showAxes = useViewportStore((state) => state.showAxes);
  const canvasBackground = useViewportStore((state) => state.canvasBackground);
  const isPanning = useViewportStore((state) => state.isPanning);
  const isSpacePressed = useViewportStore((state) => state.isSpacePressed);
  const objects = useGeometryStore((state) => state.objects);
  const hoveredObjectId = useGeometryStore((state) => state.hoveredObjectId);
  const activeTool = useGeometryStore((state) => state.activeTool);
  const activeToolCursor = toolManager.getTool(activeTool).cursor;
  const hoveredObject = hoveredObjectId ? objects[hoveredObjectId] ?? null : null;
  const gestures = useCanvasGestures(svgRef);
  

  useEffect(() => {
    const element = svgRef.current;

    if (!element) {
      return undefined;
    }

    const updateCanvasSize = () => {
      const rect = element.getBoundingClientRect();

      useViewportStore
        .getState()
        .setCanvasSize(rect.width, rect.height);
    };
    const observer = new ResizeObserver(updateCanvasSize);

    observer.observe(element);
    updateCanvasSize();

    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <section
      className="relative min-h-0 overflow-hidden rounded-[28px] border border-arctic-border/20 bg-arctic-canvas shadow-[0_20px_60px_rgb(0_0_0/0.18)]"
      onContextMenu={(event) => event.preventDefault()}
      onPointerCancel={gestures.handlePointerUp}
      onPointerDown={gestures.handlePointerDown}
      onPointerLeave={gestures.handlePointerMove}
      onPointerMove={gestures.handlePointerMove}
      onPointerUp={gestures.handlePointerUp}
      onWheel={gestures.handleWheel}
      ref={containerRef}
      style={{
        cursor: isPanning ? "grabbing" : isSpacePressed ? "grab" : activeToolCursor,
        // The default background follows the theme; a colour chosen in Settings wins.
        backgroundColor: canvasBackground.toLowerCase() === "#f2f7fa" ? "rgb(var(--color-canvas))" : canvasBackground,
      }}
    >
      <svg
        aria-label="Geometry canvas"
        className="absolute inset-0 size-full touch-none select-none"
        ref={svgRef}
        role="img"
        viewBox={`0 0 ${viewport.width} ${viewport.height}`}
      >
        {showGrid && <GridLayer viewport={viewport} />}
        {showAxes && <AxisLayer viewport={viewport} />}
        <SVGPatternDefs objects={objects} />
        <GeometryLayer viewport={viewport} />
        <SelectionLayer />
        <PreviewLayer
          pointerWorld={pointerWorld}
          viewport={viewport}
        />
      </svg>

      <HoverInfoLayer
        hoveredObject={hoveredObject}
        objects={objects}
        pointerWorld={pointerWorld}
        viewport={viewport}
      />

      <ContextMenuOverlay />
      <TextCreationOverlay viewport={viewport} />
    </section>
  );
}
