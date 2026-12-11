import { useMemo } from "react";

import {
  getCircleGeometry,
  getEllipticalArcGeometry,
  sampleFunctionGraph,
  type GeometryObjectRecord,
  type PointObject,
} from "../../core/geometry";

/** A small static SVG of a figure (points, segments, polygons, circles, arcs, graphs). */
export function FigureThumbnail({ objects, size = 132 }: { readonly objects: GeometryObjectRecord; readonly size?: number }) {
  const content = useMemo(() => buildThumbnail(objects), [objects]);

  if (!content) return <div className="size-full" />;

  return (
    <svg className="size-full" preserveAspectRatio="xMidYMid meet" viewBox={content.viewBox} width={size}>
      {content.paths.map((path, index) => (
        <path
          d={path.d}
          fill={path.fill ? "currentColor" : "none"}
          fillOpacity={path.fill ? 1 : undefined}
          key={index}
          stroke="currentColor"
          strokeDasharray={path.dashed ? `${content.unit * 3} ${content.unit * 2.2}` : undefined}
          strokeLinecap="round"
          strokeWidth={path.fill ? 0 : content.unit * 1.4}
        />
      ))}
    </svg>
  );
}

type ThumbPath = { readonly d: string; readonly dashed?: boolean; readonly fill?: boolean };

function buildThumbnail(objects: GeometryObjectRecord): { viewBox: string; paths: ThumbPath[]; unit: number } | null {
  const point = (id: string) => {
    const found = objects[id];
    return found?.type === "point" ? found : null;
  };
  const xs: number[] = [];
  const ys: number[] = [];
  const add = (x: number, y: number) => {
    xs.push(x);
    ys.push(-y);
  };
  const paths: ThumbPath[] = [];
  const line = (pts: readonly { x: number; y: number }[], closed = false, dashed = false) => {
    if (pts.length < 2) return;
    pts.forEach((p) => add(p.x, p.y));
    paths.push({ d: `M ${pts.map((p) => `${p.x} ${-p.y}`).join(" L ")}${closed ? " Z" : ""}`, dashed });
  };

  for (const object of Object.values(objects)) {
    if (!object.visible) continue;
    const dashed = object.style.dash !== "solid";

    switch (object.type) {
      case "segment": {
        const a = point(object.startPointId);
        const b = point(object.endPointId);
        if (a && b) line([a, b], false, dashed);
        break;
      }
      case "polygon": {
        const pts = object.pointIds.map(point).filter((p): p is PointObject => p !== null);
        line(pts, true, dashed);
        break;
      }
      case "line": {
        const a = point(object.pointAId);
        const b = point(object.pointBId);
        if (a && b) {
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          line([{ x: a.x - dx * 0.6, y: a.y - dy * 0.6 }, { x: b.x + dx * 0.6, y: b.y + dy * 0.6 }], false, dashed);
        }
        break;
      }
      case "circle": {
        const g = getCircleGeometry(object, objects);
        if (g) line(Array.from({ length: 49 }, (_, i) => ({ x: g.center.x + g.radius * Math.cos((i / 48) * 2 * Math.PI), y: g.center.y + g.radius * Math.sin((i / 48) * 2 * Math.PI) })), false, dashed);
        break;
      }
      case "elliptical-arc": {
        const g = getEllipticalArcGeometry(object, objects);
        if (g) {
          line(
            Array.from({ length: 25 }, (_, i) => {
              const t = (i / 24) * g.thetaEnd;
              const lx = g.rx * Math.cos(t);
              const ly = g.ry * Math.sin(t);
              return { x: g.center.x + lx * Math.cos(g.phi) - ly * Math.sin(g.phi), y: g.center.y + lx * Math.sin(g.phi) + ly * Math.cos(g.phi) };
            }),
            false,
            dashed,
          );
        }
        break;
      }
      case "function-graph":
        for (const branch of sampleFunctionGraph({ ...object, samples: 80 }, 12)) line(branch);
        break;
      default:
        break;
    }
  }

  const shownPoints = Object.values(objects).filter((object): object is PointObject => object.type === "point" && object.visible);
  shownPoints.forEach((p) => add(p.x, p.y));
  const extent = xs.length > 0 ? Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1) : 1;
  const unit = extent / 100;

  for (const object of shownPoints) {
    {
      const r = unit * 2.2;
      paths.push({ d: `M ${object.x - r} ${-object.y} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0`, fill: true });
    }
  }

  if (xs.length === 0) return null;

  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const width = Math.max(1, Math.max(...xs) - minX);
  const height = Math.max(1, Math.max(...ys) - minY);
  const pad = Math.max(width, height) * 0.08;

  return { paths, unit, viewBox: `${minX - pad} ${minY - pad} ${width + 2 * pad} ${height + 2 * pad}` };
}
