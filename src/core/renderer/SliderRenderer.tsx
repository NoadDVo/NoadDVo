import type { SliderObject } from "../geometry/types";
import { worldToScreen } from "../geometry/viewport";
import { HIT_RADIUS } from "../selection/HitTest";
import type { GeometryRenderer } from "./RendererRegistry";

export const SliderRenderer: GeometryRenderer<SliderObject> = {
  objectType: "slider",
  render: (object, context) => {
    const trackStart = worldToScreen({ x: object.x, y: object.y }, context.viewport);
    const trackEnd = { x: trackStart.x + object.widthPx, y: trackStart.y };
    
    // Guard against an empty range (min = max) from older files: no NaN positions.
    const range = object.max - object.min;
    const ratio = range > 0 ? Math.min(1, Math.max(0, (object.value - object.min) / range)) : 0;
    const knobX = trackStart.x + object.widthPx * ratio;
    
    // Sliders do not change color when selected/hovered to avoid UI confusion

    const strokeColor = object.style.stroke;
    const strokeWidth = object.style.strokeWidth;
    const knobRadius = HIT_RADIUS;

    return (
      <g data-object-id={object.id} data-object-type={object.type}>
        {/* Track line */}
        <line
          x1={trackStart.x}
          y1={trackStart.y}
          x2={trackEnd.x}
          y2={trackEnd.y}
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeOpacity={object.style.strokeOpacity}
          strokeLinecap="round"
        />
        {/* Knob */}
        <circle
          cx={knobX}
          cy={trackStart.y}
          r={knobRadius}
          fill="#ffffff"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
        />
        {/* Label */}
        {object.style.labelVisible && (
          <text
            x={trackStart.x}
            y={trackStart.y - 12}
            fill={strokeColor}
            fontSize={object.style.labelSize}
            fontFamily="sans-serif"
          >
            {object.variableName} = {object.value.toFixed(2)}
          </text>
        )}
      </g>
    );
  },
};
