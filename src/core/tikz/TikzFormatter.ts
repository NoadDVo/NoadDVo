import type { ArrowTip } from "../geometry/types";
import type { GeometryStyle, Point2D } from "../geometry";
import type { TikzOptions } from "./TikzOptions";
import type {
  TikzEdge,
  TikzExportContext,
  TikzPointMark,
  TikzSceneSections,
  TikzStyleParts,
} from "./TikzTypes";

/* -------------------------------------------------------------------------- */
/* Numbers and coordinates                                                    */
/* -------------------------------------------------------------------------- */

export function formatNumber(value: number, precision = 3): string {
  if (!Number.isFinite(value)) {
    return "0";
  }

  const rounded = Number(value.toFixed(precision));

  if (Object.is(rounded, -0) || rounded === 0) {
    return "0";
  }

  const text = String(rounded);

  return text.includes(".") ? text.replace(/\.?0+$/, "") : text;
}

export function formatPoint(point: Point2D, precision = 3): string {
  return `(${formatNumber(point.x, precision)},${formatNumber(point.y, precision)})`;
}

/** Angles are written with at most one decimal; 359.96 becomes 360, not 359.96. */
export function formatAngle(degrees: number): string {
  return formatNumber(degrees, 1);
}

/**
 * Name of a point as a TikZ coordinate, or a literal `x,y` pair for points that
 * are not exported as named coordinates (hidden helper points).
 * Callers wrap the result in parentheses.
 */
