import type { PathLabel } from "../geometry/types";
import { formatNumber, getTikzPointReference } from "./TikzFormatter";
import type { TikzExportContext } from "./TikzTypes";

/**
 * Text on a line, in plain TikZ:
 *   \path (A) -- (B) node[midway, above, sloped] {$a$};
 * `sloped` turns the text with the line (and keeps it upright).
 */
export function exportPathLabel(
  label: PathLabel | undefined,
  fromId: string,
  toId: string,
  context: TikzExportContext,
): void {
  const text = label?.text.trim();

  if (!label || !text) {
    return;
  }

  const from = getTikzPointReference(fromId, context);
  const to = getTikzPointReference(toId, context);

  if (!from || !to) {
    return;
  }

  const pos = Math.abs(label.pos - 0.5) < 1e-9 ? "midway" : `pos=${formatNumber(label.pos, 2)}`;
  const options = [pos, ...(label.side === "on" ? ["fill=white", "inner sep=1pt"] : [label.side]), ...(label.sloped ? ["sloped"] : [])];

  context.scene.sections.labels.push(`\\path (${from}) -- (${to}) node[${options.join(", ")}] {${pathLabelTex(text)}};`);
}

/**
 * Math by default ($a$, $2\sqrt{3}$, $d_1$); text with Vietnamese letters or
 * several words stays text; anything with $ is passed through as written.
 */
export function pathLabelTex(text: string): string {
  if (text.includes("$")) {
    return text;
  }

  const isProse = /[À-ỹđĐ]/.test(text) || /[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(text);

  if (isProse) {
    return text;
  }

  const math = text
    .replace(/√\(([^)]*)\)/g, "\\sqrt{$1}")
    .replace(/√(\d+|[A-Za-z])/g, "\\sqrt{$1}")
    .replace(/°/g, "^\\circ")
    .replace(/π/g, "\\pi ")
    .replace(/α/g, "\\alpha ")
    .replace(/β/g, "\\beta ")
    .replace(/⊥/g, "\\perp ")
    .replace(/∥/g, "\\parallel ");

  return `$${math}$`;
}
