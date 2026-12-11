import { notify, numberField, readNumber, requestValues } from "../dialogs/dialogService";
import { BaseTool } from "./BaseTool";
import type { ToolContext, ToolPointerEvent } from "./ToolContext";

let sliderIdCounter = 0;

function createSliderId(name: string): string {
  sliderIdCounter += 1;
  return `slider-${name.toLowerCase()}-${Date.now().toString(36)}-${sliderIdCounter}`;
}

export class SliderTool extends BaseTool {
  constructor() {
    super({
      cursor: "crosshair",
      id: "slider",
      name: "Slider",
    });
  }

  pointerDown(event: ToolPointerEvent, context: ToolContext): void {
    if (event.button !== 0) {
      return;
    }

    const at = { x: event.worldPoint.x, y: event.worldPoint.y };

    requestValues(
      {
        fields: [
          { defaultValue: "a", key: "name", label: "Tên biến", hint: "Ví dụ a, k, alpha", validate: (raw) => (/^[A-Za-z][A-Za-z0-9_]*$/.test(raw.trim()) ? null : "Tên chỉ gồm chữ và số, bắt đầu bằng chữ") },
          numberField("min", "Nhỏ nhất", "-5"),
          numberField("max", "Lớn nhất", "5"),
          numberField("step", "Bước", "0.1", (value) => (value > 0 ? null : "Bước phải dương")),
          numberField("value", "Giá trị ban đầu", "1"),
        ],
        submitLabel: "Tạo thanh trượt",
        title: "Thanh trượt",
      },
      (values) => {
        const min = readNumber(values, "min");
        const max = readNumber(values, "max");

        if (max <= min) {
          notify("Giá trị lớn nhất phải lớn hơn giá trị nhỏ nhất", "error");
          return;
        }

        this.createSlider(context, at, values.name!.trim(), min, max, readNumber(values, "step", 0.1), Math.min(max, Math.max(min, readNumber(values, "value"))));
      },
    );
  }

  private createSlider(
    context: ToolContext,
    at: { readonly x: number; readonly y: number },
    variableName: string,
    min: number,
    max: number,
    step: number,
    value: number,
  ): void {
    context.beginHistoryTransaction("create" as any, "Create slider");
    context.addObject({
      id: createSliderId(variableName),
      type: "slider",
      x: at.x,
      y: at.y,
      widthPx: 200,
      min,
      max,
      step,
      value,
      variableName,
      isAnimating: false,
      animationSpeed: 1, // units per second
      animationDirection: 1,
      visible: true,
      locked: false,
      style: {
        fill: "none",
        stroke: "#0b0f14",
        strokeWidth: 2,
        strokeOpacity: 1,
        fillOpacity: 0,
        labelVisible: true,
        dash: "solid",
        pointSize: 5,
        labelPosition: "above-right",
        labelSize: 12,
      },
      dependencies: [],
      dependents: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    context.commitHistoryTransaction();
    context.setActiveTool("move");
  }
}

export const sliderTool = new SliderTool();
