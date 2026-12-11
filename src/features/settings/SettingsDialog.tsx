import { beautifyPointCoordinates } from "../../core/commands/beautifyCoordinates";
import { GridStrengthControl } from "./GridStrengthControl";
import { X } from "lucide-react";
import type { ReactNode } from "react";

import { useUiStore, type AppTheme } from "../../app/store/uiStore";
import { APP_THEMES } from "../../design/themes";
import { useViewportStore } from "../../app/store/viewportStore";
import type { TikzMode } from "../../core/tikz";
import { IconButton } from "../../ui/primitives";

function Field({
  children,
  label,
}: {
  readonly children: ReactNode;
  readonly label: string;
}) {
  return (
    <label className="grid gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-arctic-muted">
      {label}
      {children}
    </label>
  );
}

function CheckboxField({
  checked,
  label,
  onChange,
}: {
  readonly checked: boolean;
  readonly label: string;
  readonly onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-[10px] border border-arctic-border/8 bg-arctic-surface/55 px-3 py-2 text-[11px] font-bold text-arctic-text">
      {label}
      <input
        checked={checked}
        className="size-4 accent-arctic-ice"
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
    </label>
  );
}

function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className="h-8 rounded-[9px] border border-arctic-border/10 bg-arctic-surface/60 px-2.5 text-[11px] font-semibold text-arctic-text outline-none focus:border-arctic-ice/45"
    />
  );
}

function SelectInput(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className="h-8 rounded-[9px] border border-arctic-border/10 bg-arctic-surface px-2.5 text-[11px] font-semibold text-arctic-text outline-none focus:border-arctic-ice/45"
    />
  );
}

function Section({
  children,
  title,
}: {
  readonly children: ReactNode;
  readonly title: string;
}) {
  return (
    <section className="rounded-[14px] border border-arctic-border/8 bg-arctic-surface/45 p-3">
      <h3 className="mb-3 text-[11px] font-black uppercase tracking-[0.16em] text-arctic-ice">
        {title}
      </h3>
      <div className="grid gap-2">{children}</div>
    </section>
  );
}

