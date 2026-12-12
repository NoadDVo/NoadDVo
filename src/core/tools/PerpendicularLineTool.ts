import { 
  recomputeConstructedPoint, 
  type LineObject, 
  type PointObject,
  type SegmentObject,
  type RayObject
} from "../geometry";
import { BaseTool } from "./BaseTool";
import {
  createConstructionId,
  getHitLinearSource,
  getHitPoint,
} from "./ConstructionToolUtils";
import { createNamedDerivedPoint } from "./PointTool";
import type { ToolContext, ToolPointerEvent } from "./ToolContext";
import { renderPreviewPolyline } from "./ToolPreviewPrimitives";

function isPointOnLinearObject(anchorPoint: PointObject, obj: LineObject | RayObject | SegmentObject): boolean {
  if (anchorPoint.construction?.type === "point-on-object" && anchorPoint.construction.objectId === obj.id) return true;
  if (obj.dependencies.includes(anchorPoint.id)) return true;
  return false;
}

export class PerpendicularLineTool extends BaseTool {
  private anchorPoint = null as PointObject | null;

  constructor() {
    super({
      cursor: "crosshair",
      id: "perpendicular",
      name: "Đường vuông góc",
      shortcut: "N",
    });
  }

  pointerDown(event: ToolPointerEvent, context: ToolContext): void {
    if (event.button !== 0) {
      return;
    }

    if (!this.anchorPoint) {
      const point = getHitPoint(event, context);

      if (!point) {
        return;
      }

      this.anchorPoint = point;
      context.selectObject(point.id);

      return;
    }

    const sourceLine = getHitLinearSource(event, context);

    if (!sourceLine) {
      return;
    }

    this.createLine(this.anchorPoint, sourceLine as LineObject | RayObject | SegmentObject, context);
  }

  pointerMove(event: ToolPointerEvent, context: ToolContext): void {
    const hovered = this.anchorPoint
      ? getHitLinearSource(event, context)
      : getHitPoint(event, context);

    context.setHoveredObject(hovered?.id ?? null);
  }

  renderPreview(context: ToolContext) {
    if (!this.anchorPoint) {
      return null;
    }

    return renderPreviewPolyline({
      points: [this.anchorPoint, context.pointerWorld],
      viewport: context.viewport,
    });
  }

  cancel(_context: ToolContext): void {
    this.reset();
    this.transitionState("cancelled", "cancel");
    this.transitionState("waitingInput", "await-input");
  }

  deactivate(_context: ToolContext): void {
    this.reset();
    this.transitionState("cancelled", "cancel");
    this.resetState("reset");
  }

  /**
   * The perpendicular line through `anchorPoint` to `sourceLine` (a full line, drawn on both
   * sides), its foot H on the source line (unless the point is already on it) and the right-angle mark.
   */
  private createLine(anchorPoint: PointObject, sourceLine: LineObject | RayObject | SegmentObject, context: ToolContext): void {
    const directionConstruction = { lineId: sourceLine.id, pointId: anchorPoint.id, type: "perpendicular-line-point" as const };
    const directionPosition = recomputeConstructedPoint(directionConstruction, context.objects);
    const footConstruction = { lineId: sourceLine.id, pointId: anchorPoint.id, type: "line-projection-point" as const };
    const footPosition = recomputeConstructedPoint(footConstruction, context.objects);

    if (!directionPosition || !footPosition) {
      this.reset();
      this.transitionState("waitingInput", "await-input");
      return;
    }

    const onLine = isPointOnLinearObject(anchorPoint, sourceLine) || Math.hypot(footPosition.x - anchorPoint.x, footPosition.y - anchorPoint.y) < 1e-6;
    // Hidden helper fixing the direction; its own prefix so it never takes the next letter.
    const helper: PointObject = { ...createNamedDerivedPoint(directionPosition, context.objects, directionConstruction, { namePrefix: `vg${Date.now().toString(36)}`, visible: false }), visible: false };

    context.beginHistoryTransaction("construction", "Create perpendicular line");
    if (!context.addObject(helper)) {
      context.cancelHistoryTransaction();
      this.reset();
      return;
    }

    if (!onLine) {
      const foot = createNamedDerivedPoint(footPosition, context.objects, footConstruction);
      context.addObject(foot);
    }

    const now = Date.now();
    const line: LineObject = {
      createdAt: now,
      dependencies: [anchorPoint.id, helper.id, sourceLine.id],
      dependents: [],
      id: createConstructionId("perpendicular-line"),
      lineKind: "perpendicular",
      locked: false,
      pointAId: anchorPoint.id,
      pointBId: helper.id,
      sourceLineId: sourceLine.id,
      style: { ...anchorPoint.style, dash: "solid", fill: "transparent", fillOpacity: 0, stroke: "#0b0f14", strokeOpacity: 1, strokeWidth: 1.6 },
      type: "line",
      updatedAt: now,
      visible: true,
    } as LineObject;

    if (context.addObject(line)) {
      context.selectObject(line.id);
      context.commitHistoryTransaction();
      this.transitionState("completed", "complete");
    } else {
      context.cancelHistoryTransaction();
    }

    this.reset();
    this.transitionState("waitingInput", "await-input");
  }

  private reset(): void {
    this.anchorPoint = null;
  }
}

export const perpendicularLineTool = new PerpendicularLineTool();
