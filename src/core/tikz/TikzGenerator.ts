import type { GeometryObject, GeometryObjectRecord, PointObject } from "../geometry";
import { AngleExporter } from "./exporters/AngleExporter";
import { ArcExporter } from "./exporters/ArcExporter";
import { CircleExporter } from "./exporters/CircleExporter";
import { EllipticalArcExporter } from "./exporters/EllipticalArcExporter";
import { DistanceExporter } from "./exporters/DistanceExporter";
import { AreaExporter } from "./exporters/AreaExporter";
import { LineExporter } from "./exporters/LineExporter";
import { PointExporter } from "./exporters/PointExporter";
import { PolygonExporter } from "./exporters/PolygonExporter";
import { RayExporter } from "./exporters/RayExporter";
import { RegionExporter } from "./exporters/RegionExporter";
import { SegmentExporter } from "./exporters/SegmentExporter";
import { TextExporter } from "./exporters/TextExporter";
import { VectorExporter } from "./exporters/VectorExporter";
import { EllipseExporter } from "./exporters/EllipseExporter";
import { HyperbolaExporter } from "./exporters/HyperbolaExporter";
import { PolynomialExporter } from "./exporters/PolynomialExporter";
import { SliderExporter } from "./exporters/SliderExporter";
import { generateTkzEuclide } from "./TkzEuclideGenerator";
import { FunctionGraphExporter, LocusExporter } from "./exporters/CurveExporter";
import { formatTikzDocument, strokeWidthToTikz } from "./TikzFormatter";
import { getTikzOptions, type TikzOptions } from "./TikzOptions";
import { TikzColorRegistry } from "./TikzColorRegistry";
import { TikzNameRegistry } from "./TikzNameRegistry";
import { buildTikzScene } from "./TikzScene";
import type {
  TikzExportContext,
  TikzGeneratedOutput,
  TikzMode,
  TikzScene,
  TikzWarning,
} from "./TikzTypes";

type ExportHandler = (object: GeometryObject, context: TikzExportContext) => void;

const exporters: Partial<Record<GeometryObject["type"], ExportHandler>> = {
  angle: (object, context) => {
    if (object.type === "angle") {
      AngleExporter.exportObject(object, context);
    }
  },
  arc: (object, context) => {
    if (object.type === "arc") {
      ArcExporter.exportObject(object, context);
    }
  },
  circle: (object, context) => {
    if (object.type === "circle") {
      CircleExporter.exportObject(object, context);
    }
  },
  "elliptical-arc": (object, context) => {
    if (object.type === "elliptical-arc") {
      EllipticalArcExporter.exportObject(object, context);
    }
  },
  line: (object, context) => {
    if (object.type === "line") {
      LineExporter.exportObject(object, context);
    }
  },
  polygon: (object, context) => {
    if (object.type === "polygon") {
      PolygonExporter.exportObject(object, context);
    }
  },
  ray: (object, context) => {
    if (object.type === "ray") {
      RayExporter.exportObject(object, context);
    }
  },
  region: (object, context) => {
    if (object.type === "region") {
      RegionExporter.exportObject(object, context);
    }
  },
  segment: (object, context) => {
    if (object.type === "segment") {
      SegmentExporter.exportObject(object, context);
    }
  },
  vector: (object, context) => {
    if (object.type === "vector") {
      VectorExporter.exportObject(object, context);
    }
  },
  distance: (object, context) => {
    if (object.type === "distance") {
      DistanceExporter.exportObject(object, context);
    }
  },
  area: (object, context) => {
    if (object.type === "area") {
      AreaExporter.exportObject(object, context);
    }
  },
  text: (object, context) => {
    if (object.type === "text") {
      TextExporter.exportObject(object, context);
    }
  },
  ellipse: (object, context) => {
    if (object.type === "ellipse") {
      EllipseExporter.exportObject(object as any, context);
    }
  },
  hyperbola: (object, context) => {
    if (object.type === "hyperbola") {
      HyperbolaExporter.exportObject(object as any, context);
    }
  },
  polynomial: (object, context) => {
    if (object.type === "polynomial") {
      PolynomialExporter.exportObject(object as any, context);
    }
  },
  slider: (object, context) => {
    if (object.type === "slider") {
      SliderExporter.exportObject(object as any, context);
    }
  },
  locus: (object, context) => {
    if (object.type === "locus") {
      LocusExporter.exportObject(object, context);
    }
  },
  "function-graph": (object, context) => {
    if (object.type === "function-graph") {
      FunctionGraphExporter.exportObject(object, context);
    }
  },
};

