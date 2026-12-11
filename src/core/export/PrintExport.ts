/**
 * "Chế độ in đề": the figure alone (no grid, axes, selection), cropped to its
 * drawing, black and white — printed on A4 or saved as a high-resolution PNG.
 */
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

function canvasSvg(): SVGSVGElement | null {
  return document.querySelector<SVGSVGElement>('svg[aria-label="Geometry canvas"]');
}

/** Clone of the geometry layer only, cropped to its bounding box (+margin), in black. */
export function buildPrintableSvg(monochrome = true): { readonly svg: string; readonly width: number; readonly height: number } | null {
  const source = canvasSvg();
  const layer = source?.querySelector<SVGGElement>('[data-layer="geometry"]');

  if (!source || !layer) {
    return null;
  }

  const box = layer.getBBox();

  if (box.width < 1 || box.height < 1) {
    return null;
  }

  const margin = 16;
  const svg = document.createElementNS(SVG_NAMESPACE, "svg");
  const width = box.width + 2 * margin;
  const height = box.height + 2 * margin;

  svg.setAttribute("xmlns", SVG_NAMESPACE);
  svg.setAttribute("viewBox", `${box.x - margin} ${box.y - margin} ${width} ${height}`);
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  source.querySelectorAll("defs").forEach((defs) => svg.appendChild(defs.cloneNode(true)));
  const clone = layer.cloneNode(true) as SVGGElement;

  // Drop selection glows and hover halos.
  clone.querySelectorAll(".ndv-selection-glow, [stroke='#7ddcff'], [stroke='#a8f0ff']").forEach((node) => node.remove());

  if (monochrome) {
    // Light colours (label halos, hollow points) become white, everything else black.
    const toMono = (color: string) => (luminance(color) > 0.75 ? "#fff" : "#000");

    clone.querySelectorAll<SVGElement>("*").forEach((node) => {
      const stroke = node.getAttribute("stroke");
      const fill = node.getAttribute("fill");
      if (stroke && stroke !== "none" && stroke !== "transparent") node.setAttribute("stroke", toMono(stroke));
      if (fill && fill !== "none" && fill !== "transparent" && !fill.startsWith("url(")) node.setAttribute("fill", toMono(fill));
    });
  }

  svg.appendChild(clone);
  return { height, svg: new XMLSerializer().serializeToString(svg), width };
}

export function printFigure(): boolean {
  const printable = buildPrintableSvg(true);

  if (!printable) {
    return false;
  }

  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;

  doc.open();
  doc.write(`<!DOCTYPE html><html><head><title>In hình</title><style>
    @page { size: A4; margin: 15mm; }
    html, body { margin: 0; }
    body { display: flex; justify-content: center; }
    svg { max-width: 100%; max-height: 260mm; height: auto; }
  </style></head><body>${printable.svg}</body></html>`);
  doc.close();
  frame.contentWindow!.focus();
  setTimeout(() => {
    frame.contentWindow!.print();
    setTimeout(() => frame.remove(), 1000);
  }, 150);
  return true;
}

/** PNG at `scale`× screen resolution (3× ≈ 300 dpi for a figure ~8 cm wide). */
export async function exportFigurePng(filename = "hinh.png", scale = 3, monochrome = true): Promise<boolean> {
  const printable = buildPrintableSvg(monochrome);

  if (!printable) {
    return false;
  }

  const image = new Image();
  const url = URL.createObjectURL(new Blob([printable.svg], { type: "image/svg+xml" }));

  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("SVG could not be rendered"));
      image.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(printable.width * scale);
    canvas.height = Math.ceil(printable.height * scale);
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));

    if (!blob) return false;

    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    return true;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Relative luminance (0 black – 1 white) of a CSS colour; unknown formats count as dark. */
function luminance(color: string): number {
  const probe = document.createElement("canvas").getContext("2d");

  if (!probe) return 0;

  probe.fillStyle = "#000";
  probe.fillStyle = color;
  const hex = probe.fillStyle;
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);

  if (!match) return 0;

  const [r, g, b] = match.slice(1).map((part) => parseInt(part, 16) / 255) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
