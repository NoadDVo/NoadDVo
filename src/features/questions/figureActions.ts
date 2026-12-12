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

  store.setPendingFigure(null);
  store.select(pending.questionId);
  store.setOpen(true);
  return true;
}
