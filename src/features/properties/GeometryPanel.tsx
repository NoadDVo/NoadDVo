import {
  EPSILON,
  angleDegrees,
  distance,
  getArcGeometry,
  getRegionArea,
  isRightAngle,
  polygonArea,
  getEllipticalArcGeometry,
  type GeometryObject,
} from "../../core/geometry";
import { TextAnnotationPanel } from "./TextAnnotationPanel";
import {
  evaluateExpression,
  exactIfCurrent,
  isPlainNumber,
  niceCoordinate,
  normalizeExpression,
  prettyExpression,
  formatMeasure,
} from "../../core/geometry/exactNumber";
import { useEffect, useState } from "react";
import {
  Field,
  formatNumber,
  getCircleRadius,
  getPoint,
  parseNumber,
  Readout,
  SelectInput,
  Section,
  TextInput,
  ToggleRow,
} from "./PropertyInspectorFields";

type GeometryPanelProps = {
  readonly object: GeometryObject;
  readonly objects: Record<string, GeometryObject>;
  readonly updateSelected: (updater: (object: GeometryObject) => GeometryObject) => void;
};

export function GeometryPanel({
  object,
  objects,
  updateSelected,
}: GeometryPanelProps) {
  if (object.type === "point") {
    return <PointGeometry object={object} objects={objects} updateSelected={updateSelected} />;
  }

  if (object.type === "circle") {
    return (
      <CircleGeometry
        object={object}
        objects={objects}
        updateSelected={updateSelected}
      />
    );
  }

  if (object.type === "polygon") {
    const vertices = object.pointIds
      .map((pointId) => getPoint(objects, pointId))
      .filter((point): point is NonNullable<ReturnType<typeof getPoint>> => Boolean(point));
    const perimeter = vertices.reduce((sum, point, index) => {
      const next = vertices[(index + 1) % vertices.length];

      return next ? sum + distance(point, next) : sum;
    }, 0);

    return (
      <Section title="Hình học">
        <Readout label="Chu vi" value={formatNumber(perimeter)} />
        <Readout label="Diện tích" value={formatNumber(Math.abs(polygonArea(vertices)))} />
      </Section>
    );
  }

  const pointName = (id: string) => getPoint(objects, id)?.name || "?";

  if (object.type === "line") {
    return (
      <Section title="Hình học">
        <Readout label="Đường thẳng đi qua" value={`${pointName(object.pointAId)}, ${pointName(object.pointBId)}`} />
      </Section>
    );
  }

  if (object.type === "ray") {
    return (
      <Section title="Hình học">
        <Readout label="Tia" value={`Gốc ${pointName(object.startPointId)}, đi qua ${pointName(object.throughPointId)}`} />
      </Section>
    );
  }

  if (object.type === "vector") {
    const start = getPoint(objects, object.startPointId);
    const end = getPoint(objects, object.endPointId);

    return (
      <Section title="Hình học">
        <Readout label="Vectơ" value={`${pointName(object.startPointId)}${pointName(object.endPointId)}`} />
        {start && end ? <Readout label="Độ dài" value={formatMeasure(distance(start, end), 3).text} /> : null}
      </Section>
    );
  }

  if (object.type === "segment") {
    const start = getPoint(objects, object.startPointId);
    const end = getPoint(objects, object.endPointId);
    const length = start && end ? Math.hypot(end.x - start.x, end.y - start.y) : null;

    return (
      <Section title="Hình học">
        <Readout label="Đoạn" value={`${start?.name ?? "?"}${end?.name ?? "?"}`} />
        {length !== null ? <Readout label="Độ dài" value={formatMeasure(length, 3).text} /> : null}
        <EqualMarkField
          kind="segment"
          value={object.equalMark}
          onChange={(equalMark) =>
            updateSelected((current) => (current.type === "segment" ? { ...current, equalMark, updatedAt: Date.now() } : current))
          }
        />
      </Section>
    );
  }

  if (object.type === "angle") {
    return (
      <AngleGeometry
        object={object}
        objects={objects}
        updateSelected={updateSelected}
      />
    );
  }

  if (object.type === "arc") {
    const arc = getArcGeometry(object, objects);

    return (
      <Section title="Hình học">
        <Readout label="Cung" value={`Tâm ${pointName(object.centerPointId)}, từ ${pointName(object.startPointId)} đến ${pointName(object.endPointId)}`} />
        <Readout label="Bán kính" value={arc ? formatMeasure(arc.radius, 3).text : "Chưa xác định"} />
      </Section>
    );
  }

  if (object.type === "elliptical-arc") {
    const ellipticalArc = getEllipticalArcGeometry(object, objects);

    return (
      <Section title="Hình học">
        <Readout label="Cung elip" value={`Tâm ${pointName(object.centerPointId)}, từ ${pointName(object.startPointId)} đến ${pointName(object.endPointId)}`} />
        <Readout label="Bán trục ngang" value={ellipticalArc ? formatNumber(ellipticalArc.rx) : "Chưa xác định"} />
        <Field label="Bán trục đứng">
          <TextInput
            onChange={(event) =>
              updateSelected((current) =>
                current.type === "elliptical-arc"
                  ? {
                      ...current,
                      updatedAt: Date.now(),
                      ry: parseNumber(event.target.value, current.ry),
                    }
                  : current,
              )
            }
            step={0.1}
            type="number"
            value={object.ry}
          />
        </Field>
      </Section>
    );
  }

  if (object.type === "region") {
    const area = getRegionArea(object, objects);

    return (
      <Section title="Hình học">
        <Readout label="Diện tích" value={area === null ? "Chưa xác định" : formatNumber(area)} />
      </Section>
    );
  }

  if (object.type === "text") {
    return (
      <TextAnnotationPanel
        object={object}
        objects={objects}
        updateSelected={updateSelected}
      />
    );
  }

  if (object.type === "image") {
    return <ImageGeometry object={object} updateSelected={updateSelected} />;
  }

  if (object.type === "slider") {
    return <SliderGeometry object={object as import("../../core/geometry").SliderObject} updateSelected={updateSelected} />;
  }

  return null;
}

