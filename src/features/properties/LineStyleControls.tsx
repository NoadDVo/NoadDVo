import type { ArrowTip, GeometryObject, GeometryStyle, PathLabel } from "../../core/geometry/types";
import { Field, SelectInput, TextInput } from "./PropertyInspectorFields";

export const ARROW_TIP_LABELS: Record<ArrowTip, string> = {
  none: "Không",
  stealth: "Nhọn (Stealth)",
  latex: "LaTeX",
  triangle: "Tam giác",
  bar: "Vạch |",
  circle: "Chấm tròn",
};

const PRESETS: readonly { readonly label: string; readonly title: string; readonly start: ArrowTip; readonly end: ArrowTip }[] = [
  { label: "—", title: "Không mũi tên", start: "none", end: "none" },
  { label: "→", title: "Mũi tên cuối", start: "none", end: "stealth" },
  { label: "←", title: "Mũi tên đầu", start: "stealth", end: "none" },
  { label: "↔", title: "Hai đầu (như vectơ hai đầu)", start: "stealth", end: "stealth" },
  { label: "|—|", title: "Đo độ dài: vạch hai đầu", start: "bar", end: "bar" },
];

type LinearObject = Extract<GeometryObject, { readonly type: "segment" | "line" | "ray" }>;

export function isLinearObject(object: GeometryObject): object is LinearObject {
  return object.type === "segment" || object.type === "line" || object.type === "ray";
}

/** Arrow tips for segments, rays and lines (TikZ arrows.meta). */
export function ArrowTipControls({ object, updateStyle }: { readonly object: GeometryObject; readonly updateStyle: (patch: Partial<GeometryStyle>) => void }) {
  const start = object.style.arrowStart ?? "none";
  const end = object.style.arrowEnd ?? "none";

  return (
    <>
      <div className="grid gap-1.5">
        <span className="text-[11px] font-bold uppercase tracking-wider text-arctic-muted" id="arrow-presets-label">Đầu mũi tên</span>
        <div aria-labelledby="arrow-presets-label" className="flex gap-1" role="group">
          {PRESETS.map((preset) => {
            const active = preset.start === start && preset.end === end;
            return (
              <button
                aria-label={preset.title}
                aria-pressed={active}
                className={`h-8 flex-1 rounded-control border text-sm font-semibold ${active ? "border-arctic-active bg-arctic-active text-arctic-surface" : "border-arctic-border bg-arctic-surface text-arctic-text hover:bg-arctic-raised"}`}
                key={preset.label}
                onClick={() => updateStyle({ arrowStart: preset.start, arrowEnd: preset.end })}
                title={preset.title}
                type="button"
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Đầu (điểm 1)">
          <SelectInput aria-label="Mũi tên ở đầu" onChange={(event) => updateStyle({ arrowStart: event.target.value as ArrowTip })} value={start}>
            {Object.entries(ARROW_TIP_LABELS).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </SelectInput>
        </Field>
        <Field label="Cuối (điểm 2)">
          <SelectInput aria-label="Mũi tên ở cuối" onChange={(event) => updateStyle({ arrowEnd: event.target.value as ArrowTip })} value={end}>
            {Object.entries(ARROW_TIP_LABELS).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </SelectInput>
        </Field>
      </div>
    </>
  );
}

const POSITIONS: readonly { readonly value: number; readonly label: string }[] = [
  { value: 0.1, label: "Gần đầu" },
  { value: 0.25, label: "1/4" },
  { value: 0.5, label: "Giữa" },
  { value: 0.75, label: "3/4" },
  { value: 0.9, label: "Gần cuối" },
];

/** Text along a segment / ray / line / vector — TikZ `node[pos, above, sloped]`. */
export function PathLabelControls({
  object,
  updateSelected,
}: {
  readonly object: GeometryObject;
  readonly updateSelected: (updater: (object: GeometryObject) => GeometryObject) => void;
}) {
  if (!(isLinearObject(object) || object.type === "vector")) return null;

  const label: PathLabel = object.pathLabel ?? { text: "", pos: 0.5, side: "above", sloped: true };
  const set = (patch: Partial<PathLabel>) =>
    updateSelected((current) =>
      isLinearObject(current) || current.type === "vector"
        ? ({ ...current, pathLabel: { ...label, ...(current.pathLabel ?? {}), ...patch }, updatedAt: Date.now() } as GeometryObject)
        : current,
    );

  return (
    <div className="mt-2 space-y-2 rounded-control border border-arctic-border p-2">
      <div className="text-xs font-semibold text-arctic-muted">Chữ trên đường</div>
      <Field label="Nội dung">
        <TextInput
          aria-label="Chữ trên đường"
          data-math-field="true"
          onChange={(event) => set({ text: event.target.value })}
          placeholder="vd: a, 2√3, d₁, $x+1$, đường kính"
          value={label.text}
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Vị trí">
          <SelectInput aria-label="Vị trí chữ" onChange={(event) => set({ pos: Number(event.target.value) })} value={POSITIONS.some((p) => p.value === label.pos) ? label.pos : 0.5}>
            {POSITIONS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </SelectInput>
        </Field>
        <Field label="Phía">
          <SelectInput aria-label="Phía của chữ" onChange={(event) => set({ side: event.target.value as PathLabel["side"] })} value={label.side}>
            <option value="above">Phía trên</option>
            <option value="below">Phía dưới</option>
            <option value="on">Đè lên đường</option>
          </SelectInput>
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm text-arctic-text">
        <input checked={label.sloped} onChange={(event) => set({ sloped: event.target.checked })} type="checkbox" />
        Xoay chữ theo đường (sloped)
      </label>
    </div>
  );
}
