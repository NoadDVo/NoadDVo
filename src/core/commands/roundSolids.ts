import { tagStep } from "../geometry/constructionSteps";
import { evaluateExpression } from "../geometry/exactNumber";
import {
  DEFAULT_GEOMETRY_STYLE,
  type CircleObject,
  type EllipticalArcObject,
  type GeometryObject,
  type PointObject,
  type SegmentObject,
} from "../geometry/types";
import { commitObjects, currentObjects, freePointAt, type CommandResult } from "./commandLine";

/**
 * Solids of revolution, drawn the textbook way: the base circle seen as an
 * ellipse (height/width ≈ 0.3), front half solid, back half dashed.
 *
 *   hình nón 2 4      (bán kính đáy, chiều cao)
 *   hình trụ 2 4      (bán kính đáy, chiều cao)
 *   hình cầu 2.5      (bán kính)
 */
const FLATTEN = 0.3;

type Draft = { readonly name: string; readonly x: number; readonly y: number; readonly visible?: boolean };

export const ROUND_SOLIDS: Record<string, readonly [string, readonly number[]]> = {
  "hình cầu": ["hình cầu <bán kính>", [2.5]],
  "hình nón": ["hình nón <bán kính đáy> <chiều cao>", [2, 4]],
  "hình trụ": ["hình trụ <bán kính đáy> <chiều cao>", [2, 4]],
};

const ALIASES: Record<string, string> = {
  "hinh cau": "hình cầu",
  "hinh non": "hình nón",
  "hinh tru": "hình trụ",
  "khoi cau": "hình cầu",
  "khoi non": "hình nón",
  "khoi tru": "hình trụ",
  "mat cau": "hình cầu",
};

const plain = (text: string) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().replace(/\s+/g, " ").trim();

export function runRoundSolidCommand(text: string): CommandResult | null {
  const normalized = plain(text);
  const key = Object.keys(ALIASES).find((alias) => normalized === alias || normalized.startsWith(`${alias} `));

  if (!key) return null;

  const rest = normalized.slice(key.length).trim();
  return createRoundSolid(ALIASES[key]!, rest ? rest.split(/\s+/).map((part) => evaluateExpression(part)) : []);
}

export function createRoundSolid(kind: string, typed: readonly (number | null)[] = []): CommandResult {
  const spec = ROUND_SOLIDS[kind];

  if (!spec) return { message: `Không có hình "${kind}"`, ok: false };
  if (typed.some((value) => value === null || value <= 0)) return { message: `Kích thước không hợp lệ. Cú pháp: ${spec[0]}`, ok: false };

  const [r, h] = spec[1].map((fallback, index) => (typed[index] as number | undefined) ?? fallback) as [number, number];
  const ry = r * FLATTEN;

  // Layout in local coordinates: base centre O at (0, 0).
  const drafts: Draft[] =
    kind === "hình nón"
      ? [{ name: "O", x: 0, y: 0 }, { name: "A", x: -r, y: 0 }, { name: "B", x: r, y: 0 }, { name: "S", x: 0, y: h }]
      : kind === "hình trụ"
        ? [
            { name: "O", x: 0, y: 0 }, { name: "A", x: -r, y: 0 }, { name: "B", x: r, y: 0 },
            { name: "O'", x: 0, y: h }, { name: "A'", x: -r, y: h }, { name: "B'", x: r, y: h },
          ]
        : [{ name: "O", x: 0, y: 0 }, { name: "A", x: -r, y: 0 }, { name: "B", x: r, y: 0 }];

  // Place beside existing points; rename with a suffix when names are taken.
  let objects = { ...currentObjects() };
  const existing = Object.values(objects).filter((object): object is PointObject => object.type === "point");
  const taken = new Set(existing.map((point) => point.name));
  let suffix = "";

  if (drafts.some((draft) => taken.has(draft.name))) {
    for (let index = 1; ; index += 1) {
      if (drafts.every((draft) => !taken.has(draft.name.replace(/^([A-Z])/, `$1${index}`)))) {
        suffix = String(index);
        break;
      }
    }
  }

  const left = Math.min(...drafts.map((draft) => draft.x));
  const bottom = Math.min(...drafts.map((draft) => draft.y)) - (kind === "hình cầu" ? r : ry);
  const startX = existing.length > 0 ? Math.ceil(Math.max(...existing.map((point) => point.x)) + 1) : 0;
  const startY = existing.length > 0 ? Math.round(Math.min(...existing.map((point) => point.y))) : 0;
  const byName = new Map<string, PointObject>();
  const points: PointObject[] = [];

  for (const draft of drafts) {
    const name = suffix ? draft.name.replace(/^([A-Z])/, `$1${suffix}`) : draft.name;
    const point = freePointAt(draft.x - left + startX, draft.y - bottom + startY, objects, name);
    points.push(point);
    byName.set(draft.name, point);
    objects = { ...objects, [point.id]: point };
  }

  const p = (name: string) => byName.get(name)!;
  let counter = 0;
  const base = (prefix: string, dependencies: readonly string[], dashed = false) => {
    const now = Date.now();
    counter += 1;
    return {
      createdAt: now,
      dependencies: [...dependencies],
      dependents: [],
      id: `${prefix}-round-${now.toString(36)}-${counter}-${Math.random().toString(36).slice(2, 6)}`,
      locked: false,
      style: { ...DEFAULT_GEOMETRY_STYLE, dash: dashed ? ("dashed" as const) : ("solid" as const), stroke: "#0b0f14", strokeWidth: 2 },
      updatedAt: now,
      visible: true,
    };
  };
  const segment = (a: string, b: string, dashed = false): SegmentObject => ({
    ...base("segment", [p(a).id, p(b).id], dashed),
    endPointId: p(b).id,
    startPointId: p(a).id,
    type: "segment",
  });
  /** Half ellipse from `from` to `to` (left → right = front, right → left = back). */
  const halfEllipse = (center: string, from: string, to: string, dashed: boolean): EllipticalArcObject => ({
    ...base("elliptical-arc", [p(center).id, p(from).id, p(to).id], dashed),
    centerPointId: p(center).id,
    direction: "counterclockwise",
    endPointId: p(to).id,
    ry,
    startPointId: p(from).id,
    type: "elliptical-arc",
  });

  const outline: GeometryObject[] = [];
  const inner: GeometryObject[] = [];

  if (kind === "hình nón") {
    outline.push(halfEllipse("O", "A", "B", false), halfEllipse("O", "B", "A", true), segment("S", "A"), segment("S", "B"));
    inner.push(segment("S", "O", true), segment("O", "B", true));
  } else if (kind === "hình trụ") {
    outline.push(
      halfEllipse("O", "A", "B", false),
      halfEllipse("O", "B", "A", true),
      halfEllipse("O'", "A'", "B'", false),
      halfEllipse("O'", "B'", "A'", false),
      segment("A", "A'"),
      segment("B", "B'"),
    );
    inner.push(segment("O", "O'", true), segment("O", "B", true));
  } else {
    const circle: CircleObject = {
      ...base("circle", [p("O").id]),
      centerPointId: p("O").id,
      circleKind: "center-radius",
      radius: r,
      type: "circle",
    };
    outline.push(circle, halfEllipse("O", "A", "B", false), halfEllipse("O", "B", "A", true));
    inner.push(segment("O", "B", true));
  }

  commitObjects(`Hình ${kind}`, [...tagStep(points), ...tagStep(outline), ...tagStep(inner)]);
  return { message: `Đã vẽ ${kind}: nửa sau đường tròn đáy là nét đứt`, ok: true };
}
