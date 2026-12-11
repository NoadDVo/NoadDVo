import {
  getTextAlignment,
  getTextAttachment,
  getTextFontSize,
  getTextOpacity,
  getTextPosition,
  getTextRotation,
  type TextObject,
} from "../../geometry";
import {
  formatNumber,
  formatPoint,
  formatTikzOptions,
} from "../TikzFormatter";
import type { TikzObjectExporter } from "../TikzTypes";

function escapePlainText(content: string): string {
  return content
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/([%&#_$])/g, "\\$1")
    .replace(/\{/g, "\\{")
    .replace(/\}/g, "\\}");
}

function textContentForTikz(object: TextObject): string {
  if (object.textMode === "plain") {
    return escapePlainText(object.content);
  }

  if (
    object.textMode === "math" ||
    object.textMode === "coordinate-label" ||
    object.textMode === "measurement-label"
  ) {
    const trimmed = object.content.trim();

    return trimmed.startsWith("$") && trimmed.endsWith("$")
      ? trimmed
      : `$${trimmed}$`;
  }

  return object.content;
}

/** Nearest standard LaTeX size command for a screen font size (px). */
function fontSizeCommand(px: number): string {
  const sizes: Array<[number, string]> = [
    [7, "\\tiny"],
    [8, "\\scriptsize"],
    [9, "\\footnotesize"],
    [10, "\\small"],
    [12, "\\normalsize"],
    [14, "\\large"],
    [17, "\\Large"],
    [20, "\\LARGE"],
    [24, "\\huge"],
    [29, "\\Huge"],
  ];

  return sizes.reduce((best, entry) => (Math.abs(entry[0] - px) < Math.abs(best[0] - px) ? entry : best))[1];
}

function alignmentToAnchor(alignment: ReturnType<typeof getTextAlignment>): string {
  if (alignment === "center") {
    return "center";
  }

  return alignment === "right" ? "east" : "west";
}

function attachmentAnchor(object: TextObject): string | null {
  const attachment = getTextAttachment(object);

  if (!attachment) {
    return null;
  }

  if (attachment.placement.includes("above")) {
    return attachment.placement.includes("left")
      ? "south east"
      : attachment.placement.includes("right")
        ? "south west"
        : "south";
  }

  if (attachment.placement.includes("below")) {
    return attachment.placement.includes("left")
      ? "north east"
      : attachment.placement.includes("right")
        ? "north west"
        : "north";
  }

  if (attachment.placement === "left") {
    return "east";
  }

  if (attachment.placement === "right") {
    return "west";
  }

  return "center";
}

export const TextExporter: TikzObjectExporter<TextObject> = {
  exportObject: (object, context) => {
    const position = getTextPosition(object, context.scene.objects);
    const color = context.options.preserveColors
      ? context.colorRegistry.getColorName(object.style.stroke)
      : null;
    const fontSize = getTextFontSize(object);
    const opacity = getTextOpacity(object);
    const rotation = getTextRotation(object);
    const options = [
      `anchor=${attachmentAnchor(object) ?? alignmentToAnchor(getTextAlignment(object))}`,
      ...(color ? [`text=${color}`] : []),
      ...(opacity < 1 ? [`opacity=${formatNumber(opacity, 3)}`] : []),
      ...(rotation !== 0 ? [`rotate=${formatNumber(rotation, 2)}`] : []),
      // Only non-default sizes need a font switch; 12px on screen is normal size.
      ...(Math.abs(fontSize - 12) < 0.5 ? [] : [`font=${fontSizeCommand(fontSize)}`]),
    ];

    context.scene.sections.labels.push(
      `\\node${formatTikzOptions(options)} at ${formatPoint(position, context.options.coordinatePrecision)} {${textContentForTikz(object)}};`,
    );
  },
  objectType: "text",
};
