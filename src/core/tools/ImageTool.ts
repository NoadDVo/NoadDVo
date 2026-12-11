import { createReferenceImageObject, type Point2D } from "../geometry";
import { BaseTool } from "./BaseTool";
import type { ToolContext, ToolPointerEvent } from "./ToolContext";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the image file."));
    reader.readAsDataURL(file);
  });
}

/**
 * Reference image tool: click on the canvas, pick an image file, and it is placed
 * with its centre at the clicked point (the toolbar button used to do nothing
 * because no tool was registered for it).
 */
export class ImageTool extends BaseTool {
  constructor() {
    super({
      cursor: "copy",
      id: "image",
      name: "Image",
    });
  }

  pointerDown(event: ToolPointerEvent, context: ToolContext): void {
    if (event.button !== 0 || typeof document === "undefined") {
      return;
    }

    this.pickImageAt(event.snappedWorldPoint, context);
  }

  private pickImageAt(point: Point2D, context: ToolContext): void {
    const input = document.createElement("input");

    input.type = "file";
    input.accept = "image/*";
    input.addEventListener("change", async () => {
      const file = input.files?.[0];

      if (!file) {
        return;
      }

      const src = await readFileAsDataUrl(file);
      const image = createReferenceImageObject({
        mimeType: file.type || "application/octet-stream",
        name: file.name.replace(/\.[^.]+$/, "") || "Reference Image",
        position: point,
        src,
      });

      if (context.addObject(image)) {
        context.selectObject(image.id);
        context.setActiveTool("select");
      }
    });
    input.click();
  }
}

export const imageTool = new ImageTool();
