import type {
  CircleObject,
  DashStyle,
  GeometryObject,
  LabelPosition,
  PointObject,
  PatternType,
} from "../../core/geometry";
import { getCircleGeometry } from "../../core/geometry";
import { clsx } from "clsx";
import { useIsBrutalTheme } from "../../app/store/uiStore";

export const dashOptions = ["solid", "dashed", "densely-dashed", "loosely-dashed", "dotted", "dashdot"] satisfies readonly DashStyle[];

/** Vietnamese names of the dash styles. */
export const DASH_LABELS: Record<DashStyle, string> = {
  dashdot: "Gạch chấm",
  dashed: "Nét đứt",
  "densely-dashed": "Đứt dày",
  dotted: "Chấm chấm",
  "loosely-dashed": "Đứt thưa",
  solid: "Nét liền",
};
export const patternOptions = ["none", "dots", "stars", "triangles", "squares", "hatch", "crosshatch"] satisfies readonly PatternType[];
export const labelPositions = [
  "auto",
  "above",
  "below",
  "left",
  "right",
  "above-left",
  "above-right",
  "below-left",
  "below-right",
] satisfies readonly LabelPosition[];

export const LABEL_POSITION_LABELS: Record<LabelPosition, string> = {
  auto: "Tự động",
  above: "Trên",
  below: "Dưới",
  left: "Trái",
  right: "Phải",
  "above-left": "Trên – trái",
  "above-right": "Trên – phải",
  "below-left": "Dưới – trái",
  "below-right": "Dưới – phải",
};

export const PATTERN_LABELS: Record<PatternType, string> = {
  none: "Không",
  dots: "Chấm",
  stars: "Sao",
  triangles: "Tam giác",
  squares: "Ô vuông",
  hatch: "Gạch chéo",
  crosshatch: "Gạch ô lưới",
};

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function parseNumber(value: string, fallback: number): number {
  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : fallback;
}

export function formatNumber(value: number): string {
  const rounded = Number(value.toFixed(4));

  return Object.is(rounded, -0) ? "0" : String(rounded);
}

export function getPoint(
  objects: Record<string, GeometryObject>,
  pointId: string,
): PointObject | null {
  const object = objects[pointId];

  return object?.type === "point" ? object : null;
}

export function getCircleRadius(
  object: CircleObject,
  objects: Record<string, GeometryObject>,
): number | null {
  return getCircleGeometry(object, objects)?.radius ?? null;
}

export function Field({
  children,
  label,
}: {
  readonly children: React.ReactNode;
  readonly label: string;
}) {
  const isBrutal = useIsBrutalTheme();

  return (
    <label className="grid gap-1.5">
      <span className={clsx(
        "text-[11px] font-bold uppercase tracking-wider",
        isBrutal ? "text-arctic-text" : "",
        !isBrutal ? "text-arctic-muted" : ""
      )}>
        {label}
      </span>
      {children}
    </label>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const isBrutal = useIsBrutalTheme();

  if (props.type === "range") {
    return <input {...props} className="h-8 w-full accent-[rgb(var(--color-primary))]" />;
  }

  return (
    <input
      {...props}
      className={clsx(
        "h-8 w-full px-2 font-mono text-[11px] outline-none transition-colors disabled:opacity-50",
        isBrutal ? "rounded-none border-[1.5px] border-arctic-border bg-arctic-surface text-arctic-text focus:bg-arctic-active focus:text-arctic-active-text" : "",
        !isBrutal ? "rounded-md border border-arctic-border bg-arctic-background text-arctic-text focus:border-arctic-muted" : ""
      )}
    />
  );
}

export function SelectInput(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const isBrutal = useIsBrutalTheme();

  return (
    <select
      {...props}
      className={clsx(
        "h-8 w-full px-2 text-[11px] font-bold outline-none transition-colors disabled:opacity-50",
        isBrutal ? "rounded-none border-[1.5px] border-arctic-border bg-arctic-surface text-arctic-text focus:bg-arctic-active focus:text-arctic-active-text" : "",
        !isBrutal ? "rounded-md border border-arctic-border bg-arctic-background text-arctic-text focus:border-arctic-muted" : ""
      )}
    />
  );
}

export function ToggleRow({
  checked,
  disabled,
  label,
  onChange,
}: {
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly label: string;
  readonly onChange: (checked: boolean) => void;
}) {
  const isBrutal = useIsBrutalTheme();

  return (
    <label className={clsx(
      "flex h-8 items-center justify-between px-1.5 cursor-pointer transition-colors",
      isBrutal ? "rounded-none border-[1.5px] border-transparent hover:border-arctic-border hover:bg-arctic-active hover:text-arctic-active-text" : "",
      !isBrutal ? "rounded-md border border-transparent hover:bg-arctic-raised/50" : ""
    )}>
      <span className={clsx(
        "text-[11px] font-bold uppercase tracking-wider",
        isBrutal ? "text-arctic-text" : "",
        !isBrutal ? "text-arctic-muted" : ""
      )}>{label}</span>
      <input
        checked={checked}
        className={clsx(
          "size-3.5 outline-none",
          isBrutal ? "rounded-none accent-black focus:ring-2 focus:ring-arctic-border" : "",
          !isBrutal ? "rounded-[4px] accent-zinc-500 focus:ring-2 focus:ring-arctic-muted" : ""
        )}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
    </label>
  );
}

export function Readout({
  label,
  value,
}: {
  readonly label: string;
  readonly value: string;
}) {
  const isBrutal = useIsBrutalTheme();

  return (
    <div className={clsx(
      "flex flex-col gap-0.5 px-2 py-1.5",
      isBrutal ? "rounded-none border-[1.5px] border-arctic-border bg-arctic-surface" : "",
      !isBrutal ? "rounded-md border border-arctic-border/60 bg-arctic-background" : ""
    )}>
      <p className={clsx(
        "text-[10px] font-bold uppercase tracking-wider",
        isBrutal ? "text-arctic-text" : "",
        !isBrutal ? "text-arctic-muted" : ""
      )}>
        {label}
      </p>
      <p className={clsx(
        "break-all font-mono text-[11px] font-bold",
        isBrutal ? "text-arctic-text" : "",
        !isBrutal ? "text-arctic-text" : ""
      )}>{value}</p>
    </div>
  );
}

export function Section({
  children,
  title,
}: {
  readonly children: React.ReactNode;
  readonly title: string;
}) {
  const isBrutal = useIsBrutalTheme();

  return (
    <section>
      <h3 className={clsx(
        "text-[11px] font-bold uppercase tracking-wider inline-block px-1.5 py-0.5 mb-1",
        isBrutal ? "text-arctic-active-text bg-arctic-active border-[1.5px] border-arctic-border" : "",
        !isBrutal ? "text-arctic-text bg-arctic-raised/50 rounded-sm" : ""
      )}>
        {title}
      </h3>
      <div className="mt-2 space-y-2">{children}</div>
    </section>
  );
}
