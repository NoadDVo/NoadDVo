import { clsx } from "clsx";
import { ImageIcon, X } from "lucide-react";

import { useIsBrutalTheme } from "../../app/store/uiStore";
import { finishDrawing, returnToExam } from "./figureActions";
import { useQuestionStore } from "./questionStore";

/** Shown on the canvas while the teacher draws a figure for a question. */
export function FigurePendingBar() {
  const pending = useQuestionStore((state) => state.pendingFigure);
  const open = useQuestionStore((state) => state.open);
  const questions = useQuestionStore((state) => state.questions);
  const isBrutal = useIsBrutalTheme();
  if (!pending || open) return null;

  const number = questions.findIndex((question) => question.id === pending.questionId) + 1;
  const button = clsx(
    "h-8 whitespace-nowrap px-3 text-[12px] font-semibold",
    isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-primary hover:-translate-y-px" : "rounded-control bg-arctic-strong text-arctic-strong-text hover:brightness-110",
  );

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[64px] z-[55] flex justify-center px-2">
      <div
        className={clsx(
          "pointer-events-auto flex flex-wrap items-center justify-center gap-2 px-3 py-2 text-[13px]",
          isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface shadow-brutal-sm" : "rounded-[12px] bg-arctic-surface shadow-xl ring-1 ring-arctic-border/40",
        )}
        role="status"
      >
        <ImageIcon size={15} />
        <span>
          <b>{pending.figureId ? `Đang xem hình ${pending.figureId}` : `Vẽ hình cho Câu ${number}`}</b>
          <span className="text-arctic-muted">{pending.figureId ? " — có thể sửa trực tiếp; xong bấm:" : " — vẽ (hoặc chọn Hình mẫu), xong bấm:"}</span>
        </span>
        {pending.figureId ? (
          <>
            <button className={button} onClick={returnToExam} title="Quay lại đề, giữ nguyên hình như cũ" type="button">
              Quay về đề
            </button>
            <button className={button} onClick={() => finishDrawing()} title="Lưu những gì vừa sửa vào hình trong đề" type="button">
              Lưu thay đổi vào hình
            </button>
          </>
        ) : (
          <>
            <button className={button} onClick={() => finishDrawing("side")} title="\immini{đề}{hình}" type="button">
              Đưa vào Câu {number}: bên phải đề
            </button>
            <button className={button} onClick={() => finishDrawing("center")} type="button">
              Giữa, dưới đề
            </button>
          </>
        )}
        {pending.figureId ? null : (
          <button
            aria-label="Hủy, quay lại soạn câu hỏi"
            className="inline-flex h-8 items-center gap-1 px-2 text-[12px] text-arctic-muted hover:text-arctic-text"
            onClick={returnToExam}
            title="Hủy, quay lại soạn câu hỏi"
            type="button"
          >
            <X size={14} /> Hủy
          </button>
        )}
      </div>
    </div>
  );
}
