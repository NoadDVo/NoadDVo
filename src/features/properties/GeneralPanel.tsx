import { useGeometryStore } from "../../app/store/geometryStore";
import { describeObject } from "../../core/geometry/constructionSteps";
import type { GeometryObject } from "../../core/geometry";
import {
  Field,
  Section,
  TextInput,
  ToggleRow,
} from "./PropertyInspectorFields";

type GeneralPanelProps = {
  readonly object: GeometryObject;
  readonly updateSelected: (updater: (object: GeometryObject) => GeometryObject) => void;
};

export function GeneralPanel({ object, updateSelected }: GeneralPanelProps) {
  const objects = useGeometryStore((state) => state.objects);

  return (
    <Section title="Chung">
      <p className="text-[12px] text-arctic-muted">
        {describeObject(object, objects)}
      </p>
      <Field label="Tên">
        <TextInput
          onChange={(event) =>
            updateSelected((current) => ({
              ...current,
              name: event.target.value,
              updatedAt: Date.now(),
            }))
          }
          value={object.name ?? ""}
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <ToggleRow
          checked={object.visible}
          label="Hiện"
          onChange={(visible) =>
            updateSelected((current) => ({
              ...current,
              updatedAt: Date.now(),
              visible,
            }))
          }
        />
        <ToggleRow
          checked={object.locked}
          label="Khóa"
          onChange={(locked) =>
            updateSelected((current) => ({
              ...current,
              locked,
              updatedAt: Date.now(),
            }))
          }
        />
      </div>
    </Section>
  );
}