export function SettingsDialog() {
  const open = useUiStore((state) => state.openDialog === "settings");
  const close = useUiStore((state) => state.setOpenDialog);
  const appTheme = useUiStore((state) => state.appTheme);
  const setAppTheme = useUiStore((state) => state.setAppTheme);
  const tikzMode = useUiStore((state) => state.tikzMode);
  const setTikzMode = useUiStore((state) => state.setTikzMode);
  const viewport = useViewportStore();

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-arctic-overlay/45 p-5 backdrop-blur-sm">
      <div className="flex max-h-[86vh] w-[760px] max-w-full flex-col overflow-hidden rounded-[22px] border border-arctic-border/10 bg-arctic-surface shadow-[0_24px_80px_rgb(0_0_0/0.42)]">
        <header className="flex items-center justify-between border-b border-arctic-border/8 px-4 py-3">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-arctic-muted">
              Không gian làm việc
            </p>
            <h2 className="text-sm font-black uppercase tracking-[0.12em] text-arctic-text">
              Cài đặt
            </h2>
          </div>
          <IconButton label="Đóng cài đặt" onClick={() => close(null)} size="sm">
            <X size={16} />
          </IconButton>
        </header>
        <div className="grid gap-3 overflow-y-auto p-4 md:grid-cols-2">
          <Section title="Giao diện">
            <Field label="Giao diện">
              <SelectInput
                onChange={(event) => setAppTheme(event.target.value as AppTheme)}
                value={appTheme}
              >
                {APP_THEMES.map((theme) => (
                  <option key={theme.id} value={theme.id}>
                    {theme.label}
                  </option>
                ))}
              </SelectInput>
            </Field>
          </Section>
          <Section title="Trang vẽ">
            <CheckboxField checked={viewport.showAxes} label="Hiện trục" onChange={(showAxes) => viewport.updateCanvasSettings({ showAxes })} />
            <CheckboxField checked={viewport.showOrigin} label="Hiện gốc tọa độ" onChange={(showOrigin) => viewport.updateCanvasSettings({ showOrigin })} />
            <CheckboxField checked={viewport.infiniteCanvas} label="Trang vô hạn" onChange={(infiniteCanvas) => viewport.updateCanvasSettings({ infiniteCanvas })} />
            <CheckboxField checked={viewport.coordinateDisplay} label="Hiển thị tọa độ" onChange={(coordinateDisplay) => viewport.updateCanvasSettings({ coordinateDisplay })} />
            <CheckboxField checked={viewport.measurementPreview} label="Xem trước số đo" onChange={(measurementPreview) => viewport.updateCanvasSettings({ measurementPreview })} />
            <Field label="Nền">
              <TextInput type="color" value={viewport.canvasBackground} onChange={(event) => viewport.updateCanvasSettings({ canvasBackground: event.target.value })} />
            </Field>
            <Field label="Hiển thị">
              <SelectInput value={viewport.renderingQuality} onChange={(event) => viewport.updateCanvasSettings({ renderingQuality: event.target.value as typeof viewport.renderingQuality })}>
                <option value="balanced">Cân bằng</option>
                <option value="crisp">Sắc nét</option>
                <option value="high">Chất lượng cao</option>
              </SelectInput>
            </Field>
          </Section>
          <Section title="Lưới">
            <CheckboxField checked={viewport.showGrid} label="Hiện lưới" onChange={(showGrid) => viewport.updateCanvasSettings({ showGrid })} />
            <CheckboxField checked={viewport.majorGrid} label="Lưới chính" onChange={(majorGrid) => viewport.updateCanvasSettings({ majorGrid })} />
            <CheckboxField checked={viewport.minorGrid} label="Lưới phụ" onChange={(minorGrid) => viewport.updateCanvasSettings({ minorGrid })} />
            <CheckboxField checked={viewport.adaptiveGrid} label="Lưới tự co giãn" onChange={(adaptiveGrid) => viewport.updateCanvasSettings({ adaptiveGrid })} />
            <Field label="Cỡ ô lưới">
              <TextInput min={0.05} step={0.05} type="number" value={viewport.gridSize} onChange={(event) => viewport.updateCanvasSettings({ gridSize: Number(event.target.value) || viewport.gridSize })} />
            </Field>
            <GridStrengthControl />
            <Field label="Màu lưới">
              <TextInput type="color" value={viewport.gridColor} onChange={(event) => viewport.updateCanvasSettings({ gridColor: event.target.value })} />
            </Field>
          </Section>
          <Section title="Bắt điểm">
            <CheckboxField checked={viewport.snapEnabled} label="Bắt điểm vào lưới" onChange={(snapEnabled) => viewport.updateCanvasSettings({ snapEnabled })} />
            <Field label="Bán kính bắt điểm">
              <TextInput min={0} step={1} type="number" value={viewport.snapRadius} onChange={(event) => viewport.updateCanvasSettings({ snapRadius: Number(event.target.value) || 0 })} />
            </Field>
            <Field label="Bước tọa độ (khi không bám lưới)">
              <SelectInput value={String(viewport.coordinateStep)} onChange={(event) => viewport.updateCanvasSettings({ coordinateStep: Number(event.target.value) })}>
                <option value="0">Tắt (tự do)</option>
                <option value="0.01">0,01</option>
                <option value="0.05">0,05</option>
                <option value="0.1">0,1 (khuyên dùng)</option>
                <option value="0.25">0,25</option>
                <option value="0.5">0,5</option>
                <option value="1">1</option>
              </SelectInput>
            </Field>
            <button
              className="mt-1 h-8 w-full border border-[var(--color-border)] px-2 text-[11px] font-semibold"
              onClick={() => beautifyPointCoordinates(viewport.coordinateStep || 0.1)}
              title="Đưa các điểm tự do (hoặc điểm đang chọn) về giá trị đẹp: số nguyên, phân số, k√n/d, hoặc làm tròn"
              type="button"
            >
              Làm đẹp tọa độ các điểm
            </button>
          </Section>
          <Section title="TikZ">
            <Field label="Chế độ">
              <SelectInput value={tikzMode === "colorful" ? "academic" : tikzMode} onChange={(event) => setTikzMode(event.target.value as TikzMode)}>
                <option value="academic">Đầy đủ (giữ màu)</option>
                <option value="olympiad">Đen trắng (đề thi)</option>
                <option value="minimal">Tối giản (chỉ nét)</option>
                <option value="tkz-euclide">tkz-euclide</option>
              </SelectInput>
            </Field>
          </Section>
        </div>
      </div>
    </div>
  );
}