export function getTikzPointReference(objectId: string, context: TikzExportContext): string | null {
  const name = context.nameRegistry.getPointName(objectId);

  if (name) {
    return name;
  }

  const object = context.scene.objects[objectId];

  if (object?.type === "point") {
    return `${formatNumber(object.x, context.options.coordinatePrecision)},${formatNumber(object.y, context.options.coordinatePrecision)}`;
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/* Styles                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Canvas stroke widths (px) mapped to TikZ's named line widths. Named widths are
 * the convention in mathematical figures and keep the code short.
 */
const NAMED_LINE_WIDTHS: ReadonlyArray<readonly [number, string]> = [
  [0.1, "ultra thin"],
  [0.2, "very thin"],
  [0.4, "thin"],
  [0.6, "semithick"],
  [0.8, "thick"],
  [1.2, "very thick"],
  [1.6, "ultra thick"],
];

export function strokeWidthToTikz(widthPx: number): string {
  const pt = Math.max(0.5, widthPx) * 0.4;
  let best = NAMED_LINE_WIDTHS[0]!;

  NAMED_LINE_WIDTHS.forEach((entry) => {
    if (Math.abs(entry[0] - pt) < Math.abs(best[0] - pt)) {
      best = entry;
    }
  });

  return best[1];
}

function isNamedLineWidth(value: string): boolean {
  return NAMED_LINE_WIDTHS.some(([, name]) => name === value);
}

function formatOpacity(value: number): string {
  return formatNumber(Math.min(1, Math.max(0, value)), 2);
}

/** Opacities this close to 1 are visually indistinguishable and are dropped. */
const OPAQUE_THRESHOLD = 0.9;

export function dashToTikz(dash: GeometryStyle["dash"] | undefined): string | null {
  if (dash === "dashed") {
    return "dashed";
  }

  if (dash === "dotted") {
    return "dotted";
  }

  if (dash === "dashdot") {
    return "dash dot";
  }

  if (dash === "densely-dashed") {
    return "densely dashed";
  }

  if (dash === "loosely-dashed") {
    return "loosely dashed";
  }

  return null;
}

export function formatTikzOptions(options: readonly (string | null | undefined | false)[]): string {
  const cleanOptions = options.filter((option): option is string => Boolean(option));

  return cleanOptions.length > 0 ? `[${cleanOptions.join(", ")}]` : "";
}

export function stylePartsToOptions(parts: TikzStyleParts, defaultLineWidth?: string | null): string[] {
  const options: string[] = [];

  if (parts.draw) {
    options.push(parts.draw);
  }

  if (parts.fill) {
    options.push(`fill=${parts.fill}`);
  }

  if (parts.lineWidth && parts.lineWidth !== defaultLineWidth) {
    options.push(isNamedLineWidth(parts.lineWidth) ? parts.lineWidth : `line width=${parts.lineWidth}`);
  }

  const dash = dashToTikz(parts.dash);

  if (dash) {
    options.push(dash);
  }

  if (parts.strokeOpacity !== undefined && parts.strokeOpacity < OPAQUE_THRESHOLD) {
    options.push(`draw opacity=${formatOpacity(parts.strokeOpacity)}`);
  }

  if (parts.fillOpacity !== undefined && parts.fillOpacity > 0 && parts.fillOpacity < OPAQUE_THRESHOLD) {
    options.push(`fill opacity=${formatOpacity(parts.fillOpacity)}`);
  }

  return options;
}

export function formatStyleOptions(parts: TikzStyleParts, defaultLineWidth?: string | null): string {
  return formatTikzOptions(stylePartsToOptions(parts, defaultLineWidth));
}

/**
 * Convert a geometry style to TikZ style parts. Colours are only resolved (and so
 * only registered for `\definecolor`) when they will actually be emitted.
 */
export function styleToTikzParts(
  style: GeometryStyle,
  options: TikzOptions,
  colorFor: (color: string) => string | null,
): TikzStyleParts {
  if (!options.preserveStyle) {
    return {};
  }

  const strokeVisible = style.strokeOpacity > 0 && style.strokeWidth > 0;
  const fillVisible = style.fill !== "transparent" && style.fillOpacity > 0;
  const draw = options.preserveColors && strokeVisible ? colorFor(style.stroke) : null;
  const fill = options.preserveColors && fillVisible ? colorFor(style.fill) : null;

  return {
    ...(draw ? { draw } : {}),
    ...(fill ? { fill } : {}),
    dash: style.dash,
    ...(fillVisible ? { fillOpacity: style.fillOpacity } : {}),
    lineWidth: strokeWidthToTikz(style.strokeWidth),
    strokeOpacity: style.strokeOpacity,
  };
}

const ARROW_TIPS: Record<Exclude<ArrowTip, "none">, string> = {
  bar: "Bar",
  circle: "Circle",
  latex: "Latex",
  stealth: "Stealth",
  triangle: "Triangle",
};

/** `{Stealth}-{Stealth}`, `-{Latex}`, `{Bar}-{Bar}`… (arrows.meta), or null without tips. */
export function arrowsToTikz(style: GeometryStyle): string | null {
  const start = style.arrowStart && style.arrowStart !== "none" ? `{${ARROW_TIPS[style.arrowStart]}}` : "";
  const end = style.arrowEnd && style.arrowEnd !== "none" ? `{${ARROW_TIPS[style.arrowEnd]}}` : "";

  return start || end ? `${start}-${end}` : null;
}

export function hasArrows(style: GeometryStyle): boolean {
  return arrowsToTikz(style) !== null;
}

/** Stroke-only options for a style (fill ignored), honouring the picture default width. */
export function strokeOptions(style: GeometryStyle, context: TikzExportContext): string[] {
  const colorFor = (color: string) => context.colorRegistry.getColorName(color);
  const parts = styleToTikzParts({ ...style, fill: "transparent", fillOpacity: 0 }, context.options, colorFor);
  const arrows = arrowsToTikz(style);

  if (arrows) {
    context.libraries.add("arrows.meta");
  }

  // Arrow tips first, as in hand-written TikZ: \draw[{Stealth}-{Stealth}, dashed]
  return [...(arrows ? [arrows] : []), ...stylePartsToOptions(parts, context.defaultLineWidth)];
}

/** Fill colour keyword for a style (falls back to black/gray when colours are off). */
export function fillColorFor(style: GeometryStyle, context: TikzExportContext): string {
  if (!context.options.preserveColors) {
    return "gray";
  }

  return context.colorRegistry.getColorName(style.fill) ?? "black";
}

/* -------------------------------------------------------------------------- */
/* Pattern fills                                                              */
/* -------------------------------------------------------------------------- */

type BoundingBox = { xMin: number; xMax: number; yMin: number; yMax: number };

function cm(value: number): string {
  return `${formatNumber(value, 2)}cm`;
}

/**
 * Pattern fill of a closed path. Hatching, cross-hatching, dots and stars use the
 * standard `patterns.meta` library (one line instead of a clip + foreach block);
 * squares and triangles have no built-in pattern and fall back to a clipped grid.
 */
export function formatPatternFill(
  path: string,
  style: GeometryStyle,
  options: TikzOptions,
  colorFor: (color: string) => string | null,
  providedBB?: BoundingBox,
  libraries?: Set<string>,
): string[] {
  const pattern = style.pattern;

  if (!pattern || pattern.type === "none" || !options.preserveStyle) {
    return [];
  }

  const rawColor = pattern.color ?? "#000000";
  const color = options.preserveColors && rawColor !== "transparent" ? colorFor(rawColor) ?? "black" : "black";
  const colorOption = color === "black" ? "" : `, pattern color=${color}`;
  const angle = formatAngle(pattern.angle ?? 45);
  const spacing = pattern.spacing ?? 0.2;
  const lineWidth = formatNumber(pattern.lineWidth ?? 0.4, 2);
  const dotStep = Math.max(pattern.size * 1.5, pattern.size * (1.5 + (1 - pattern.density) * 3)) / 40;
  const dotRadius = pattern.size / 80;

  if (pattern.type === "hatch" || pattern.type === "crosshatch" || pattern.type === "dots" || pattern.type === "stars") {
    libraries?.add("patterns.meta");

    const spec =
      pattern.type === "hatch"
        ? `Lines[angle=${angle}, distance=${cm(spacing)}, line width=${lineWidth}pt]`
        : pattern.type === "crosshatch"
          ? `Hatch[angle=${angle}, distance=${cm(spacing)}, line width=${lineWidth}pt]`
          : pattern.type === "dots"
            ? `Dots[distance=${cm(dotStep)}, radius=${cm(dotRadius)}]`
            : `Stars[distance=${cm(dotStep)}, radius=${cm(dotRadius * 1.5)}, points=5]`;

    return [`\\path[pattern={${spec}}${colorOption}] ${path};`];
  }

  const bb = providedBB ?? { xMin: -10, xMax: 10, yMin: -10, yMax: 10 };
  const xFrom = formatNumber(Math.floor(bb.xMin / dotStep) * dotStep, 2);
  const yFrom = formatNumber(Math.floor(bb.yMin / dotStep) * dotStep, 2);
  const xNext = formatNumber(Math.floor(bb.xMin / dotStep) * dotStep + dotStep, 2);
  const yNext = formatNumber(Math.floor(bb.yMin / dotStep) * dotStep + dotStep, 2);
  const xTo = formatNumber(Math.ceil(bb.xMax / dotStep) * dotStep, 2);
  const yTo = formatNumber(Math.ceil(bb.yMax / dotStep) * dotStep, 2);
  const half = formatNumber(dotRadius, 3);
  const height = formatNumber((dotRadius * 2 * Math.sqrt(3)) / 4, 3);
  const shape =
    pattern.type === "squares"
      ? `(\\x-${half},\\y-${half}) rectangle ++(${formatNumber(dotRadius * 2, 3)},${formatNumber(dotRadius * 2, 3)})`
      : `(\\x,\\y+${height}) -- ++(-${half},-${formatNumber(Number(height) * 2, 3)}) -- ++(${formatNumber(dotRadius * 2, 3)},0) -- cycle`;

  return [
    "\\begin{scope}",
    `  \\clip ${path};`,
    `  \\foreach \\x in {${xFrom},${xNext},...,${xTo}} \\foreach \\y in {${yFrom},${yNext},...,${yTo}}`,
    `    \\fill[${color}] ${shape};`,
    "\\end{scope}",
  ];
}

/* -------------------------------------------------------------------------- */
/* Edges: segments merged into polylines and cycles                           */
/* -------------------------------------------------------------------------- */

function edgeKey(a: string, b: string): string {
  return a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`;
}

/** Key used to record polygon sides so segments on them are not drawn twice. */
export function coveredEdgeKey(style: string, a: string, b: string): string {
  return `${style}\u0001${edgeKey(a, b)}`;
}

/**
 * Merge segments sharing the same style into the fewest polylines
 * `(A) -- (B) -- (C)`; several short chains of one style share one `\draw`.
 * Segments never close with `cycle` (that would read back as a polygon); duplicate
 * segments and segments lying on an already drawn polygon side are emitted once.
 */
export function formatEdges(edges: readonly TikzEdge[], covered: ReadonlySet<string> = new Set()): string[] {
  const byStyle = new Map<string, TikzEdge[]>();
  const seen = new Set<string>();

  [...edges]
    .sort((a, b) => a.order - b.order)
    .forEach((edge) => {
      const key = edgeKey(edge.from, edge.to);

      if (edge.from === edge.to || seen.has(key) || covered.has(coveredEdgeKey(edge.style, edge.from, edge.to))) {
        return;
      }

      seen.add(key);
      const list = byStyle.get(edge.style) ?? [];
      list.push(edge);
      byStyle.set(edge.style, list);
    });

  const lines: string[] = [];

  byStyle.forEach((styleEdges, style) => {
    const adjacency = new Map<string, Array<{ to: string; key: string }>>();
    const order = new Map<string, number>();

    styleEdges.forEach((edge, index) => {
      const key = edgeKey(edge.from, edge.to);
      order.set(key, index);
      adjacency.set(edge.from, [...(adjacency.get(edge.from) ?? []), { key, to: edge.to }]);
      adjacency.set(edge.to, [...(adjacency.get(edge.to) ?? []), { key, to: edge.from }]);
    });

    const used = new Set<string>();
    const chains: string[] = [];
    const degree = (node: string) =>
      (adjacency.get(node) ?? []).filter((entry) => !used.has(entry.key)).length;

    const walk = (start: string): string[] => {
      const path = [start];
      let current = start;

      for (;;) {
        const next = (adjacency.get(current) ?? [])
          .filter((entry) => !used.has(entry.key))
          .sort((a, b) => (order.get(a.key) ?? 0) - (order.get(b.key) ?? 0))[0];

        if (!next) {
          return path;
        }

        used.add(next.key);
        path.push(next.to);
        current = next.to;


      }
    };

    const emit = (path: string[]) => {
      if (path.length < 2) {
        return;
      }

      chains.push(path.map((name) => `(${name})`).join(" -- "));
    };

    // Open chains start at odd-degree vertices so each one is as long as possible.
    styleEdges.forEach((edge) => {
      [edge.from, edge.to].forEach((node) => {
        if (degree(node) % 2 === 1) {
          emit(walk(node));
        }
      });
    });

    styleEdges.forEach((edge) => {
      if (!used.has(edgeKey(edge.from, edge.to))) {
        emit(walk(edge.from));
      }
    });

    const optionText = style ? `[${style}]` : "";
    const MAX_NODES_PER_LINE = 6;
    let pending: string[] = [];
    let pendingNodes = 0;
    const flush = () => {
      if (pending.length > 0) {
        lines.push(`\\draw${optionText} ${pending.join(" ")};`);
      }

      pending = [];
      pendingNodes = 0;
    };

    // Short chains share a line; a long chain gets its own line (split if very long)
    // so each \draw stays readable and easy to edit by hand.
    chains.forEach((chain) => {
      const nodes = chain.split(" -- ");

      if (nodes.length > MAX_NODES_PER_LINE + 2) {
        flush();

        for (let index = 0; index < nodes.length - 1; index += MAX_NODES_PER_LINE) {
          lines.push(`\\draw${optionText} ${nodes.slice(index, index + MAX_NODES_PER_LINE + 1).join(" -- ")};`);
        }
        return;
      }

      if (pendingNodes + nodes.length > MAX_NODES_PER_LINE) {
        flush();
      }

      pending.push(chain);
      pendingNodes += nodes.length;
    });
    flush();
  });

  return lines;
}

/* -------------------------------------------------------------------------- */
/* Points and labels                                                          */
/* -------------------------------------------------------------------------- */

const LABEL_DISTANCE = "3mm";

function labelText(mark: TikzPointMark): string {
  return mark.label === null ? "" : `$${mark.label}$`;
}

function canUseSimpleLabel(mark: TikzPointMark): boolean {
  return mark.label === mark.name;
}

/**
 * Points are written with the idiom used throughout Vietnamese TikZ material:
 *   \foreach \p/\g in {A/90,B/-30} \fill (\p) circle (1.5pt) +(\g:3mm) node{$\p$};
 * One `\foreach` per dot style; labels that differ from the coordinate name and
 * label-only points get their own compact lines.
 */
export function formatPointMarks(marks: readonly TikzPointMark[], dotRadius: string): string[] {
  const lines: string[] = [];
  const groups = new Map<string, TikzPointMark[]>();
  const extras: string[] = [];

  marks.forEach((mark) => {
    if (mark.dot === null && mark.label === null) {
      return;
    }

    if (mark.label !== null && !canUseSimpleLabel(mark)) {
      if (mark.dot !== null) {
        const key = `dot:${mark.dot}`;
        groups.set(key, [...(groups.get(key) ?? []), { ...mark, label: null }]);
      }

      extras.push(`\\path (${mark.name}) +(${formatAngle(mark.labelAngle)}:${LABEL_DISTANCE}) node{${labelText(mark)}};`);
      return;
    }

    const key = `${mark.dot === null ? "label" : `dot:${mark.dot}`}`;
    groups.set(key, [...(groups.get(key) ?? []), mark]);
  });

  groups.forEach((group, key) => {
    const isLabelOnly = key === "label";
    const dotStyle = isLabelOnly ? "" : key.slice(4);
    const command = dotStyle.startsWith("fill=white") || dotStyle.includes("draw")
      ? `\\filldraw[${dotStyle}]`
      : `\\fill${dotStyle ? `[${dotStyle}]` : ""}`;
    const dot = isLabelOnly ? "\\path" : command;
    const circle = isLabelOnly ? "" : ` circle (${dotRadius})`;
    const labelled = group.filter((mark) => mark.label !== null);
    const unlabelled = group.filter((mark) => mark.label === null);

    if (labelled.length === 1) {
      const mark = labelled[0]!;
      lines.push(`${dot} (${mark.name})${circle} +(${formatAngle(mark.labelAngle)}:${LABEL_DISTANCE}) node{$${mark.name}$};`);
    } else if (labelled.length > 1) {
      const pairs = labelled.map((mark) => `${mark.name}/${formatAngle(mark.labelAngle)}`).join(",");
      lines.push(`\\foreach \\p/\\g in {${pairs}}`);
      lines.push(`  ${dot} (\\p)${circle} +(\\g:${LABEL_DISTANCE}) node{$\\p$};`);
    }

    if (!isLabelOnly && unlabelled.length === 1) {
      lines.push(`${dot} (${unlabelled[0]!.name})${circle};`);
    } else if (!isLabelOnly && unlabelled.length > 1) {
      lines.push(`\\foreach \\p in {${unlabelled.map((mark) => mark.name).join(",")}} ${dot} (\\p)${circle};`);
    }
  });

  return [...lines, ...extras];
}

/* -------------------------------------------------------------------------- */
/* Document assembly                                                          */
/* -------------------------------------------------------------------------- */

function formatSectionLines(title: string, lines: readonly string[], includeComments: boolean): string[] {
  if (lines.length === 0) {
    return [];
  }

  return includeComments ? [`% ${title}`, ...lines, ""] : [...lines];
}

const LIBRARY_ORDER = ["calc", "angles", "quotes", "arrows.meta", "patterns.meta", "decorations.markings", "intersections"];

export function sortLibraries(libraries: Iterable<string>): string[] {
  return [...new Set(libraries)].sort((a, b) => {
    const ai = LIBRARY_ORDER.indexOf(a);
    const bi = LIBRARY_ORDER.indexOf(b);

    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi) || a.localeCompare(b);
  });
}

function pictureOptionList(
  options: TikzOptions,
  defaultLineWidth: string | null,
  pictureStyles: ReadonlyMap<string, string>,
): string[] {
  const list: string[] = [];

  if (options.scale !== 1) {
    list.push(`scale=${formatNumber(options.scale, 3)}`);
  }

  list.push("line join=round", "line cap=round");

  if (defaultLineWidth && defaultLineWidth !== "thin") {
    list.push(defaultLineWidth);
  }

  [...pictureStyles.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([name, definition]) => list.push(`${name}/.style={${definition}}`));

  return list;
}

function formatPictureOpening(
  options: TikzOptions,
  defaultLineWidth: string | null,
  pictureStyles: ReadonlyMap<string, string>,
): string[] {
  const list = pictureOptionList(options, defaultLineWidth, pictureStyles);
  const plain = list.filter((entry) => !entry.includes("/.style"));
  const styles = list.filter((entry) => entry.includes("/.style"));

  if (styles.length === 0) {
    return [`\\begin{tikzpicture}[${plain.join(", ")}]`];
  }

  return [
    `\\begin{tikzpicture}[${plain.join(", ")},`,
    ...styles.map((style, index) => `  ${style}${index === styles.length - 1 ? "]" : ","}`),
  ];
}

export type FormatDocumentInput = {
  readonly colorDefinitions: readonly string[];
  readonly options: TikzOptions;
  readonly sections: TikzSceneSections;
  readonly edges?: readonly TikzEdge[];
  readonly coveredEdges?: ReadonlySet<string>;
  readonly pointMarks?: readonly TikzPointMark[];
  readonly libraries?: Iterable<string>;
  readonly pictureStyles?: ReadonlyMap<string, string>;
  readonly defaultLineWidth?: string | null;
};

export function formatTikzDocument(input: FormatDocumentInput): string {
  const { colorDefinitions, options, sections } = input;
  const dotRadius = options.mode === "olympiad" ? "1.2pt" : "1.5pt";
  const shapes = [...sections.shapes, ...formatEdges(input.edges ?? [], input.coveredEdges)];
  const points = [...formatPointMarks(input.pointMarks ?? [], dotRadius), ...sections.points];
  const libraries = sortLibraries(input.libraries ?? []);
  const pictureStyles = input.pictureStyles ?? new Map<string, string>();
  const defaultLineWidth = input.defaultLineWidth ?? null;
  const comments = options.includeComments;

  const body = [
    ...formatSectionLines("Tọa độ", sections.coordinates, comments),
    ...formatSectionLines("Tô màu", sections.fills, comments),
    ...formatSectionLines("Đường", shapes, comments),
    ...formatSectionLines("Ký hiệu (góc vuông, bằng nhau, góc)", [...new Set(sections.marks)], comments),
    ...formatSectionLines("Điểm và nhãn", [...points, ...sections.labels], comments),
    ...formatSectionLines("Số đo", sections.measurements, comments),
  ];

  if (body[body.length - 1] === "") {
    body.pop();
  }

  if (options.outputType === "raw") {
    return [...colorDefinitions, ...body.filter((line) => !line.startsWith("% "))].filter(Boolean).join("\n");
  }

  const picture = [
    ...formatPictureOpening(options, defaultLineWidth, pictureStyles),
    ...body,
    "\\end{tikzpicture}",
  ];

  const libraryLine = libraries.length > 0 ? `\\usetikzlibrary{${libraries.join(",")}}` : null;
  const isDocument = options.includeDocumentWrapper || options.outputType === "document";

  if (isDocument) {
    return [
      "\\documentclass[tikz,border=5pt]{standalone}",
      ...(options.includeTikzLibraries && libraryLine ? [libraryLine] : []),
      ...colorDefinitions,
      "",
      "\\begin{document}",
      ...picture,
      "\\end{document}",
    ].join("\n");
  }

  const header: string[] = [];

  if (options.includeTikzLibraries && libraryLine) {
    header.push(comments ? `% Preamble: ${libraryLine}` : `% ${libraryLine}`);
  }

  header.push(...colorDefinitions);

  return [...header, ...(header.length > 0 ? [""] : []), ...picture].join("\n");
}
