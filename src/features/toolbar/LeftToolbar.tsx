import { useState, useRef, useEffect } from "react";
import {
  ArrowUpRight,
  Circle,
  CircleDashed,
  CircleDot,
  Combine,
  Diameter,
  Dot,
  DraftingCompass,
  Equal,
  Eraser,
  FlipHorizontal,
  GitCommit,
  GripHorizontal,
  Image,
  Lasso,
  Maximize,
  Minus,
  MousePointer2,
  Move,
  Hand,
  MoveDiagonal,
  MoveRight,
  Orbit,
  PaintBucket,
  Pentagon,
  Plus,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Spline,
  Square,
  Target,
  Type,
  Wifi,
  Slash,
  Gauge,
  Compass,
  Ruler,
  Radius,
  ArrowRightLeft,
  ChartPie,
  CircleFadingPlus,
  Crosshair,
  Hexagon,
  Locate,
  LocateFixed,
  Tangent,
  Triangle,
  TriangleRight,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { useGeometryStore } from "../../app/store/geometryStore";
import { useIsBrutalTheme } from "../../app/store/uiStore";
import { toolManager } from "../../core/tools/ToolManager";
import { toolNameVi } from "../../core/i18n/toolNames";
import type { GeometryToolId } from "../../core/geometry";
import { IconButton } from "../../ui/primitives";
import { clsx } from "clsx";

type ToolbarItem = {
  readonly id: GeometryToolId;
  readonly label: string;
  readonly icon: LucideIcon;
};

type ToolbarGroup = {
  readonly id: string;
  readonly label: string;
  readonly icon: LucideIcon;
  readonly items: readonly ToolbarItem[];
};

export const toolGroups = [
  {
    id: "action",
    label: "Thao tác",
    icon: MousePointer2,
    items: [
      { id: "select", label: toolNameVi("select", "select"), icon: MousePointer2 },
      { id: "pan", label: toolNameVi("pan", "pan"), icon: Hand },
      { id: "move", label: toolNameVi("move", "move"), icon: Move },
      { id: "lasso", label: toolNameVi("lasso", "lasso"), icon: Lasso },
    ],
  },
  {
    id: "point",
    label: "Điểm",
    icon: CircleDot,
    items: [
      { id: "point", label: toolNameVi("point", "point"), icon: Dot },
      { id: "midpoint", label: toolNameVi("midpoint", "midpoint"), icon: GripHorizontal },
      { id: "intersection", label: toolNameVi("intersection", "intersection"), icon: Combine },
    ],
  },
  {
    id: "line",
    label: "Đường thẳng",
    icon: Slash,
    items: [
      { id: "line", label: toolNameVi("line", "line"), icon: GitCommit },
      { id: "segment", label: toolNameVi("segment", "segment"), icon: Minus },
      { id: "ray", label: toolNameVi("ray", "ray"), icon: ArrowUpRight },
      { id: "vector", label: toolNameVi("vector", "vector"), icon: MoveRight },
      { id: "parallel", label: toolNameVi("parallel", "parallel"), icon: Equal },
      { id: "perpendicular", label: toolNameVi("perpendicular", "perpendicular"), icon: Plus },
      { id: "perpendicular-bisector", label: toolNameVi("perpendicular-bisector", "perpendicular-bisector"), icon: Diameter },
      { id: "angle-bisector", label: toolNameVi("angle-bisector", "angle-bisector"), icon: Scissors },
      { id: "tangent", label: toolNameVi("tangent", "tangent"), icon: Tangent },
      { id: "common-tangents", label: toolNameVi("common-tangents", "common-tangents"), icon: Tangent },
      { id: "radical-axis", label: toolNameVi("radical-axis", "radical-axis"), icon: Diameter },
    ],
  },
  {
    id: "triangle",
    label: "Tam giác",
    icon: Triangle,
    items: [
      { id: "median", label: toolNameVi("median", "median"), icon: Triangle },
      { id: "altitude", label: toolNameVi("altitude", "altitude"), icon: TriangleRight },
      { id: "centroid", label: toolNameVi("centroid", "centroid"), icon: Crosshair },
      { id: "orthocenter", label: toolNameVi("orthocenter", "orthocenter"), icon: LocateFixed },
      { id: "circumcenter", label: toolNameVi("circumcenter", "circumcenter"), icon: Locate },
      { id: "circumcircle", label: toolNameVi("circumcircle", "circumcircle"), icon: CircleDashed },
      { id: "incircle", label: toolNameVi("incircle", "incircle"), icon: CircleDot },
      { id: "excircle", label: toolNameVi("excircle", "excircle"), icon: CircleDashed },
    ],
  },
  {
    id: "shape",
    label: "Hình tròn & Đa giác",
    icon: Circle,
    items: [
      { id: "polygon", label: toolNameVi("polygon", "polygon"), icon: Pentagon },
      { id: "regular-polygon", label: toolNameVi("regular-polygon", "regular-polygon"), icon: Hexagon },
      { id: "circle", label: toolNameVi("circle", "circle"), icon: Circle },
      { id: "circle-radius", label: toolNameVi("circle-radius", "circle-radius"), icon: CircleFadingPlus },
      { id: "compass", label: toolNameVi("compass", "compass"), icon: Compass },
      { id: "three-point-arc", label: toolNameVi("three-point-arc", "three-point-arc"), icon: Radius },
      { id: "semicircle", label: toolNameVi("semicircle", "semicircle"), icon: Radius },
      { id: "sector", label: toolNameVi("sector", "sector"), icon: ChartPie },
      { id: "elliptical-arc", label: toolNameVi("elliptical-arc", "elliptical-arc"), icon: Radius },
    ],
  },
  {
    id: "conic",
    label: "Đường conic",
    icon: Orbit,
    items: [
      { id: "ellipse", label: toolNameVi("ellipse", "ellipse"), icon: Orbit },
      { id: "hyperbola", label: toolNameVi("hyperbola", "hyperbola"), icon: Wifi },
      { id: "polynomial", label: toolNameVi("polynomial", "polynomial"), icon: Spline },
      { id: "function-graph", label: toolNameVi("function-graph", "function-graph"), icon: Spline },
    ],
  },
  {
    id: "transform",
    label: "Phép biến hình",
    icon: FlipHorizontal,
    items: [
      { id: "reflect-line", label: toolNameVi("reflect-line", "reflect-line"), icon: FlipHorizontal },
      { id: "reflect-point", label: toolNameVi("reflect-point", "reflect-point"), icon: Target },
      { id: "rotate-point", label: toolNameVi("rotate-point", "rotate-point"), icon: RotateCcw },
      { id: "dilate-point", label: toolNameVi("dilate-point", "dilate-point"), icon: Maximize },
      { id: "translate-vector", label: toolNameVi("translate-vector", "translate-vector"), icon: ArrowRightLeft },
    ],
  },
  {
    id: "measure",
    label: "Đo lường & Tiện ích",
    icon: Gauge,
    items: [
      { id: "angle", label: toolNameVi("angle", "angle"), icon: DraftingCompass },
      { id: "angle-given-size", label: toolNameVi("angle-given-size", "angle-given-size"), icon: Compass },
      { id: "point-by-distance", label: toolNameVi("point-by-distance", "point-by-distance"), icon: Ruler },
      { id: "distance", label: toolNameVi("distance", "distance"), icon: MoveDiagonal },
      { id: "area", label: toolNameVi("area", "area"), icon: Square },
      { id: "text", label: toolNameVi("text", "text"), icon: Type },
      { id: "image", label: toolNameVi("image", "image"), icon: Image },
      { id: "slider", label: toolNameVi("slider", "slider"), icon: SlidersHorizontal },
      { id: "locus", label: toolNameVi("locus", "locus"), icon: Spline },
      { id: "trim", label: toolNameVi("trim", "trim"), icon: Eraser },
      { id: "fill", label: toolNameVi("fill", "fill"), icon: PaintBucket },
    ],
  },
] satisfies readonly ToolbarGroup[];

export function getVisibleToolbarItems(): readonly ToolbarItem[] {
  return toolGroups.flatMap((group): readonly ToolbarItem[] => group.items);
}

export function LeftToolbar() {
  const activeTool = useGeometryStore((state) => state.activeTool);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (toolbarRef.current && !toolbarRef.current.contains(event.target as Node)) {
        setActiveGroupId(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const isBrutal = useIsBrutalTheme();

  return (
    <aside
      ref={toolbarRef}
      className={clsx(
        "absolute left-4 top-4 pointer-events-auto inline-flex flex-col w-[52px] z-10 items-center py-3",
        isBrutal ? "rounded-none border-[1.5px] border-arctic-border bg-arctic-surface shadow-brutal" : "",
        !isBrutal ? "rounded-xl border border-arctic-border/60 bg-arctic-surface/90 backdrop-blur-md shadow-2xl" : ""
      )}
    >
      <div className="flex flex-col items-center gap-1.5 px-1.5">
        {toolGroups.map((group) => {
          const isGroupActive = activeGroupId === group.id;
          const hasActiveTool = group.items.some(item => item.id === activeTool);
          const GroupIcon = group.icon;

          return (
            <div key={group.id} className="relative w-full">
              <button
                className={clsx(
                  "relative flex size-10 items-center justify-center transition-all duration-150 ease-out",
                  isBrutal ? "rounded-none border-[1.5px] border-arctic-border" : "",
                  isBrutal && hasActiveTool ? "bg-arctic-primary text-arctic-text shadow-none -translate-x-0.5 -translate-y-0.5" : "",
                  isBrutal && !hasActiveTool ? "bg-arctic-surface text-arctic-text hover:bg-arctic-active hover:text-arctic-active-text hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-none" : "",
                  isBrutal && isGroupActive && !hasActiveTool && "bg-arctic-active text-arctic-active-text shadow-none -translate-x-0.5 -translate-y-0.5",
                  
                  !isBrutal ? "rounded-md border border-transparent" : "",
                  !isBrutal && hasActiveTool ? "bg-arctic-active text-arctic-active-text border border-arctic-active-text/40 shadow-[0_0_12px_rgb(var(--color-active-text)/0.15)]" : "",
                  !isBrutal && !hasActiveTool ? "bg-transparent text-arctic-muted hover:bg-arctic-raised/50 hover:text-arctic-text" : "",
                  !isBrutal && isGroupActive && !hasActiveTool && "bg-arctic-raised/50 text-arctic-text"
                )}
                onClick={() => setActiveGroupId(isGroupActive ? null : group.id)}
                aria-label={group.label}
              >
                <GroupIcon size={24} strokeWidth={hasActiveTool ? 3 : 2.5} />
                
                <div className="absolute bottom-1 right-1 size-0 border-b-[1.5px] border-r-[1.5px] border-b-current border-r-transparent border-t-transparent border-l-transparent rotate-90 opacity-60" />
              </button>

              {isGroupActive && (
                <div className={clsx(
                  "absolute left-full top-0 ml-4 z-50 flex flex-row items-center gap-2 p-2",
                  isBrutal ? "rounded-none border-[1.5px] border-arctic-border bg-arctic-surface shadow-brutal" : "",
                  !isBrutal ? "rounded-lg border border-arctic-border/60 bg-arctic-surface shadow-2xl" : ""
                )}>
                  {group.items.map(({ id, label, icon: Icon }) => (
                    <IconButton
                      active={activeTool === id}
                      className="size-10 border-transparent"
                      key={id}
                      label={label}
                      onClick={() => {
                        toolManager.activateTool(id);
                        setActiveGroupId(null);
                      }}
                      size="sm"
                    >
                      <Icon size={18} strokeWidth={2} />
                    </IconButton>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
