import { BaseTool } from "./BaseTool";

export class PanTool extends BaseTool {
  constructor() {
    super({
      cursor: "grab",
      id: "pan",
      name: "Pan",
      shortcut: "H",
    });
  }
}

export const panTool = new PanTool();
