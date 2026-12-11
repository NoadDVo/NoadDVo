import type {
  GeometryObject,
  GeometryObjectRecord,
  GeometryStyle,
  Point2D,
  PointObject,
} from "../geometry";
import type { TikzColorRegistry } from "./TikzColorRegistry";
import type { TikzNameRegistry } from "./TikzNameRegistry";
import type { TikzOptions } from "./TikzOptions";

export type TikzMode = "minimal" | "academic" | "colorful" | "olympiad" | "tkz-euclide";

export type TikzOutputType = "snippet" | "document" | "raw";

export type TikzSectionName =
  | "coordinates"
  | "fills"
  | "shapes"
  | "marks"
  | "points"
  | "labels"
  | "measurements";

export type TikzSceneSections = Record<TikzSectionName, string[]>;

/** A straight edge between two named coordinates, merged into polylines at format time. */
export type TikzEdge = {
  readonly from: string;
  readonly to: string;
  /** Rendered option list without brackets ("" for the picture default). */
  readonly style: string;
  readonly order: number;
};

/** A visible point: dot and/or label, grouped into one `\foreach` at format time. */
export type TikzPointMark = {
  readonly name: string;
  /** Dot style key, e.g. "" (default black dot), "fill=white", or "hidden" (label only). */
  readonly dot: string | null;
  /** Label text in math mode without the surrounding $...$, or null for no label. */
  readonly label: string | null;
  /** Label direction in degrees (TikZ polar convention). */
  readonly labelAngle: number;
};

export type TikzScene = {
  readonly objects: GeometryObjectRecord;
  readonly orderedObjects: readonly GeometryObject[];
  readonly points: readonly PointObject[];
  readonly sections: TikzSceneSections;
  /** Bounding box of the visible figure, used to clip infinite lines and rays. */
  readonly bounds: { readonly minX: number; readonly maxX: number; readonly minY: number; readonly maxY: number };
};

export type TikzExportContext = {
  readonly colorRegistry: TikzColorRegistry;
  readonly nameRegistry: TikzNameRegistry;
  readonly options: TikzOptions;
  readonly scene: TikzScene;
  readonly warnings: TikzWarning[];
  /** TikZ libraries required by the emitted code (calc, angles, quotes, ...). */
  readonly libraries: Set<string>;
  /** Named styles emitted in the tikzpicture options, e.g. `tick1/.style={...}`. */
  readonly pictureStyles: Map<string, string>;
  readonly edges: TikzEdge[];
  /** Polygon sides already drawn by a `-- cycle` path, keyed by style and endpoints. */
  readonly coveredEdges: Set<string>;
  readonly pointMarks: TikzPointMark[];
  /** Picture-wide default line width keyword (e.g. "thick"); omitted from individual paths. */
  readonly defaultLineWidth: string | null;
};

export type TikzObjectExporter<TObject extends GeometryObject = GeometryObject> = {
  readonly objectType: TObject["type"];
  readonly exportObject: (object: TObject, context: TikzExportContext) => void;
};

export type TikzStyleParts = {
  readonly draw?: string | undefined;
  readonly fill?: string | undefined;
  readonly lineWidth?: string | undefined;
  readonly strokeOpacity?: number | undefined;
  readonly fillOpacity?: number | undefined;
  readonly dash?: GeometryStyle["dash"] | undefined;
};

export type TikzGeneratedOutput = {
  readonly code: string;
  readonly errors: readonly TikzError[];
  readonly metadata: {
    readonly generatedAt: number;
    readonly mode: TikzMode;
    readonly objectCount: number;
  };
  readonly warnings: readonly TikzWarning[];
};

export type TikzPointLike = Point2D;

export type TikzWarning = {
  readonly code: string;
  readonly message: string;
  readonly objectId?: string | undefined;
};

export type TikzError = {
  readonly code: string;
  readonly message: string;
  readonly objectId?: string | undefined;
};
