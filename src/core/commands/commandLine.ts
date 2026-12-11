import { useGeometryStore } from "../../app/store/geometryStore";
import { tagStep } from "../geometry/constructionSteps";
import { evaluateExpression, isPlainNumber, normalizeExpression, recognizeNiceNumber } from "../geometry/exactNumber";
import {
  DEFAULT_GEOMETRY_STYLE,
  type GeometryObject,
  type GeometryObjectRecord,
  type PointObject,
  type PolygonObject,
} from "../geometry/types";
import { createFunctionGraph } from "../tools/GeometryKitTools";
import { createNamedDerivedPoint, createNamedFreePoint, getNextPointName } from "../tools/PointTool";
import { runSolidCommand } from "./solids";
import { runRoundSolidCommand } from "./roundSolids";

/**
 * The command bar: type a construction instead of clicking it.
 *
 *   A(1; √3)            A = (2, -1)          (1/2; 3)        point (exact values kept)
 *   M chia AB 1:2       M chia ngoài AB 3:1                 point dividing AB in a ratio
 *   tam giác đều 4      tam giác vuông 3 4   tam giác cân 6 4  (đáy, cao)
 *   hình vuông 3        chữ nhật 5 3         thoi 4 60       bình hành 5 3 60
 *   thang cân 6 3 2     (đáy lớn, đáy nhỏ, cao)              lục giác đều 2 / ngũ giác đều 2
 *
 * Every command is one undo step. Returns a short Vietnamese message.
 */
export type CommandResult = { readonly ok: boolean; readonly message: string };

export const COMMAND_EXAMPLES = [
  "A(1; √3)",
  "B(4; 0)",
  "M chia AB 1:2",
  "tam giác đều 4",
  "tam giác vuông 3 4",
  "tam giác cân 6 4",
  "hình vuông 3",
  "chữ nhật 5 3",
  "thoi 4 60",
  "bình hành 5 3 60",
  "thang cân 6 3 2",
  "lục giác đều 2",
  "y = x^2 - 2x - 1",
  "y = sin(x) x từ -pi đến 2pi",
  "hình lập phương 3",
  "hình hộp 4 3 2",
  "chóp tứ giác đều 4 3",
  "chóp tam giác đều 4 3",
  "lăng trụ tam giác đều 3 4",
  "hình nón 2 4",
  "hình trụ 2 4",
  "hình cầu 2.5",
  "tứ diện vuông 3 3 3",
] as const;

const NAME = "([A-Z][A-Za-z0-9]*'*)";

export function runCommand(input: string): CommandResult {
  const text = input.trim();

  if (!text) {
    return { message: "Nhập lệnh, ví dụ A(1; √3) hoặc tam giác đều 4", ok: false };
  }

  return runPointCommand(text) ?? runRatioCommand(text) ?? runGraphCommand(text) ?? runShapeCommand(text) ?? runSolidCommand(text) ?? runRoundSolidCommand(text) ?? {
    message: `Không hiểu lệnh "${text}". Thử: ${COMMAND_EXAMPLES.slice(0, 4).join(" · ")}`,
    ok: false,
  };
}

/* ------------------------------------------------------------------------ */
/* Helpers                                                                   */
/* ------------------------------------------------------------------------ */

function store() {
  return useGeometryStore.getState();
}

function findPointByName(name: string): PointObject | null {
  return (
    Object.values(store().objects).find(
      (object): object is PointObject => object.type === "point" && object.name === name,
    ) ?? null
  );
}

/** Exact expression for a computed coordinate (√3/2 from 0.866025…), if it has one. */
function exactFor(value: number): { readonly expression?: string; readonly value: number } {
  const nice = recognizeNiceNumber(value, 1e-7);

  return nice && !isPlainNumber(nice.expression) ? { expression: nice.expression, value: nice.value } : { value };
}

function freePoint(
  x: number,
  y: number,
  objects: GeometryObjectRecord,
  options: { readonly name?: string | undefined; readonly exactX?: string | undefined; readonly exactY?: string | undefined } = {},
): PointObject {
  const ex = options.exactX ? { expression: options.exactX, value: x } : exactFor(x);
  const ey = options.exactY ? { expression: options.exactY, value: y } : exactFor(y);
  const base = createNamedFreePoint({ x: ex.value, y: ey.value }, objects);
  const name = options.name ?? base.name ?? getNextPointName(objects);

  return {
    ...base,
    exactX: ex.expression,
    exactY: ey.expression,
    id: options.name ? `point-${name.toLowerCase()}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}` : base.id,
    name,
  };
}