/** Object types that show a "Hình học" section (others skip it entirely). */
export function hasGeometrySection(object: GeometryObject): boolean {
  return ["point", "circle", "polygon", "line", "ray", "vector", "segment", "angle", "arc", "elliptical-arc", "region", "text", "image", "slider"].includes(object.type);
}

function ImageGeometry({
  object,
  updateSelected,
}: Pick<GeometryPanelProps, "updateSelected"> & {
  readonly object: Extract<GeometryObject, { readonly type: "image" }>;
}) {
  return (
    <Section title="Hình học">
      <div className="grid grid-cols-2 gap-2">
        <Field label="X">
          <TextInput
            onChange={(event) =>
              updateSelected((current) =>
                current.type === "image"
                  ? {
                      ...current,
                      updatedAt: Date.now(),
                      x: parseNumber(event.target.value, current.x),
                    }
                  : current,
              )
            }
            step={0.1}
            type="number"
            value={object.x}
          />
        </Field>
        <Field label="Y">
          <TextInput
            onChange={(event) =>
              updateSelected((current) =>
                current.type === "image"
                  ? {
                      ...current,
                      updatedAt: Date.now(),
                      y: parseNumber(event.target.value, current.y),
                    }
                  : current,
              )
            }
            step={0.1}
            type="number"
            value={object.y}
          />
        </Field>
        <Field label="Chiều rộng">
          <TextInput
            min={EPSILON}
            onChange={(event) =>
              updateSelected((current) =>
                current.type === "image"
                  ? {
                      ...current,
                      updatedAt: Date.now(),
                      width: Math.max(EPSILON, parseNumber(event.target.value, current.width)),
                    }
                  : current,
              )
            }
            step={0.1}
            type="number"
            value={object.width}
          />
        </Field>
        <Field label="Chiều cao">
          <TextInput
            min={EPSILON}
            onChange={(event) =>
              updateSelected((current) =>
                current.type === "image"
                  ? {
                      ...current,
                      height: Math.max(EPSILON, parseNumber(event.target.value, current.height)),
                      updatedAt: Date.now(),
                    }
                  : current,
              )
            }
            step={0.1}
            type="number"
            value={object.height}
          />
        </Field>
      </div>
      <Field label="Độ đậm">
        <TextInput
          max={1}
          min={0}
          onChange={(event) =>
            updateSelected((current) =>
              current.type === "image"
                ? {
                    ...current,
                    opacity: Math.min(1, Math.max(0, parseNumber(event.target.value, current.opacity))),
                    updatedAt: Date.now(),
                  }
                : current,
            )
          }
          step={0.05}
          type="number"
          value={object.opacity}
        />
      </Field>
    </Section>
  );
}

