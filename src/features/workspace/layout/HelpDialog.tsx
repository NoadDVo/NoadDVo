import { X } from "lucide-react";

import { useUiStore } from "../../../app/store/uiStore";
import { IconButton } from "../../../ui/primitives";

const shortcuts = [
  ["Ctrl+C", "Sao chép phần chọn"],
  ["Ctrl+X", "Cắt phần chọn"],
  ["Ctrl+V", "Dán hình"],
  ["Ctrl+D", "Nhân bản phần chọn"],
  ["Ctrl+K", "Mở bảng lệnh"],
  ["Delete", "Xóa đối tượng đang chọn"],
  ["Space", "Tạm kéo trang"],
  ["Alt", "Tạm tắt bắt điểm"],
  ["Ctrl+E", "Đánh dấu bằng nhau"],
  ["Ctrl+M", "Bật/tắt bàn phím toán học"],
  ["Ctrl+L", "Mở thư viện hình mẫu"],
  ["Ctrl+Z / Ctrl+Y", "Hoàn tác / làm lại"],
];

export function HelpDialog() {
  const open = useUiStore((state) => state.openDialog === "help");
  const close = useUiStore((state) => state.setOpenDialog);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-arctic-overlay/45 p-5 backdrop-blur-sm">
      <div className="w-[640px] max-w-full overflow-hidden rounded-[22px] border border-arctic-border/10 bg-arctic-surface shadow-[0_24px_80px_rgb(0_0_0/0.42)]">
        <header className="flex items-center justify-between border-b border-arctic-border/8 px-4 py-3">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-arctic-muted">
              NoadDVo Geometry Studio
            </p>
            <h2 className="text-sm font-black uppercase tracking-[0.12em] text-arctic-text">
              Trợ giúp
            </h2>
          </div>
          <IconButton label="Đóng trợ giúp" onClick={() => close(null)} size="sm">
            <X size={16} />
          </IconButton>
        </header>
        <div className="grid gap-3 p-4">
          <section className="rounded-[14px] border border-arctic-border/8 bg-arctic-surface p-3">
            <h3 className="mb-3 text-[11px] font-black uppercase tracking-[0.16em] text-arctic-ice">
              Phím tắt
            </h3>
            <div className="grid gap-2">
              {shortcuts.map(([keys, label]) => (
                <div className="flex items-center justify-between gap-3 text-[11px]" key={keys}>
                  <span className="text-arctic-muted">{label}</span>
                  <kbd className="rounded-[7px] border border-arctic-border/10 bg-arctic-surface/70 px-2 py-1 font-mono text-arctic-text">
                    {keys}
                  </kbd>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