function polygonOf(points: readonly PointObject[]): PolygonObject {
  const now = Date.now();
  const pointIds = points.map((point) => point.id);

  return {
    closed: true,
    createdAt: now,
    dependencies: pointIds,
    dependents: [],
    id: `polygon-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    locked: false,
    name: points.map((point) => point.name).join(""),
    pointIds,
    style: { ...DEFAULT_GEOMETRY_STYLE, fill: "transparent", fillOpacity: 0, stroke: "#0b0f14", strokeOpacity: 1, strokeWidth: 2 },
    type: "polygon",
    updatedAt: now,
    visible: true,
  };
}

function commit(description: string, objects: readonly GeometryObject[]): void {
  const geometry = store();

  geometry.beginHistoryTransaction("create", description);
  tagStep(objects).forEach((object) => geometry.addObject(object));
  geometry.commitHistoryTransaction();
  // Select the shape itself (the polygon), or the single new point.
  geometry.setSelectedObjects([objects[objects.length - 1]!.id]);
}

function number(text: string | undefined): number | null {
  return text === undefined ? null : evaluateExpression(text);
}

/** For solids.ts: current objects, a named free point (exact coords kept), one-undo commit. */
export function currentObjects(): GeometryObjectRecord {
  return store().objects;
}

export function freePointAt(x: number, y: number, objects: GeometryObjectRecord, name: string): PointObject {
  return freePoint(clean(x), clean(y), objects, { name });
}

export function commitObjects(description: string, objects: readonly GeometryObject[]): void {
  commit(description, objects);
}

/* ------------------------------------------------------------------------ */
/* A(1; √3)                                                                  */
/* ------------------------------------------------------------------------ */

function runPointCommand(text: string): CommandResult | null {
  const match = new RegExp(`^(?:${NAME}\\s*=?\\s*)?\\(\\s*(.+)\\s*\\)$`).exec(text);

  if (!match) {
    return null;
  }

  const name = match[1];
  const body = match[2]!;
  const parts = body.includes(";") ? body.split(";") : splitTopLevelComma(body);

  if (parts.length !== 2) {
    return { message: "Tọa độ cần 2 giá trị, ví dụ A(1; √3)", ok: false };
  }

  const [xText, yText] = parts.map((part) => part.trim()) as [string, string];
  const x = evaluateExpression(xText);
  const y = evaluateExpression(yText);

  if (x === null || y === null) {
    return { message: `Không đọc được tọa độ "${body}"`, ok: false };
  }

  if (name && findPointByName(name)) {
    return { message: `Đã có điểm ${name}. Đổi tên hoặc sửa tọa độ trong Inspector.`, ok: false };
  }

  const objects = store().objects;
  const point = freePoint(x, y, objects, {
    exactX: isPlainNumber(xText) ? undefined : normalizeExpression(xText),
    exactY: isPlainNumber(yText) ? undefined : normalizeExpression(yText),
    ...(name ? { name } : {}),
  });

  commit(`Điểm ${point.name}`, [point]);
  return { message: `Đã tạo ${point.name}(${xText}; ${yText})`, ok: true };
}

/** "1,2" -> ["1","2"]; "sqrt(2),3" -> ["sqrt(2)","3"]; ignores commas inside parentheses. */
function splitTopLevelComma(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";

  for (const char of text) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;

    if (char === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += char;
    }
  }

  parts.push(current);
  return parts;
}

/* ------------------------------------------------------------------------ */
/* M chia AB 1:2                                                             */
/* ------------------------------------------------------------------------ */

function runRatioCommand(text: string): CommandResult | null {
  const match = new RegExp(`^${NAME}\\s+chia\\s+(ngoài\\s+|ngoai\\s+|trong\\s+)?${NAME}${NAME}\\s+(?:theo\\s+)?(?:tỉ số\\s+|ti so\\s+)?([^:]+):([^:]+)$`, "i").exec(text)
    ?? new RegExp(`^${NAME}\\s*=\\s*${NAME}${NAME}\\s*\\(\\s*([^:]+):([^:]+)\\)$`).exec(text);

  if (!match) {
    return null;
  }

  const isRatioForm = match.length === 7;
  const name = match[1]!;
  const external = isRatioForm && /ngo/i.test(match[2] ?? "");
  const aName = isRatioForm ? match[3]! : match[2]!;
  const bName = isRatioForm ? match[4]! : match[3]!;
  const m = number(isRatioForm ? match[5] : match[4]);
  const n = number(isRatioForm ? match[6] : match[5]);
  const a = findPointByName(aName);
  const b = findPointByName(bName);

  if (!a || !b) {
    return { message: `Không tìm thấy điểm ${!a ? aName : bName}`, ok: false };
  }

  if (m === null || n === null || m <= 0 || n <= 0 || (external && Math.abs(m - n) < 1e-12)) {
    return { message: "Tỉ số m:n cần m, n > 0 (chia ngoài thì m ≠ n)", ok: false };
  }

  if (findPointByName(name)) {
    return { message: `Đã có điểm ${name}`, ok: false };
  }

  // AM : MB = m : n  ->  M = A + t·(B − A), t = m/(m+n) (in) or m/(m−n) (out)
  const t = external ? m / (m - n) : m / (m + n);
  const objects = store().objects;
  const point = createNamedDerivedPoint(
    { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) },
    objects,
    { centerPointId: a.id, factor: t, pointId: b.id, type: "dilate-point" },
    { namePrefix: name },
  );

  commit(`Điểm ${name} chia ${aName}${bName}`, [point]);
  return {
    message: `${name} chia ${external ? "ngoài " : ""}${aName}${bName}: ${aName}${name}:${name}${bName} = ${match[isRatioForm ? 5 : 4]}:${match[isRatioForm ? 6 : 5]}`,
    ok: true,
  };
}

/* ------------------------------------------------------------------------ */
/* y = f(x)   [x từ a đến b]                                                  */
/* ------------------------------------------------------------------------ */

function runGraphCommand(text: string): CommandResult | null {
  const match = /^(?:y|f\s*\(\s*x\s*\))\s*=\s*(.+?)(?:\s*(?:,|;)?\s*(?:x\s*(?:từ|tu|in|∈)\s*\[?\s*(.+?)\s*(?:đến|den|;|,)\s*(.+?)\]?))?$/i.exec(text);

  if (!match) {
    return null;
  }

  const xMin = match[2] ? number(match[2]) : -5;
  const xMax = match[3] ? number(match[3]) : 5;

  if (xMin === null || xMax === null) {
    return { message: "Không đọc được khoảng x", ok: false };
  }

  let created: GeometryObject | null = null;
  const error = createFunctionGraph(match[1]!, xMin, xMax, (graph) => {
    created = graph;
  });

  if (error || !created) {
    return { message: error ?? "Không vẽ được đồ thị", ok: false };
  }

  commit("Đồ thị hàm số", [created]);
  return { message: `Đã vẽ y = ${match[1]} trên [${xMin}; ${xMax}]`, ok: true };
}

/* ------------------------------------------------------------------------ */
/* Shapes                                                                    */
/* ------------------------------------------------------------------------ */

type ShapeBuilder = (values: readonly number[]) => readonly (readonly [number, number])[] | string;

const deg = (degrees: number) => (degrees * Math.PI) / 180;

const regular = (sides: number) => (values: readonly number[]) => {
  const side = values[0] ?? 2;
  const radius = side / (2 * Math.sin(Math.PI / sides));
  const start = -Math.PI / 2 - Math.PI / sides;

  return Array.from({ length: sides }, (_, index) => {
    const angle = start + (2 * Math.PI * index) / sides;
    return [radius * Math.cos(angle), radius * Math.sin(angle)] as const;
  });
};

/** Shape name -> [builder, usage]. Vertices are listed counter-clockwise from the bottom left. */
export const SHAPES: Record<string, readonly [ShapeBuilder, string]> = {
  "bình hành": [
    ([a = 5, b = 3, angle = 60]) => [[0, 0], [a, 0], [a + b * Math.cos(deg(angle)), b * Math.sin(deg(angle))], [b * Math.cos(deg(angle)), b * Math.sin(deg(angle))]],
    "bình hành <cạnh đáy> <cạnh bên> <góc>",
  ],
  "chữ nhật": [([a = 5, b = 3]) => [[0, 0], [a, 0], [a, b], [0, b]], "chữ nhật <dài> <rộng>"],
  "hình vuông": [([a = 3]) => [[0, 0], [a, 0], [a, a], [0, a]], "hình vuông <cạnh>"],
  "lục giác đều": [regular(6), "lục giác đều <cạnh>"],
  "ngũ giác đều": [regular(5), "ngũ giác đều <cạnh>"],
  "tam giác cân": [([base = 6, height = 4]) => [[0, 0], [base, 0], [base / 2, height]], "tam giác cân <đáy> <chiều cao>"],
  "tam giác đều": [([a = 4]) => [[0, 0], [a, 0], [a / 2, (a * Math.sqrt(3)) / 2]], "tam giác đều <cạnh>"],
  "tam giác vuông": [([a = 3, b = 4]) => [[0, 0], [a, 0], [0, b]], "tam giác vuông <cạnh góc vuông 1> <cạnh góc vuông 2> (vuông tại đỉnh đầu)"],
  "tam giác": [([a = 5, b = 4, angle = 60]) => [[0, 0], [a, 0], [b * Math.cos(deg(angle)), b * Math.sin(deg(angle))]], "tam giác <AB> <AC> <góc A>"],
  "thang cân": [
    ([big = 6, small = 3, height = 2]) =>
      small >= big ? "Đáy lớn phải lớn hơn đáy nhỏ" : [[0, 0], [big, 0], [(big + small) / 2, height], [(big - small) / 2, height]],
    "thang cân <đáy lớn> <đáy nhỏ> <chiều cao>",
  ],
  "thang vuông": [
    ([big = 6, small = 3, height = 3]) => [[0, 0], [big, 0], [small, height], [0, height]],
    "thang vuông <đáy lớn> <đáy nhỏ> <chiều cao>",
  ],
  thoi: [([a = 4, angle = 60]) => [[0, 0], [a, 0], [a + a * Math.cos(deg(angle)), a * Math.sin(deg(angle))], [a * Math.cos(deg(angle)), a * Math.sin(deg(angle))]], "thoi <cạnh> <góc>"],
};

const SHAPE_ALIASES: Record<string, string> = {
  "binh hanh": "bình hành",
  "chu nhat": "chữ nhật",
  "hinh binh hanh": "bình hành",
  "hinh chu nhat": "chữ nhật",
  "hinh thang can": "thang cân",
  "hinh thoi": "thoi",
  "hinh vuong": "hình vuông",
  "luc giac deu": "lục giác đều",
  "ngu giac deu": "ngũ giác đều",
  "tam giac": "tam giác",
  "tam giac can": "tam giác cân",
  "tam giac deu": "tam giác đều",
  "tam giac vuong": "tam giác vuông",
  "thang can": "thang cân",
  "vuong": "hình vuông",
};

const stripAccents = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");

function runShapeCommand(text: string): CommandResult | null {
  const lowered = text.toLowerCase().replace(/^hình\s+(?!vuông)/, "").replace(/\s+/g, " ");
  const keys = Object.keys(SHAPES).sort((a, b) => b.length - a.length);
  let key = keys.find((candidate) => lowered === candidate || lowered.startsWith(`${candidate} `));

  if (!key) {
    const plain = stripAccents(lowered);
    const alias = Object.keys(SHAPE_ALIASES)
      .sort((a, b) => b.length - a.length)
      .find((candidate) => plain === candidate || plain.startsWith(`${candidate} `));

    if (!alias) {
      return null;
    }

    key = SHAPE_ALIASES[alias]!;
    return createShape(key, plain.slice(alias.length));
  }

  return createShape(key, lowered.slice(key.length));
}

export function createShape(key: string, argumentText = ""): CommandResult {
  const shape = SHAPES[key];

  if (!shape) {
    return { message: `Không có hình "${key}"`, ok: false };
  }

  const values = argumentText.trim() ? argumentText.trim().split(/\s+/).map((part) => evaluateExpression(part)) : [];

  if (values.some((value) => value === null || value <= 0)) {
    return { message: `Kích thước không hợp lệ. Cú pháp: ${shape[1]}`, ok: false };
  }

  const vertices = shape[0](values as number[]);

  if (typeof vertices === "string") {
    return { message: vertices, ok: false };
  }

  // Place the shape near the origin, with a free name for each vertex.
  // If the page already has points, put the new shape to their right on whole units.
  let objects = { ...store().objects };
  const existing = Object.values(objects).filter((object): object is PointObject => object.type === "point");
  const minX = Math.min(...vertices.map(([x]) => x));
  const minY = Math.min(...vertices.map(([, y]) => y));
  const startX = existing.length > 0 ? Math.ceil(Math.max(...existing.map((point) => point.x)) + 1) : 0;
  const startY = existing.length > 0 ? Math.round(Math.min(...existing.map((point) => point.y))) : 0;
  const shiftX = startX - minX;
  const shiftY = startY - minY;
  const points: PointObject[] = [];

  for (const [x, y] of vertices) {
    const point = freePoint(clean(x + shiftX), clean(y + shiftY), objects, { name: getNextPointName(objects) });
    points.push(point);
    objects = { ...objects, [point.id]: point };
  }

  const polygon = polygonOf(points);
  commit(`Hình ${key}`, [...points, polygon]);
  return { message: `Đã vẽ ${key} ${polygon.name}`, ok: true };
}

/** Remove floating noise: 2.0000000000000004 -> 2. */
function clean(value: number): number {
  const rounded = Math.round(value * 1e9) / 1e9;
  return Object.is(rounded, -0) ? 0 : rounded;
}
