import { useEffect, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { AlertTriangle, Check, Clipboard, Edit3, FileText, Lock, X } from "lucide-react";

import { useGeometryStore } from "../../app/store/geometryStore";
import { useUiStore, useIsBrutalTheme } from "../../app/store/uiStore";
import { wrapTikzInStandaloneDocument } from "../../core/export";
import {
  LIVE_TIKZ_SYNC_DEBOUNCE_MS,
  type LiveSyncStamp,
  type SyncDiagnostic,
  type SyncPreviewOperation,
  type TikzApplyPreview,
  createTikzApplyPreview,
} from "../../core/sync";
import { generateTikz, getTikzOptions, type TikzMode } from "../../core/tikz";
import { Button, Panel } from "../../ui/primitives";
import { objectTypeVi } from "../../core/i18n/objectTypeNames";
import { createPortal } from "react-dom";
import { runLiveTikzPanelSync, type LiveTikzPanelSyncStatus } from "./liveTikzPanelSync";
import {
  getTikzPanelDisplayedCode,
  getTikzPanelStatusText,
  shouldFollowGeneratedTikz,
} from "./tikzPanelState";

const tikzModes = ["academic", "olympiad", "minimal", "tkz-euclide"] satisfies readonly TikzMode[];

const TIKZ_MODE_LABELS: Record<TikzMode, string> = {
  academic: "Đầy đủ (giữ màu)",
  colorful: "Đầy đủ (giữ màu)",
  olympiad: "Đen trắng (đề thi)",
  minimal: "Tối giản (chỉ nét)",
  "tkz-euclide": "tkz-euclide",
};

export function TikzPanel() {
  const objects = useGeometryStore((state) => state.objects);
  const setObjects = useGeometryStore((state) => state.setObjects);
  const selectedObjectIds = useGeometryStore((state) => state.selectedObjectIds);
  const mode = useUiStore((state) => state.tikzMode);
  const setMode = useUiStore((state) => state.setTikzMode);
  const isBrutal = useIsBrutalTheme();
  const [wrapDocument, setWrapDocument] = useState(false);
  const [autoUpdate, setAutoUpdate] = useState(true);
  const [editable, setEditable] = useState(false);
  const tikz = useMemo(() => generateTikz(objects, mode), [mode, objects]);
  const generatedCode = wrapDocument
    ? wrapTikzInStandaloneDocument(tikz.code)
    : tikz.code;
  const [draftCode, setDraftCode] = useState(generatedCode);
  const [copied, setCopied] = useState(false);
  const [syncDiagnostics, setSyncDiagnostics] = useState<readonly SyncDiagnostic[]>([]);
  const [syncPreview, setSyncPreview] = useState<TikzApplyPreview | null>(null);
  const [destructiveConfirmed, setDestructiveConfirmed] = useState(false);
  const [partialConfirmed, setPartialConfirmed] = useState(false);
  const [liveSyncEnabled] = useState(false);
  const [liveSyncStatus, setLiveSyncStatus] = useState<LiveTikzPanelSyncStatus | "idle">("idle");
  const [manualEditsPending, setManualEditsPending] = useState(false);
  const lastLiveTikzStampRef = useRef<LiveSyncStamp | null>(null);
  const followsGeneratedTikz = shouldFollowGeneratedTikz({
    autoUpdate,
    editable,
    manualEditsPending,
  });
  const displayedCode = getTikzPanelDisplayedCode({
    autoUpdate,
    draftCode,
    editable,
    generatedCode,
    manualEditsPending,
  });
  const displayedLines = displayedCode.split("\n");
  const selectedObject = selectedObjectIds[0] ? objects[selectedObjectIds[0]] : null;
  const selectedTokens = [
    selectedObject?.id,
    selectedObject?.name,
  ].filter((token): token is string => Boolean(token?.trim()));

  useEffect(() => {
    if (followsGeneratedTikz) {
      setDraftCode(generatedCode);
    }
  }, [followsGeneratedTikz, generatedCode]);

  useEffect(() => {
    if (!editable || autoUpdate || syncPreview || !liveSyncEnabled) {
      return undefined;
    }

    const timeout = window.setTimeout(() => {
      const result = runLiveTikzPanelSync({
        commitObjects: (nextObjects, changedObjectIds) =>
          useGeometryStore.getState().setObjects(
            nextObjects,
            "Đồng bộ TikZ trực tiếp",
            changedObjectIds,
          ),
        currentObjects: useGeometryStore.getState().objects,
        lastStamp: lastLiveTikzStampRef.current,
        source: draftCode,
      });

      setLiveSyncStatus(result.status);
      setSyncDiagnostics(result.preview.diagnostics);

      if (result.status === "applied") {
        lastLiveTikzStampRef.current = result.stamp;
        setAutoUpdate(true);
        setManualEditsPending(false);
      }

      if (result.status === "unchanged") {
        setManualEditsPending(false);
      }
    }, LIVE_TIKZ_SYNC_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [autoUpdate, draftCode, editable, liveSyncEnabled, syncPreview]);

  const copyTikz = async () => {
    await navigator.clipboard.writeText(displayedCode);
    setCopied(true);
    window.setTimeout(() => {
      setCopied(false);
    }, 1200);
  };

  const openApplyPreview = () => {
    const preview = createTikzApplyPreview({
      currentObjects: useGeometryStore.getState().objects,
      source: draftCode,
      tikzOptions: getTikzOptions(mode),
    });

    setDestructiveConfirmed(false);
    setPartialConfirmed(false);
    setSyncDiagnostics(preview.diagnostics);
    setSyncPreview(preview);
  };

  const discardEdits = () => {
    setManualEditsPending(false);
    setAutoUpdate(true);
    setSyncDiagnostics([]);
    setDraftCode(generatedCode);
  };

  const applyReviewedPreview = () => {
    if (!syncPreview?.canApply) {
      return;
    }

    if (syncPreview.requiresDestructiveConfirmation && !destructiveConfirmed) {
      return;
    }

    if (syncPreview.requiresPartialConfirmation && !partialConfirmed) {
      return;
    }

    if (
      setObjects(
        syncPreview.applyResult.objectRecord,
        "Áp dụng TikZ vào hình",
        syncPreview.applyResult.changedObjectIds,
      )
    ) {
      setSyncPreview(null);
      setAutoUpdate(true);
      setManualEditsPending(false);
      setDraftCode(generatedCode);
    }
  };

  return (
    <Panel
      actions={
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <label className={clsx("flex h-8 cursor-pointer items-center gap-1.5 rounded-none border-[1.5px] border-transparent bg-transparent transition", !isBrutal ? "hover:bg-arctic-raised" : "hover:border-arctic-border hover:bg-arctic-primary-hover px-2")}>
            <span className={clsx("hidden text-[9px] font-black uppercase tracking-[0.14em] sm:inline", !isBrutal ? "text-arctic-muted" : "text-arctic-muted")}>
              Chế độ
            </span>
            <select
              aria-label="Kiểu TikZ"
              className={clsx("bg-transparent text-[11px] font-bold outline-none", !isBrutal ? "text-arctic-text" : "text-arctic-text")}
              onChange={(event) => setMode(event.target.value as TikzMode)}
              value={mode === "colorful" ? "academic" : mode}
            >
              {tikzModes.map((tikzMode) => (
                <option key={tikzMode} value={tikzMode}>
                  {TIKZ_MODE_LABELS[tikzMode]}
                </option>
              ))}
            </select>
          </label>
          <Button
            active={wrapDocument}
            icon={<FileText size={15} strokeWidth={2} />}
            onClick={() => setWrapDocument((wrapped) => !wrapped)}
            size="sm"
            aria-label="Cả tài liệu"
            title="Thêm \documentclass… \begin{document} để dán vào tệp .tex và biên dịch ngay"
            variant="ghost"
          >
            <span className="hidden md:inline">Cả tài liệu</span>
          </Button>
          <Button
            active={editable}
            aria-label={editable ? "Sửa được" : "Chỉ đọc"}
            icon={editable ? <Edit3 size={15} strokeWidth={2} /> : <Lock size={15} strokeWidth={2} />}
            onClick={() => {
              setEditable((enabled) => {
                const nextEnabled = !enabled;

                if (nextEnabled) {
                  setDraftCode(displayedCode);
                }

                return nextEnabled;
              });
            }}
            size="sm"
            variant="ghost"
          >
            <span className="hidden md:inline">{editable ? "Sửa được" : "Chỉ đọc"}</span>
          </Button>
          <Button
            aria-label="Sao chép"
            icon={<Clipboard size={15} strokeWidth={2} />}
            onClick={copyTikz}
            size="sm"
            variant="ghost"
          >
            <span className="hidden md:inline">{copied ? "Đã chép" : "Sao chép"}</span>
          </Button>
        </div>
      }
      className="h-full min-h-0 overflow-hidden"
      {...(editable ? { eyebrow: "Chế độ sửa (thử nghiệm)" } : {})}
      title="TikZ"
    >
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        {syncDiagnostics.length > 0 || editable ? (
        <div className={clsx("shrink-0 border-b px-4 py-2 text-[11px] font-semibold", !isBrutal ? "border-arctic-border text-arctic-muted" : "border-arctic-border/8 text-arctic-muted")}>
            {syncDiagnostics.length > 0
              ? syncDiagnostics.slice(0, 2).map((diagnostic) => diagnostic.message).join(" ")
            : editable && manualEditsPending
              ? "Có chỉnh sửa tay chưa áp dụng. Chuyển về chỉ đọc để mã đi theo hình vẽ."
            : "Sửa TikZ trực tiếp đang thử nghiệm."}
        </div>
        ) : null}
        {editable ? (
          <textarea
            className={clsx("min-h-0 flex-1 resize-none overflow-auto bg-transparent px-4 py-3 font-mono text-[12px] leading-relaxed outline-none", !isBrutal ? "text-arctic-text" : "text-arctic-text/88")}
            onChange={(event) => {
              setAutoUpdate(false);
              setManualEditsPending(true);
              setDraftCode(event.target.value);
              setSyncPreview(null);
              setLiveSyncStatus("idle");
            }}
            spellCheck={false}
            value={displayedCode}
          />
        ) : (
          <pre className={clsx("min-h-0 flex-1 overflow-auto px-4 py-3 font-mono text-[12px] leading-relaxed", !isBrutal ? "text-arctic-text" : "text-arctic-text/88")}>
            <code>
              {displayedLines.map((line, index) => {
                const highlighted = selectedTokens.some((token) =>
                  line.includes(token),
                );

                return (
                  <span
                    className={highlighted ? "block rounded bg-arctic-ice/12 text-arctic-text" : "block"}
                    key={`${index}-${line}`}
                  >
                    {line || " "}
                  </span>
                );
              })}
            </code>
          </pre>
        )}
        <footer className={clsx("flex h-9 shrink-0 items-center justify-between gap-2 border-t px-4 font-mono text-[11px]", !isBrutal ? "border-arctic-border text-arctic-muted" : "border-arctic-border/8 text-arctic-muted")}>
          {editable && manualEditsPending ? (
            <span className="flex items-center gap-1.5">
              <Button onClick={openApplyPreview} size="xs" variant="primary">
                Áp dụng vào hình
              </Button>
              <Button onClick={discardEdits} size="xs" variant="ghost">
                Bỏ chỉnh sửa
              </Button>
            </span>
          ) : (
            <span />
          )}
          <span className={clsx("inline-flex items-center gap-2", !isBrutal ? "text-arctic-text" : "text-arctic-ice")}>
            <Check size={14} strokeWidth={2} />
            {getTikzPanelStatusText({
              autoUpdate,
              liveSyncEnabled,
              liveSyncStatus,
              manualEditsPending,
            })}
          </span>
        </footer>
      </div>
      {syncPreview && createPortal(
        <SyncPreviewDialog
          destructiveConfirmed={destructiveConfirmed}
          onApply={applyReviewedPreview}
          onCancel={() => setSyncPreview(null)}
          onDestructiveConfirmedChange={setDestructiveConfirmed}
          onPartialConfirmedChange={setPartialConfirmed}
          partialConfirmed={partialConfirmed}
          preview={syncPreview}
        />,
        document.body,
      )}
    </Panel>
  );
}

const SEVERITY_VI: Record<string, string> = { info: "ổn", warning: "lưu ý", error: "lỗi", danger: "nguy hiểm" };

function operationLabel(operation: SyncPreviewOperation): string {
  const type = objectTypeVi(operation.objectType);
  const name = operation.objectName ? ` ${operation.objectName}` : "";

  return `${type}${name}`.trim();
}

function OperationGroup({
  collapsed = false,
  operations,
  title,
}: {
  readonly collapsed?: boolean;
  readonly operations: readonly SyncPreviewOperation[];
  readonly title: string;
}) {
  if (operations.length === 0) {
    return null;
  }

  if (collapsed) {
    return (
      <p className="border-t border-arctic-border/8 px-4 py-3 text-[11px] text-arctic-muted">
        {title}: {operations.map(operationLabel).join(", ")}
      </p>
    );
  }

  return (
    <section className="border-t border-arctic-border/8 px-4 py-3">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[10px] font-black uppercase tracking-[0.16em] text-arctic-ice">
          {title}
        </h3>
        <span className="font-mono text-[10px] text-arctic-muted">{operations.length}</span>
      </div>
      <div className="grid gap-2">
        {operations.map((operation, index) => (
          <div
            className="border border-arctic-border/8 bg-arctic-surface/45 px-3 py-2"
            key={`${operation.operation}-${operation.objectId ?? operation.reason}-${index}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-arctic-text">
                  {operationLabel(operation)}
                </p>
                <p className="mt-1 text-[11px] font-semibold leading-4 text-arctic-muted">
                  {operation.reason}
                </p>
              </div>
              <span className="shrink-0 border border-arctic-border/10 px-2 py-1 text-[9px] font-black uppercase tracking-[0.12em] text-arctic-muted">
                {SEVERITY_VI[operation.severity] ?? operation.severity}
              </span>
            </div>
            {(operation.beforeValue || operation.afterValue) && (
              <div className="mt-2 grid gap-1 font-mono text-[10px] text-arctic-muted">
                {operation.beforeValue && <p>Trước: {operation.beforeValue}</p>}
                {operation.afterValue && <p>Sau: {operation.afterValue}</p>}
              </div>
            )}
            {operation.diagnostics.map((diagnostic) => (
              <p className="mt-1 text-[10px] font-semibold text-arctic-muted" key={diagnostic.code}>
                {diagnostic.message}
              </p>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

function SyncPreviewDialog({
  destructiveConfirmed,
  onApply,
  onCancel,
  onDestructiveConfirmedChange,
  onPartialConfirmedChange,
  partialConfirmed,
  preview,
}: {
  readonly destructiveConfirmed: boolean;
  readonly onApply: () => void;
  readonly onCancel: () => void;
  readonly onDestructiveConfirmedChange: (confirmed: boolean) => void;
  readonly onPartialConfirmedChange: (confirmed: boolean) => void;
  readonly partialConfirmed: boolean;
  readonly preview: TikzApplyPreview;
}) {
  const applyBlocked =
    !preview.canApply ||
    (preview.requiresDestructiveConfirmation && !destructiveConfirmed) ||
    (preview.requiresPartialConfirmation && !partialConfirmed);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-arctic-overlay/45 p-5 backdrop-blur-sm">
      <div className="flex max-h-[86vh] w-[760px] max-w-full flex-col overflow-hidden border border-arctic-border/10 bg-arctic-surface shadow-[0_24px_80px_rgb(0_0_0/0.42)]">
        <header className="flex items-center justify-between border-b border-arctic-border/8 px-4 py-3">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-arctic-muted">
              Đồng bộ TikZ
            </p>
            <h2 className="text-sm font-black uppercase tracking-[0.12em] text-arctic-text">
              Xem lại thay đổi
            </h2>
          </div>
          <button
            aria-label="Hủy xem trước"
            className="inline-flex size-9 items-center justify-center border border-arctic-border/8 bg-arctic-surface/65 text-arctic-muted hover:text-arctic-text"
            onClick={onCancel}
            type="button"
          >
            <X size={16} />
          </button>
        </header>
        <div className="min-h-0 overflow-y-auto">
          {!preview.canApply && (
            <div className="flex items-center gap-2 border-b border-arctic-border/8 px-4 py-3 text-[11px] font-bold text-[rgb(var(--color-danger))]">
              <AlertTriangle size={16} />
              Hãy sửa lỗi cú pháp TikZ trước khi áp dụng.
            </div>
          )}
          <OperationGroup operations={preview.groups.conflicts} title="Xung đột" />
          <OperationGroup operations={preview.groups.warnings} title="Cảnh báo" />
          <OperationGroup operations={preview.groups.creates} title="Tạo mới" />
          <OperationGroup operations={preview.groups.updates} title="Cập nhật" />
          <OperationGroup operations={preview.groups.deletes} title="Xóa" />
          <OperationGroup collapsed operations={preview.groups.preserved} title="Giữ nguyên" />
        </div>
        <footer className="grid gap-3 border-t border-arctic-border/8 px-4 py-3">
          {preview.requiresDestructiveConfirmation && (
            <label className="flex items-center justify-between gap-3 rounded-[10px] border border-arctic-border/8 bg-arctic-surface/45 px-3 py-2 text-[11px] font-bold text-arctic-text">
              Xác nhận xóa các hình không còn trong TikZ
              <input
                checked={destructiveConfirmed}
                className="size-4 accent-arctic-ice"
                onChange={(event) => onDestructiveConfirmedChange(event.target.checked)}
                type="checkbox"
              />
            </label>
          )}
          {preview.requiresPartialConfirmation && (
            <label className="flex items-center justify-between gap-3 rounded-[10px] border border-arctic-border/8 bg-arctic-surface/45 px-3 py-2 text-[11px] font-bold text-arctic-text">
              Áp dụng phần hình đọc được từ TikZ
              <input
                checked={partialConfirmed}
                className="size-4 accent-arctic-ice"
                onChange={(event) => onPartialConfirmedChange(event.target.checked)}
                type="checkbox"
              />
            </label>
          )}
          <div className="flex justify-end gap-2">
            <Button onClick={onCancel} size="sm" variant="ghost">
              Hủy
            </Button>
            <Button disabled={applyBlocked} onClick={onApply} size="sm" variant="primary">
              Áp dụng vào hình
            </Button>
          </div>
        </footer>
      </div>
    </div>
  );
}
