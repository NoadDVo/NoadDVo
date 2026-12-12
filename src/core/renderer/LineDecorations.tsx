import type { ArrowTip, GeometryStyle, PathLabel } from "../geometry/types";

type Screen = { readonly x: number; readonly y: number };

/** Arrow tip drawn at `tip`, pointing away from `from` (screen coordinates). */
function Tip({ kind, tip: tipAt, from, style }: { readonly kind: ArrowTip; readonly tip: Screen; readonly from: Screen; readonly style: GeometryStyle }) {
  let tip = tipAt;
  const length = Math.hypot(tip.x - from.x, tip.y - from.y);

  if (kind === "none" || length < 1e-6) return null;

  const ux = (tip.x - from.x) / length;
  const uy = (tip.y - from.y) / length;
  const size = 7 + style.strokeWidth * 1.6;
  // Stop just outside the point marker so the tip stays visible.
  const back = Math.min(length / 3, 4.5);
  tip = { x: tip.x - ux * back, y: tip.y - uy * back };
  const at = (back: number, side: number) => `${tip.x - ux * back - uy * side},${tip.y - uy * back + ux * side}`;
  const common = { fill: style.stroke, fillOpacity: style.strokeOpacity, stroke: style.stroke, strokeOpacity: style.strokeOpacity };

  switch (kind) {
    case "stealth":
      return <polygon {...common} points={`${tip.x},${tip.y} ${at(size, size * 0.45)} ${at(size * 0.65, 0)} ${at(size, -size * 0.45)}`} strokeLinejoin="round" strokeWidth={1} />;
    case "latex":
      return <polygon {...common} points={`${tip.x},${tip.y} ${at(size, size * 0.4)} ${at(size, -size * 0.4)}`} strokeLinejoin="round" strokeWidth={1} />;
    case "triangle":
      return <polygon {...common} points={`${tip.x},${tip.y} ${at(size * 0.9, size * 0.5)} ${at(size * 0.9, -size * 0.5)}`} strokeWidth={1} />;
    case "bar":
      return <line stroke={style.stroke} strokeOpacity={style.strokeOpacity} strokeWidth={style.strokeWidth} x1={tip.x - uy * size * 0.6} x2={tip.x + uy * size * 0.6} y1={tip.y + ux * size * 0.6} y2={tip.y - ux * size * 0.6} />;
    case "circle":
      return <circle {...common} cx={tip.x - ux * size * 0.35} cy={tip.y - uy * size * 0.35} r={size * 0.35} />;
    default:
      return null;
  }
}

/** Arrow tips at the two ends of a drawn segment (the ends as drawn on screen). */
export function ArrowTips({ start, end, style }: { readonly start: Screen; readonly end: Screen; readonly style: GeometryStyle }) {
  return (
    <>
      {style.arrowStart && style.arrowStart !== "none" ? <Tip from={end} kind={style.arrowStart} style={style} tip={start} /> : null}
      {style.arrowEnd && style.arrowEnd !== "none" ? <Tip from={start} kind={style.arrowEnd} style={style} tip={end} /> : null}
    </>
  );
}

/**
 * Text along a line, like TikZ `node[pos, above, sloped]`: at `pos` between
 * a and b, offset to one side, turned with the line (and kept upright).
 */
export function PathLabelText({ label, a, b, color }: { readonly label: PathLabel | undefined; readonly a: Screen; readonly b: Screen; readonly color: string }) {
  const text = label?.text.trim();

  if (!label || !text) return null;

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);

  if (length < 1e-6) return null;

  let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angle > 90) angle -= 180;
  if (angle < -90) angle += 180;

  // "above" = the side of larger y in the figure = smaller screen y after keeping text upright.
  const rad = (angle * Math.PI) / 180;
  const normal = { x: Math.sin(rad), y: -Math.cos(rad) };
  const offset = label.side === "on" ? 0 : label.side === "above" ? 11 : -11;
  const x = a.x + dx * label.pos + (label.sloped ? normal.x : 0) * offset;
  const y = a.y + dy * label.pos + (label.sloped ? normal.y * offset : -offset);
  const display = texToDisplay(text);

  return (
    <text
      dominantBaseline="middle"
      fill={color}
      fontFamily="'Latin Modern Math', 'STIX Two Math', 'Times New Roman', serif"
      fontSize={14}
      fontStyle={/^\$|^[A-Za-z0-9 ]+$/.test(text) && !/[À-ỹ]/.test(text) ? "italic" : "normal"}
      paintOrder="stroke"
      stroke={label.side === "on" ? "#fff" : "none"}
      strokeWidth={label.side === "on" ? 5 : 0}
      textAnchor="middle"
      transform={label.sloped ? `rotate(${angle} ${x} ${y})` : undefined}
      x={x}
      y={y}
    >
      {radicalSpans(display)}
    </text>
  );
}

/** "2√3" → 2, √, and 3 with a bar over it, so the radical reads like print. */
function radicalSpans(text: string) {
  const parts = text.split(/(√\(?[0-9A-Za-z.]+\)?)/).filter(Boolean);

  return parts.map((part, index) =>
    part.startsWith("√") ? (
      <tspan key={index}>
        <tspan fontStyle="normal">√</tspan>
        <tspan textDecoration="overline">{part.slice(1).replace(/^\((.*)\)$/, "$1")}</tspan>
      </tspan>
    ) : (
      <tspan key={index}>{part}</tspan>
    ),
  );
}

const MACROS: Readonly<Record<string, string>> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", varepsilon: "ε", theta: "θ", lambda: "λ", mu: "μ", pi: "π", varphi: "φ", omega: "ω",
  Delta: "Δ", Gamma: "Γ", Omega: "Ω", perp: "⊥", parallel: "∥", circ: "°",
};
const SUBSCRIPT = "₀₁₂₃₄₅₆₇₈₉";

/** LaTeX typed in a line label ($\vec{a}$, $d_1$, \alpha, \sqrt{3}) shown as plain Unicode on the canvas. */
export function texToDisplay(text: string): string {
  return text
    .replace(/\$/g, "")
    .replace(/\\(?:vec|overrightarrow)\{([^}]*)\}/g, (_, body: string) => `${body}\u20d7`)
    .replace(/\\sqrt\{([^}]*)\}/g, "√$1")
    .replace(/\^\\circ/g, "°")
    .replace(/_\{?(\d+)\}?/g, (_, digits: string) => [...digits].map((d) => SUBSCRIPT[Number(d)]).join(""))
    .replace(/\\([A-Za-z]+)\s?/g, (match, name: string) => MACROS[name] ?? match);
}