function SliderGeometry({
  object,
  updateSelected,
}: Pick<GeometryPanelProps, "updateSelected"> & {
  readonly object: Extract<GeometryObject, { readonly type: "slider" }>;
}) {
  return (
    <Section title="Thanh trượt">
      <div className="grid grid-cols-2 gap-2 mb-2">
        <Field label="Nhỏ nhất">
          <TextInput
            onChange={(event) =>
              updateSelected((current) =>
                current.type === "slider"
                  ? {
                      ...current,
                      updatedAt: Date.now(),
                      min: parseNumber(event.target.value, current.min),
                    }
                  : current,
              )
            }
            step={0.1}
            type="number"
            value={object.min}
          />
        </Field>
        <Field label="Lớn nhất">
          <TextInput
            onChange={(event) =>
              updateSelected((current) =>
                current.type === "slider"
                  ? {
                      ...current,
                      updatedAt: Date.now(),
                      max: parseNumber(event.target.value, current.max),
                    }
                  : current,
              )
            }
            step={0.1}
            type="number"
            value={object.max}
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-2 mb-2">
        <Field label="Bước">
          <TextInput
            onChange={(event) =>
              updateSelected((current) =>
                current.type === "slider"
                  ? {
                      ...current,
                      updatedAt: Date.now(),
                      step: parseNumber(event.target.value, current.step),
                    }
                  : current,
              )
            }
            step={0.01}
            type="number"
            value={object.step}
          />
        </Field>
        <Field label="Giá trị">
          <TextInput
            onChange={(event) =>
              updateSelected((current) =>
                current.type === "slider"
                  ? {
                      ...current,
                      updatedAt: Date.now(),
                      value: parseNumber(event.target.value, current.value),
                    }
                  : current,
              )
            }
            step={0.1}
            type="number"
            value={object.value}
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-2 mb-2">
        <Field label="Tự chạy">
          <button
            onClick={() =>
              updateSelected((current) =>
                current.type === "slider"
                  ? {
                      ...current,
                      updatedAt: Date.now(),
                      isAnimating: !current.isAnimating,
                    }
                  : current,
              )
            }
            className={`w-full py-1 rounded text-sm font-medium transition-colors ${
              object.isAnimating 
                ? "bg-red-500 hover:bg-red-600 text-white" 
                : "bg-arctic-primary hover:brightness-110 text-arctic-surface"
            }`}
          >
            {object.isAnimating ? "Dừng" : "Chạy"}
          </button>
        </Field>
        <Field label="Tốc độ (đơn vị/giây)">
          <TextInput
            onChange={(event) =>
              updateSelected((current) =>
                current.type === "slider"
                  ? {
                      ...current,
                      updatedAt: Date.now(),
                      animationSpeed: parseNumber(event.target.value, current.animationSpeed ?? 1),
                    }
                  : current,
              )
            }
            step={0.1}
            type="number"
            value={object.animationSpeed ?? 1}
          />
        </Field>
      </div>
      <Field label="Tên biến">
        <TextInput
          onChange={(event) =>
            updateSelected((current) =>
              current.type === "slider"
                ? {
                    ...current,
                    updatedAt: Date.now(),
                    variableName: event.target.value,
                  }
                : current,
            )
          }
          type="text"
          value={object.variableName}
        />
      </Field>
    </Section>
  );
}

