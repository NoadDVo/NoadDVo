import {
  getVectorArrowSize,
  getVectorArrowStyle,
  type GeometryObject,
  type VectorArrowStyle,
} from "../../core/geometry";
import {
  Field,
  parseNumber,
  SelectInput,
  TextInput,
} from "./PropertyInspectorFields";

const arrowStyleOptions = [
  ["latex", "Đầu đặc (Latex)"],
  ["stealth", "Đầu nhọn (Stealth)"],
  ["triangle", "Tam giác"],
  ["none", "Không có"],
] as const;

type VectorArrowControlsProps = {
  readonly object: Extract<GeometryObject, { readonly type: "vector" }>;
  readonly updateSelected: (updater: (object: GeometryObject) => GeometryObject) => void;
};

export function VectorArrowControls({
  object,
  updateSelected,
}: VectorArrowControlsProps) {
  const arrowStyle = getVectorArrowStyle(object);
  const arrowSize = getVectorArrowSize(object);

  return (
    <>
      <Field label="Kiểu mũi tên">
        <SelectInput
          onChange={(event) =>
            updateSelected((current) =>
              current.type === "vector"
                ? {
                    ...current,
                    metadata: {
                      ...current.metadata,
                      arrowStyle: event.target.value as VectorArrowStyle,
                    },
                    updatedAt: Date.now(),
                  }
                : current,
            )
          }
          value={arrowStyle}
        >
          {arrowStyleOptions.map(([style, label]) => (
            <option key={style} value={style}>
              {label}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field label="Cỡ mũi tên">
        <TextInput
          min={1}
          onChange={(event) =>
            updateSelected((current) =>
              current.type === "vector"
                ? {
                    ...current,
                    metadata: {
                      ...current.metadata,
                      arrowSize: Math.max(1, parseNumber(event.target.value, arrowSize)),
                    },
                    updatedAt: Date.now(),
                  }
                : current,
            )
          }
          step={1}
          type="number"
          value={arrowSize}
        />
      </Field>
    </>
  );
}