const COINCIDENT_EPSILON = 1e-7;

/** Point ids referenced by visible non-point objects (so hidden helper points get a name). */
function referencedPointIds(context: TikzExportContext): Set<string> {
  const ids = new Set<string>();

  context.scene.orderedObjects.forEach((object) => {
    if (object.type === "point") {
      return;
    }

    object.dependencies.forEach((id) => {
      if (context.scene.objects[id]?.type === "point") {
        ids.add(id);
      }
    });
  });

  return ids;
}

/**
 * Name every exported point once. Coincident points (e.g. an intersection created
 * twice) share one coordinate, and hidden points that visible objects depend on are
 * exported as unlabelled coordinates (h1, h2, ...) instead of raw numbers.
 */
function registerCoordinateNames(context: TikzExportContext): PointObject[] {
  const exported: PointObject[] = [];
  const hiddenIds = [...referencedPointIds(context)].filter((id) => {
    const point = context.scene.objects[id];

    return point?.type === "point" && !context.scene.points.some((visible) => visible.id === id);
  });
  const hiddenPoints = hiddenIds
    .map((id) => context.scene.objects[id] as PointObject)
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));

  const register = (point: PointObject, preferredName: string | null, index: number) => {
    const twin = exported.find(
      (other) => Math.abs(other.x - point.x) < COINCIDENT_EPSILON && Math.abs(other.y - point.y) < COINCIDENT_EPSILON,
    );

    if (twin) {
      context.nameRegistry.alias(point.id, context.nameRegistry.getPointName(twin.id) ?? "P");
      return;
    }

    if (preferredName) {
      context.nameRegistry.registerName(point.id, preferredName);
    } else {
      context.nameRegistry.registerPoint(point, index, context.options.usePointNames);
    }

    exported.push(point);
  };

  context.scene.points.forEach((point, index) => register(point, null, index));
  hiddenPoints.forEach((point, index) => register(point, `h${index + 1}`, index));

  return exported;
}

/** Point ids a point depends on, looking through intermediate lines/segments/vectors. */
function pointDependencies(point: PointObject, context: TikzExportContext): string[] {
  const result = new Set<string>();
  const visit = (id: string, depth: number) => {
    const object = context.scene.objects[id];

    if (!object || depth > 6) {
      return;
    }

    if (object.type === "point") {
      result.add(id);
      return;
    }

    object.dependencies.forEach((dependency) => visit(dependency, depth + 1));
  };

  point.dependencies.forEach((id) => visit(id, 0));
  result.delete(point.id);

  return [...result];
}

/** Coordinates are declared after every coordinate they are computed from. */
function orderByDependencies(points: readonly PointObject[], context: TikzExportContext): PointObject[] {
  const byId = new Map(points.map((point) => [point.id, point]));
  const ordered: PointObject[] = [];
  const state = new Map<string, "visiting" | "done">();
  const visit = (point: PointObject) => {
    if (state.get(point.id)) {
      return;
    }

    state.set(point.id, "visiting");
    pointDependencies(point, context).forEach((id) => {
      const dependency = byId.get(id);

      if (dependency && !state.get(id)) {
        visit(dependency);
      }
    });
    state.set(point.id, "done");
    ordered.push(point);
  };

  points.forEach(visit);

  return ordered;
}

function exportCoordinates(context: TikzExportContext, exported: readonly PointObject[]): void {
  orderByDependencies(exported, context).forEach((point) => PointExporter.exportObject(point, context));
}

/**
 * Hidden helper points are registered up front (so constructions can refer to them
 * by name); afterwards drop the ones nothing ended up referencing.
 */
function pruneUnusedHelperCoordinates(context: TikzExportContext, exported: readonly PointObject[]): void {
  const visibleIds = new Set(context.scene.points.map((point) => point.id));
  const helperNames = exported
    .filter((point) => !visibleIds.has(point.id))
    .map((point) => context.nameRegistry.getPointName(point.id))
    .filter((name): name is string => Boolean(name));
  const sections = context.scene.sections;
  const coordinateName = (line: string) => line.match(/^\\coordinate \(([^)]+)\)/)?.[1] ?? null;
  const references = (name: string, text: string) => new RegExp(`\\(${name}\\)|\\b${name}--|--${name}\\b|=${name}--`).test(text);
  let changed = true;

  while (changed) {
    changed = false;
    const otherText = [
      ...sections.fills,
      ...sections.shapes,
      ...sections.marks,
      ...sections.points,
      ...sections.labels,
      ...sections.measurements,
      ...context.edges.map((edge) => `(${edge.from}) -- (${edge.to})`),
    ].join("\n");

    helperNames.forEach((name) => {
      const index = sections.coordinates.findIndex((line) => coordinateName(line) === name);

      if (index === -1) {
        return;
      }

      const usedByCoordinates = sections.coordinates.some((line, lineIndex) => lineIndex !== index && references(name, line.replace(/^\\coordinate \([^)]+\)/, "")));

      if (!references(name, otherText) && !usedByCoordinates) {
        sections.coordinates.splice(index, 1);
        changed = true;
      }
    });
  }
}