function PointGeometry({
  object,
  objects,
  updateSelected,
}: Pick<GeometryPanelProps, "objects" | "updateSelected"> & {
  readonly object: Extract<GeometryObject, { readonly type: "point" }>;
}) {
  const sliders = Object.values(objects).filter((obj) => obj.type === "slider");
  const isPointOnObject = object.construction?.type === "point-on-object";
  const boundSliderId = isPointOnObject ? (object.construction as any).bindSliderId : undefined;
  return (
    <Section title="Hình học">
      <div className="grid grid-cols-2 gap-2">
        <PointCoordinateField axis="x" object={object} updateSelected={updateSelected} />
        <PointCoordinateField axis="y" object={object} updateSelected={updateSelected} />
      </div>
      {object.construction?.type === "midpoint" && (
        <ToggleRow
          checked={object.showEqualityTicks ?? false}
          label="Hiện ký hiệu bằng nhau"
          onChange={(checked) =>
            updateSelected((current) =>
              current.type === "point"
                ? { ...current, showEqualityTicks: checked }
                : current
            )
          }
        />
      )}
      {isPointOnObject && sliders.length > 0 && (
        <Field label="Gắn thanh trượt">
          <SelectInput
            value={boundSliderId || ""}
            onChange={(event) =>
              updateSelected((current) => {
                if (current.type === "point" && current.construction?.type === "point-on-object") {
                  const newConstruction: any = { ...current.construction };
                  const oldSliderId = current.construction.bindSliderId;
                  const newSliderId = event.target.value;
                  
                  let newDependencies = [...current.dependencies];
                  
                  if (oldSliderId) {
                    newDependencies = newDependencies.filter(id => id !== oldSliderId);
                  }
                  
                  if (newSliderId) {
                    newConstruction.bindSliderId = newSliderId;
                    if (!newDependencies.includes(newSliderId)) {
                      newDependencies.push(newSliderId);
                    }
                  } else {
                    delete newConstruction.bindSliderId;
                  }
                  
                  return {
                    ...current,
                    dependencies: newDependencies,
                    construction: newConstruction,
                    updatedAt: Date.now(),
                  };
                }
                return current;
              })
            }
          >
            <option value="">Không gắn</option>
            {sliders.map((s) => (
              <option key={s.id} value={s.id}>
                {(s as any).variableName || s.name || "Thanh trượt"}
              </option>
            ))}
          </SelectInput>
        </Field>
      )}
    </Section>
  );
}

function CircleGeometry({
  object,
  objects,
  updateSelected,
}: Pick<GeometryPanelProps, "objects" | "updateSelected"> & {
  readonly object: Extract<GeometryObject, { readonly type: "circle" }>;
}) {
  const radius = getCircleRadius(object, objects);

  return (
    <Section title="Hình học">
      <Field label="Bán kính">
        <TextInput
          disabled={radius === null}
          min={EPSILON}
          onChange={(event) =>
            updateSelected((current) => {
              if (current.type !== "circle") {
                return current;
              }

              const nextRadius = Math.max(
                EPSILON,
                parseNumber(event.target.value, radius ?? EPSILON),
              );

              if (current.circleKind === "three-points") {
                return current;
              }

              return {
                centerPointId: current.centerPointId,
                circleKind: "center-radius",
                createdAt: current.createdAt,
                dependencies: [current.centerPointId],
                dependents: current.dependents,
                id: current.id,
                locked: current.locked,
                ...(current.metadata ? { metadata: current.metadata } : {}),
                ...(current.name ? { name: current.name } : {}),
                radius: nextRadius,
                style: current.style,
                type: "circle",
                updatedAt: Date.now(),
                visible: current.visible,
              };
            })
          }
          step={0.1}
          type="number"
          value={radius === null ? "" : formatNumber(Math.max(EPSILON, radius))}
        />
      </Field>
    </Section>
  );
}

function AngleGeometry({
  object,
  objects,
  updateSelected,
}: Pick<GeometryPanelProps, "objects" | "updateSelected"> & {
  readonly object: Extract<GeometryObject, { readonly type: "angle" }>;
}) {
  const pointA = getPoint(objects, object.pointAId);
  const vertex = getPoint(objects, object.vertexPointId);
  const pointC = getPoint(objects, object.pointCId);
  const angleValue =
    pointA && vertex && pointC
      ? `${formatNumber(angleDegrees(pointA, vertex, pointC))}°`
      : "Chưa xác định";

  return (
    <Section title="Hình học">
      <Readout label="Góc" value={`${pointA?.name ?? "?"}${vertex?.name ?? "?"}${pointC?.name ?? "?"}`} />
      <EqualMarkField
        kind="angle"
        value={object.arcCount}
        onChange={(arcCount) =>
          updateSelected((current) => (current.type === "angle" ? { ...current, arcCount, updatedAt: Date.now() } : current))
        }
      />
      <Readout
        label="Góc vuông"
        value={pointA && vertex && pointC && isRightAngle(pointA, vertex, pointC) ? "Có" : "Không"}
      />
      <Readout label="Số đo hiện tại" value={angleValue} />
      <Field label="Bán kính">
        <TextInput
          min={EPSILON}
          onChange={(event) =>
            updateSelected((current) =>
              current.type === "angle"
                ? {
                    ...current,
                    radius: Math.max(EPSILON, parseNumber(event.target.value, current.radius)),
                    updatedAt: Date.now(),
                  }
                : current,
            )
          }
          step={0.05}
          type="number"
          value={object.radius}
        />
      </Field>
      <ToggleRow
        checked={object.showLabel ?? true}
        label="Hiện số đo góc"
        onChange={(checked) =>
          updateSelected((current) =>
            current.type === "angle"
              ? {
                  ...current,
                  showLabel: checked,
                  updatedAt: Date.now(),
                }
              : current,
          )
        }
      />
      <Field label="Nhãn">
        <TextInput
          onChange={(event) =>
            updateSelected((current) =>
              current.type === "angle"
                ? {
                    ...current,
                    label: event.target.value,
                    name: event.target.value,
                    updatedAt: Date.now(),
                  }
                : current,
            )
          }
          value={object.label ?? object.name ?? ""}
        />
      </Field>
    </Section>
  );
}

