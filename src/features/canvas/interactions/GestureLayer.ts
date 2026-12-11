import { useCallback, useEffect, useRef, type PointerEvent, type RefObject, type WheelEvent } from "react";

import { useGeometryStore } from "../../../app/store/geometryStore";
import { useViewportStore } from "../../../app/store/viewportStore";
import { contextMenuManager } from "../../../core/context";
import { screenToWorld } from "../../../core/geometry/viewport";
import { keyboardEventRouter } from "../../../core/keyboard";
import { hitTest } from "../../../core/selection/HitTest";
import { toolManager } from "../../../core/tools/ToolManager";
import { getLocalPoint, getToolPointerEvent } from "./PointerLayer";

type ScreenPoint = { readonly x: number; readonly y: number };

/** A touch that starts a tool action waits this long, in case a second finger follows (pinch / pan). */
const TOUCH_DECIDE_MS = 90;

export function useCanvasGestures(interactionSurfaceRef: RefObject<SVGSVGElement | null>) {
  // Touch state: fingers on the canvas, the pinch in progress and a held-back first touch.
  const touches = useRef(new Map<number, ScreenPoint>());
  const pinch = useRef<{ distance: number } | null>(null);
  const pendingTouch = useRef<{ event: ReturnType<typeof getToolPointerEvent>; timer: number } | null>(null);
  const toolTouchId = useRef<number | null>(null);

  const flushPendingTouch = useCallback(() => {
    const pending = pendingTouch.current;

    if (!pending) {
      return;
    }

    window.clearTimeout(pending.timer);
    pendingTouch.current = null;
    toolManager.pointerDown(pending.event);
  }, []);

  useEffect(() => {
    keyboardEventRouter.attach(window);

    return () => {
      keyboardEventRouter.detach();
    };
  }, []);

  const handlePointerMove = useCallback((event: PointerEvent<HTMLElement>) => {
    const element = interactionSurfaceRef.current;

    if (!element) {
      return;
    }

    const point = getLocalPoint(event, element);
    const store = useViewportStore.getState();

    if (event.pointerType === "touch" && touches.current.has(event.pointerId)) {
      touches.current.set(event.pointerId, point);

      if (pinch.current && touches.current.size >= 2) {
        const [a, b] = [...touches.current.values()];
        const mid = { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 };
        const distance = Math.hypot(a!.x - b!.x, a!.y - b!.y);

        if (pinch.current.distance > 0 && distance > 0) {
          store.zoomAt(mid, distance / pinch.current.distance);
        }

        pinch.current.distance = distance;
        store.panTo(mid);
        return;
      }

      if (pinch.current) {
        return;
      }

      if (pendingTouch.current && toolTouchId.current === event.pointerId) {
        flushPendingTouch();
      }
    }

    store.setPointerScreen(point);
    store.panTo(point);

    if (!store.isPanning) {
      toolManager.pointerMove(getToolPointerEvent(event, element));
    }
  }, [flushPendingTouch, interactionSurfaceRef]);

  const handlePointerDown = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const element = interactionSurfaceRef.current;

      if (!element) {
        return;
      }

      const isMiddleMouse = event.button === 1;
      const isPanTool = toolManager.getActiveTool().id === "pan";
      const isSpaceDrag = (useViewportStore.getState().isSpacePressed || isPanTool) && event.button === 0;

      if (event.button === 2) {
        event.preventDefault();
        openContextMenu(event, element);

        return;
      }

      if (event.pointerType === "touch") {
        const point = getLocalPoint(event, element);

        touches.current.set(event.pointerId, point);
        element.setPointerCapture(event.pointerId);

        if (touches.current.size >= 2) {
          // Second finger: this is a pinch / two-finger pan, not a tool action.
          if (pendingTouch.current) {
            window.clearTimeout(pendingTouch.current.timer);
            pendingTouch.current = null;
          } else if (toolTouchId.current !== null) {
            toolManager.cancel();
          }

          toolTouchId.current = null;
          const [a, b] = [...touches.current.values()];
          pinch.current = { distance: Math.hypot(a!.x - b!.x, a!.y - b!.y) };
          useViewportStore.getState().startPan({ x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 });
          return;
        }

        if (!isSpaceDrag) {
          contextMenuManager.close();
          useViewportStore.getState().setPointerScreen(point);
          toolTouchId.current = event.pointerId;
          pendingTouch.current = {
            event: getToolPointerEvent(event, element),
            timer: window.setTimeout(flushPendingTouch, TOUCH_DECIDE_MS),
          };
          return;
        }
      }

      if (!isMiddleMouse && !isSpaceDrag) {
        contextMenuManager.close();
        element.setPointerCapture(event.pointerId);
        toolManager.pointerDown(getToolPointerEvent(event, element));

        return;
      }

      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      useViewportStore.getState().startPan(getLocalPoint(event, element));
    },
    [flushPendingTouch, interactionSurfaceRef],
  );

  const handlePointerUp = useCallback((event: PointerEvent<HTMLElement>) => {
    const element = interactionSurfaceRef.current;

    if (element?.hasPointerCapture(event.pointerId)) {
      element.releasePointerCapture(event.pointerId);
    }

    if (event.pointerType === "touch" && touches.current.has(event.pointerId)) {
      touches.current.delete(event.pointerId);

      if (pinch.current) {
        // Wait until every finger is lifted before tools see touches again.
        if (touches.current.size === 0) {
          pinch.current = null;
          useViewportStore.getState().endPan();
        }
        return;
      }

      if (toolTouchId.current !== event.pointerId) {
        return;
      }

      flushPendingTouch();
      toolTouchId.current = null;
    }

    const store = useViewportStore.getState();
    const wasPanning = store.isPanning;

    store.endPan();

    if (element && !wasPanning) {
      toolManager.pointerUp(getToolPointerEvent(event, element));
    }
  }, [flushPendingTouch, interactionSurfaceRef]);

  const handleWheel = useCallback((event: WheelEvent<HTMLElement>) => {
    const element = interactionSurfaceRef.current;

    if (!element) {
      return;
    }

    event.preventDefault();

    // Trackpad pinch arrives as ctrl+wheel with small deltas: zoom smoothly.
    const zoomFactor = event.ctrlKey
      ? Math.exp(-event.deltaY * 0.01)
      : event.deltaY < 0 ? 1.08 : 1 / 1.08;
    useViewportStore
      .getState()
      .zoomAt(getLocalPoint(event, element), zoomFactor);
  }, [interactionSurfaceRef]);

  return {
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleWheel,
  };
}

function openContextMenu(event: PointerEvent<HTMLElement>, element: Element): void {
  const screenPoint = getLocalPoint(event, element);
  const viewportState = useViewportStore.getState();
  const geometryState = useGeometryStore.getState();
  const worldPoint = screenToWorld(screenPoint, viewportState.viewport);
  const hit = hitTest(
    screenPoint,
    worldPoint,
    geometryState.objects,
    viewportState.viewport,
  );

  contextMenuManager.open({
    bounds: {
      height: window.innerHeight,
      width: window.innerWidth,
    },
    position: { x: event.clientX, y: event.clientY },
    target: hit
      ? {
          kind: "object",
          objectId: hit.objectId,
          objectType: hit.object.type,
          screenPoint,
          worldPoint,
        }
      : {
          kind: "canvas",
          screenPoint,
          worldPoint,
        },
  });
}
