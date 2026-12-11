import type { DashStyle, GeometryObject, GeometryStyle } from "../../core/geometry";
import {
  clamp,
  DASH_LABELS,
  dashOptions,
  Field,
  parseNumber,
  Section,
  SelectInput,
  TextInput,
  patternOptions,
  PATTERN_LABELS,
} from "./PropertyInspectorFields";
import { TextAppearanceControls } from "./TextAppearanceControls";
import { VectorArrowControls } from "./VectorArrowControls";
import { ArrowTipControls, isLinearObject, PathLabelControls } from "./LineStyleControls";

type AppearancePanelProps = {
  readonly object: GeometryObject;
  readonly updateSelected: (updater: (object: GeometryObject) => GeometryObject) => void;
  readonly updateStyle: (patch: Partial<GeometryStyle>) => void;
};

const FILLABLE = new Set(["circle", "polygon", "region", "area", "ellipse", "arc", "elliptical-arc", "solid", "curve", "polynomial"]);

export function AppearancePanel({
  object,
  updateSelected,
  updateStyle,
}: AppearancePanelProps) {
  const fillable = FILLABLE.has(object.type);

  return (
    <Section title="Hiển thị">
      <div className={fillable ? "grid grid-cols-2 gap-2" : "grid gap-2"}>
        <Field label="Màu nét">
          <TextInput
            onChange={(event) => updateStyle({ stroke: event.target.value })}
            type="color"
            value={object.style.stroke}
          />
        </Field>
        {fillable ? <Field label="Màu tô">
          <TextInput
            onChange={(event) => {
              const updates: any = { fill: event.target.value };
              if (object.style.fillOpacity === 0 && event.target.value !== "transparent" && event.target.value !== "#000000") {
                updates.fillOpacity = 0.2;
              } else if (object.style.fillOpacity === 0 && object.style.fill === "transparent") {
                 updates.fillOpacity = 0.2;
              }
              updateStyle(updates);
            }}
            type="color"
            value={object.style.fill === "transparent" ? "#000000" : object.style.fill}
          />
        </Field> : null}
      </div>
      <Field label="Độ dày nét">
        <TextInput
          min={1}
          onChange={(event) =>
            updateStyle({
              strokeWidth: Math.max(
                1,
                parseNumber(event.target.value, object.style.strokeWidth),
              ),
            })
          }
          step={0.25}
          type="number"
          value={object.style.strokeWidth}
        />
      </Field>
      <div className={fillable ? "grid grid-cols-2 gap-2" : "grid gap-2"}>
        <Field label="Độ đậm nét">
          <TextInput
            max={1}
            min={0}
            onChange={(event) =>
              updateStyle({
                strokeOpacity: clamp(
                  parseNumber(event.target.value, object.style.strokeOpacity),
                  0,
                  1,
                ),
              })
            }
            step={0.05}
            type="range"
            value={object.style.strokeOpacity}
          />
        </Field>
        {fillable ? <Field label="Độ đậm tô">
          <TextInput
            max={1}
            min={0}
            onChange={(event) =>
              updateStyle({
                fillOpacity: clamp(
                  parseNumber(event.target.value, object.style.fillOpacity),
                  0,
                  1,
                ),
              })
            }
            step={0.05}
            type="range"
            value={object.style.fillOpacity}
          />
        </Field> : null}
      </div>
      {object.type !== "point" && object.type !== "text" && object.type !== "image" && object.type !== "slider" ? (
      <Field label="Kiểu nét">
        <SelectInput
          onChange={(event) => updateStyle({ dash: event.target.value as DashStyle })}
          value={object.style.dash}
        >
          {dashOptions.map((dash) => (
            <option key={dash} value={dash}>
              {DASH_LABELS[dash]}
            </option>
          ))}
        </SelectInput>
      </Field>
      ) : null}
      {object.type === "point" && (
        <Field label="Cỡ điểm">
          <TextInput
            min={1}
            onChange={(event) =>
              updateStyle({
                pointSize: Math.max(
                  1,
                  parseNumber(event.target.value, object.style.pointSize),
                ),
              })
            }
            step={0.5}
            type="number"
            value={object.style.pointSize}
          />
        </Field>
      )}
      {isLinearObject(object) && <ArrowTipControls object={object} updateStyle={updateStyle} />}
      {object.type === "vector" && (
        <VectorArrowControls object={object} updateSelected={updateSelected} />
      )}
      <PathLabelControls object={object} updateSelected={updateSelected} />
      {object.type === "text" && (
        <TextAppearanceControls object={object} updateSelected={updateSelected} />
      )}
      {(object.type === "circle" || object.type === "polygon" || object.type === "region" || object.type === "area" || object.type === "ellipse") && (
        <>
          <Field label="Kiểu hoa văn">
            <SelectInput
              onChange={(event) => {
                const updates: any = { pattern: { ...(object.style.pattern ?? { type: "none", density: 0.5, size: 10 }), type: event.target.value as any } };
                if (object.style.fillOpacity === 0 && event.target.value !== "none") {
                  updates.fillOpacity = 0.2;
                }
                updateStyle(updates);
              }}
              value={object.style.pattern?.type ?? "none"}
            >
              {patternOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {PATTERN_LABELS[opt]}
                </option>
              ))}
            </SelectInput>
          </Field>
          {object.style.pattern?.type && object.style.pattern.type !== "none" && (
            <>
              <Field label="Màu hoa văn">
                <TextInput
                  onChange={(event) =>
                    updateStyle({
                      pattern: {
                        ...(object.style.pattern ?? { type: "none", density: 0.5, size: 10 }),
                        color: event.target.value,
                      }
                    })
                  }
                  type="color"
                  value={object.style.pattern?.color ?? "#000000"}
                />
              </Field>
              {object.style.pattern.type !== "hatch" && object.style.pattern.type !== "crosshatch" && (
                <div className="grid grid-cols-2 gap-2">
                <Field label="Mật độ">
                  <TextInput
                  max={1}
                  min={0.1}
                  onChange={(event) =>
                    updateStyle({
                      pattern: {
                        ...(object.style.pattern ?? { type: "none", density: 0.5, size: 10 }),
                        density: clamp(parseNumber(event.target.value, object.style.pattern?.density ?? 0.5), 0.1, 1),
                      }
                    })
                  }
                  step={0.1}
                  type="number"
                  value={object.style.pattern?.density ?? 0.5}
                />
              </Field>
              <Field label="Cỡ hoa văn">
                <TextInput
                  min={1}
                  onChange={(event) =>
                    updateStyle({
                      pattern: {
                        ...(object.style.pattern ?? { type: "none", density: 0.5, size: 10 }),
                        size: Math.max(1, parseNumber(event.target.value, object.style.pattern?.size ?? 10)),
                      }
                    })
                  }
                  step={1}
                  type="number"
                  value={object.style.pattern?.size ?? 10}
                />
              </Field>
                </div>
              )}
            </>
          )}
          {(object.style.pattern?.type === "hatch" || object.style.pattern?.type === "crosshatch") && (
            <div className="grid grid-cols-3 gap-2">
              <Field label="Góc">
                <TextInput
                  max={180}
                  min={0}
                  onChange={(event) =>
                    updateStyle({
                      pattern: {
                        ...(object.style.pattern ?? { type: "hatch", density: 0.5, size: 10 }),
                        angle: clamp(parseNumber(event.target.value, object.style.pattern?.angle ?? 45), 0, 180),
                      }
                    })
                  }
                  step={5}
                  type="number"
                  value={object.style.pattern?.angle ?? 45}
                />
              </Field>
              <Field label="Khoảng cách">
                <TextInput
                  max={2}
                  min={0.1}
                  onChange={(event) =>
                    updateStyle({
                      pattern: {
                        ...(object.style.pattern ?? { type: "hatch", density: 0.5, size: 10 }),
                        spacing: clamp(parseNumber(event.target.value, object.style.pattern?.spacing ?? 0.2), 0.1, 2),
                      }
                    })
                  }
                  step={0.05}
                  type="number"
                  value={object.style.pattern?.spacing ?? 0.2}
                />
              </Field>
              <Field label="Độ dày">
                <TextInput
                  max={2}
                  min={0.1}
                  onChange={(event) =>
                    updateStyle({
                      pattern: {
                        ...(object.style.pattern ?? { type: "hatch", density: 0.5, size: 10 }),
                        lineWidth: clamp(parseNumber(event.target.value, object.style.pattern?.lineWidth ?? 0.4), 0.1, 2),
                      }
                    })
                  }
                  step={0.1}
                  type="number"
                  value={object.style.pattern?.lineWidth ?? 0.4}
                />
              </Field>
            </div>
          )}
        </>
      )}
    </Section>
  );
}
