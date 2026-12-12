import { useGeometryStore } from "../../app/store/geometryStore";
import { fitViewportToObjects } from "../../core/context/actions/CanvasActions";
import { notify } from "../../core/dialogs/dialogService";
import { placeFigure, type FigurePlacement } from "../../core/questions/exParser";
import { figureFromCanvas } from "./questionExport";
import { useQuestionStore, type PendingFigure } from "./questionStore";

const PLACE_NAME: Record<FigurePlacement, string> = { center: "ở giữa, dưới đề", cursor: "tại con trỏ", side: "bên phải đề" };

/** Puts the current canvas drawing into a question. Returns false when the canvas is empty. */
export function attachCanvasFigure(questionId: string, placement: FigurePlacement, cursor?: number): boolean {
  const figure = figureFromCanvas();
  if (!figure) return false;
  const store = useQuestionStore.getState();
  const question = store.questions.find((item) => item.id === questionId);
  if (!question) return false;
  const id = store.saveFigure(figure);
  store.update(questionId, placeFigure(question.source, id, placement, cursor));
  notify(`Đã đưa hình ${id} vào câu hỏi (${PLACE_NAME[placement]}).`, "success");
  return true;
}

/** Leaves the editor so the teacher can draw; a bar on the canvas brings the figure back. */
export function startDrawing(pending: PendingFigure): void {
  const store = useQuestionStore.getState();
  store.setPendingFigure(pending);
  store.setOpen(false);
}

/**
 * Shows figure `figureId` on the canvas (to look at it closely or edit it). The drawing that
 * was on the canvas is kept and put back by returnToExam / finishDrawing.
 */
export function openFigureOnCanvas(figureId: string, questionId?: string): void {
  const store = useQuestionStore.getState();
  const figure = store.figures[figureId];
  if (!figure) return;
  const geometry = useGeometryStore.getState();
  const previousObjects = store.pendingFigure?.previousObjects ?? geometry.objects;
  geometry.setObjects(Object.values(figure.objects), `Xem hình ${figureId}`, []);
  startDrawing({ figureId, placement: "center", previousObjects, questionId: questionId ?? store.currentId ?? store.questions[0]?.id ?? "" });
  // Let the canvas lay out at full size before fitting the figure into view.
  requestAnimationFrame(() => fitViewportToObjects(useGeometryStore.getState().objects));
}

/** Puts back the drawing the canvas had before a figure was opened. */
function restoreCanvas(pending: PendingFigure): void {
  if (!pending.previousObjects) return;
  useGeometryStore.getState().setObjects(Object.values(pending.previousObjects), "Trả lại hình trên khung vẽ", []);
}

/** "Quay về đề" on the canvas bar: back to the composer without changing the figure. */
export function returnToExam(): void {
  const store = useQuestionStore.getState();
  const pending = store.pendingFigure;
  if (pending) {
    restoreCanvas(pending);
    store.select(pending.questionId);
  }
  store.setOpen(true);
}

/** "Đưa vào câu hỏi" on the canvas bar. */
export function finishDrawing(placement?: FigurePlacement): boolean {
  const store = useQuestionStore.getState();
  const pending = store.pendingFigure;
  if (!pending) return false;

  if (pending.figureId) {
    const figure = figureFromCanvas();
    if (!figure) {
      notify("Khung vẽ đang trống.", "info");
      return false;
    }
    store.saveFigure(figure, pending.figureId);
    notify(`Đã cập nhật hình ${pending.figureId}.`, "success");
  } else if (!attachCanvasFigure(pending.questionId, placement ?? pending.placement, pending.cursor)) {
    notify("Khung vẽ đang trống — vẽ hình (hoặc chọn Hình mẫu) trước.", "info");
    return false;
  }

  restoreCanvas(pending);
  store.select(pending.questionId);
  store.setOpen(true);
  return true;
}
