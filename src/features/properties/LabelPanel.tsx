import type { GeometryObject, GeometryStyle, LabelPosition } from "../../core/geometry";
import {
  Field,
  LABEL_POSITION_LABELS,
  labelPositions,
  parseNumber,
  Section,
  SelectInput,
  TextInput,
  ToggleRow,
} from "./PropertyInspectorFields";

type LabelPanelProps = {
  readonly object: GeometryObject;
  readonly updateSelected: (updater: (object: GeometryObject) => GeometryObject) => void;
  readonly updateStyle: (patch: Partial<GeometryStyle>) => void;
};

export function LabelPanel({ object, updateStyle }: LabelPanelProps) {
  return (
    <Section title="Nhãn">
      <ToggleRow
        checked={object.style.labelVisible}
        label="Hiện nhãn"
        onChange={(labelVisible) => updateStyle({ labelVisible })}
      />
      <Field label="Vị trí nhãn">
        <SelectInput
          onChange={(event) =>
            updateStyle({ labelPosition: event.target.value as LabelPosition })
          }
          value={object.style.labelPosition}
        >
          {labelPositions.map((position) => (
            <option key={position} value={position}>
              {LABEL_POSITION_LABELS[position]}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field label="Cỡ chữ nhãn">
        <TextInput
          min={8}
          onChange={(event) =>
            updateStyle({
              labelSize: Math.max(
                8,
                parseNumber(event.target.value, object.style.labelSize ?? 12),
              ),
            })
          }
          step={1}
          type="number"
          value={object.style.labelSize ?? 12}
        />
      </Field>
    </Section>
  );
}

