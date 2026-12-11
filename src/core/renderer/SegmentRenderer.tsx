import { ArrowTips, PathLabelText } from "./LineDecorations";
import type { SegmentObject } from "../geometry";
import type { GeometryRenderer } from "./RendererRegistry";
import { getRendererPoint, renderSegmentLike } from "./SegmentLikeRenderer";
import { ConstructionSymbols, TickMarksSymbol } from "./ConstructionSymbols";
import { worldToScreen } from "../geometry/viewport";

export const SegmentRenderer: GeometryRenderer<SegmentObject> = {
  objectType: "segment",
  render: (object, context) => {
    const start = getRendererPoint(object.startPointId, context);
    const end = getRendererPoint(object.endPointId, context);

    if (!start || !end) return null;

    return (
      <g>
        {renderSegmentLike({ context, end, object, start })}
        <ConstructionSymbols line={object as any} viewport={context.viewport} objects={context.objects} stroke={object.style.stroke} />
        {object.equalMark ? renderEqualMark(object, start, end, context) : null}
        <ArrowTips end={worldToScreen(end, context.viewport)} start={worldToScreen(start, context.viewport)} style={object.style} />
        <PathLabelText a={worldToScreen(start, context.viewport)} b={worldToScreen(end, context.viewport)} color={object.style.stroke} label={object.pathLabel} />
      </g>
    );
  },
};

/** User-chosen equality ticks at the middle of the segment. */
function renderEqualMark(
  object: SegmentObject,
  start: { readonly x: number; readonly y: number },
  end: { readonly x: number; readonly y: number },
  context: Parameters<GeometryRenderer<SegmentObject>["render"]>[1],
) {
  const a = worldToScreen(start, context.viewport);
  const b = worldToScreen(end, context.viewport);
  const length = Math.hypot(b.x - a.x, b.y - a.y);

  if (length < 1e-6) {
    return null;
  }

  const dir = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };

  return (
    <TickMarksSymbol
      center={{ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }}
      color={object.style.stroke}
      count={Math.max(1, Math.min(3, object.equalMark ?? 1))}
      dir={dir}
      perp={{ x: -dir.y, y: dir.x }}
      size={5}
    />
  );
}