/**
 * X or Y of a point. Accepts exact expressions (√3, 2√2/3, pi/4, 3/7, sqrt(5)/2);
 * commits on Enter / blur, shows the decimal value and offers a "nice" value.
 */
function PointCoordinateField({
  axis,
  object,
  updateSelected,
}: Pick<GeometryPanelProps, "updateSelected"> & {
  readonly axis: "x" | "y";
  readonly object: Extract<GeometryObject, { readonly type: "point" }>;
}) {
  const value = object[axis];
  const exact = exactIfCurrent(axis === "x" ? object.exactX : object.exactY, value);
  const shown = exact ? prettyExpression(exact) : String(Number(value.toFixed(4)));
  const [draft, setDraft] = useState(shown);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    setDraft(shown);
    setInvalid(false);
  }, [shown]);

  const apply = (text: string) => {
    const evaluated = evaluateExpression(text);

    if (evaluated === null) {
      setInvalid(true);
      return;
    }

    const expression = isPlainNumber(text) ? undefined : normalizeExpression(text);
    const exactKey = axis === "x" ? "exactX" : "exactY";

    setInvalid(false);
    updateSelected((current) =>
      current.type === "point"
        ? { ...current, [axis]: evaluated, [exactKey]: expression, updatedAt: Date.now() }
        : current,
    );
  };

  const nice = niceCoordinate(value);
  const canBeautify = !exact && Math.abs(nice.value - value) > 1e-9;
  const draftValue = evaluateExpression(draft);

  return (
    <Field label={axis.toUpperCase()}>
      <TextInput
        aria-invalid={invalid}
        onBlur={() => draft !== shown && apply(draft)}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            apply(draft);
          } else if (event.key === "Escape") {
            setDraft(shown);
            setInvalid(false);
          }
        }}
        placeholder="1.5, √3, 2√2/3, pi/4"
        style={invalid ? { borderColor: "var(--color-danger, #d33)" } : undefined}
        title="Nhập số hoặc biểu thức chính xác: √3, 2√3/3, sqrt(5)/2, 3/7, pi/4, cos(30)"
        type="text"
        value={draft}
      />
      <div className="mt-1 flex min-h-4 items-center justify-between gap-1 text-[10px] text-[var(--color-text-muted)]">
        <span>
          {invalid
            ? "Biểu thức không hợp lệ"
            : exact || (draftValue !== null && !isPlainNumber(draft))
              ? `≈ ${Number((draftValue ?? value).toFixed(4))}`
              : ""}
        </span>
        {canBeautify ? (
          <button
            className="rounded border border-[var(--color-border)] px-1 hover:bg-[var(--color-surface-hover,transparent)]"
            onClick={() => apply(nice.expression)}
            title="Làm đẹp: đổi sang giá trị chính xác gần nhất hoặc làm tròn 0,1"
            type="button"
          >
            → {prettyExpression(nice.expression)}
          </button>
        ) : null}
      </div>
    </Field>
  );
}

/** Equality mark: segments with the same number of ticks (angles with the same number of arcs) are equal. */
function EqualMarkField({
  kind,
  value,
  onChange,
}: {
  readonly kind: "segment" | "angle";
  readonly value: number | undefined;
  readonly onChange: (value: number | undefined) => void;
}) {
  const unit = kind === "segment" ? "gạch" : "cung";

  return (
    <Field label="Ký hiệu bằng nhau">
      <SelectInput
        onChange={(event) => onChange(Number(event.target.value) || undefined)}
        value={String(value ?? (kind === "angle" ? 1 : 0))}
      >
        {kind === "segment" ? <option value="0">Không</option> : null}
        <option value="1">1 {unit}</option>
        <option value="2">2 {unit}</option>
        <option value="3">3 {unit}</option>
      </SelectInput>
    </Field>
  );
}