/** Most common stroke width among drawn objects becomes the picture default. */
function pickDefaultLineWidth(scene: TikzScene, options: TikzOptions): string | null {
  if (!options.preserveStyle) {
    return null;
  }

  const counts = new Map<string, number>();

  scene.orderedObjects.forEach((object) => {
    if (object.type === "point" || object.type === "text" || object.style.strokeOpacity <= 0 || object.style.strokeWidth <= 0) {
      return;
    }

    const width = strokeWidthToTikz(object.style.strokeWidth);
    counts.set(width, (counts.get(width) ?? 0) + 1);
  });

  let best: string | null = null;
  let bestCount = 0;

  counts.forEach((count, width) => {
    if (count > bestCount) {
      best = width;
      bestCount = count;
    }
  });

  return best;
}

function exportShapes(context: TikzExportContext): void {
  context.scene.orderedObjects.forEach((object) => {
    if (object.type === "point") {
      return;
    }

    const exporter = exporters[object.type];

    if (!exporter) {
      context.warnings.push({
        code: "TIKZ_UNSUPPORTED_OBJECT",
        message: `No TikZ exporter is registered for object type "${object.type}".`,
        objectId: object.id,
      });
      return;
    }

    try {
      exporter(object, context);
    } catch (error) {
      context.warnings.push({
        code: "TIKZ_EXPORT_FAILED",
        message:
          error instanceof Error
            ? error.message
            : `Object "${object.id}" could not be exported.`,
        objectId: object.id,
      });
    }
  });
}

function resolveTikzOptions(modeOrOptions: TikzMode | TikzOptions): TikzOptions {
  if (typeof modeOrOptions === "string") {
    return getTikzOptions(modeOrOptions);
  }

  return {
    ...getTikzOptions(modeOrOptions.mode),
    ...modeOrOptions,
  };
}

export function generateTikz(
  objects: GeometryObjectRecord,
  modeOrOptions: TikzMode | TikzOptions = "academic",
): TikzGeneratedOutput {
  if (modeOrOptions === "tkz-euclide" || (typeof modeOrOptions === "object" && modeOrOptions.mode === "tkz-euclide")) {
    return {
      code: generateTkzEuclide(objects),
      errors: [],
      metadata: { generatedAt: Date.now(), mode: "tkz-euclide", objectCount: Object.keys(objects).length },
      warnings: [],
    };
  }

  const options = resolveTikzOptions(modeOrOptions);
  const scene = buildTikzScene(objects, options);
  const warnings: TikzWarning[] = [];
  const context: TikzExportContext = {
    colorRegistry: new TikzColorRegistry(),
    coveredEdges: new Set<string>(),
    defaultLineWidth: pickDefaultLineWidth(scene, options),
    edges: [],
    libraries: new Set<string>(),
    nameRegistry: new TikzNameRegistry(),
    options,
    pictureStyles: new Map<string, string>(),
    pointMarks: [],
    scene,
    warnings,
  };

  const exported = registerCoordinateNames(context);
  exportCoordinates(context, exported);
  exportShapes(context);
  pruneUnusedHelperCoordinates(context, exported);

  const colorDefinitions = options.includeColorDefinitions
    ? context.colorRegistry.getDefinitions()
    : [];
  const code = formatTikzDocument({
    colorDefinitions,
    coveredEdges: context.coveredEdges,
    defaultLineWidth: context.defaultLineWidth,
    edges: context.edges,
    libraries: context.libraries,
    options,
    pictureStyles: context.pictureStyles,
    pointMarks: context.pointMarks,
    sections: scene.sections,
  });

  return {
    code,
    errors: [],
    metadata: {
      generatedAt: Date.now(),
      mode: options.mode,
      objectCount: scene.orderedObjects.length,
    },
    warnings,
  };
}
