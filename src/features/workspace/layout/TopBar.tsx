import { useEffect, useSyncExternalStore } from "react";
import { clsx } from "clsx";

import { useUiStore, useIsBrutalTheme } from "../../../app/store/uiStore";

import { projectManager } from "../../../core/project";
import { Divider, Button } from "../../../ui/primitives";
import { BrandMark } from "./BrandMark";
import { ExportMenu } from "./ExportMenu";
import { HelpGroup } from "./HelpGroup";
import { ProjectMenu } from "./ProjectMenu";
import { ProjectDialogs } from "./ProjectDialogs";
import { ThemeGroup } from "./ThemeGroup";
import { UndoRedoGroup } from "./UndoRedoGroup";
import { FileQuestion, LayoutTemplate, MonitorPlay, PanelRight } from "lucide-react";
import { presentFigure } from "../../steps/stepStore";
import { useQuestionStore } from "../../questions/questionStore";
import { useLibraryStore } from "../../library/libraryStore";

export function TopBar() {
  const projectState = useSyncExternalStore(
    projectManager.subscribe,
    projectManager.getSnapshot,
    projectManager.getSnapshot,
  );

  const isBrutal = useIsBrutalTheme();
  const isRightPanelOpen = useUiStore((state) => state.isRightPanelOpen);
  const toggleRightPanel = useUiStore((state) => state.toggleRightPanel);

  // F5 presents the drawing (the question editor handles its own F5).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "F5" || useQuestionStore.getState().open) return;
      event.preventDefault();
      presentFigure();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <header className={clsx(
        "flex h-[56px] sm:h-[60px] shrink-0 items-center gap-2 sm:gap-4 px-2 sm:px-4 z-40 relative transition-colors duration-200",
        isBrutal ? "border-b-[1.5px] border-arctic-border bg-arctic-header shadow-none" : "",
        !isBrutal ? "border-b border-transparent bg-arctic-background" : ""
      )}>
        <BrandMark brutal={isBrutal} />

        <Divider orientation="vertical" className="my-4 hidden sm:block" />
        <UndoRedoGroup />

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <Button
            aria-label="Trình chiếu hình vẽ"
            className="max-sm:w-9 max-sm:px-0"
            icon={<MonitorPlay size={15} strokeWidth={2.2} />}
            onClick={presentFigure}
            size="xs"
            title="Trình chiếu hình vẽ toàn màn hình, hiện dần từng bước dựng (F5)"
            variant="panel-toggle"
          >
            <span className="hidden lg:inline">Trình chiếu</span>
          </Button>
          <Button
            aria-label="Soạn câu hỏi"
            className="max-sm:w-9 max-sm:px-0"
            icon={<FileQuestion size={15} strokeWidth={2.2} />}
            onClick={() => useQuestionStore.getState().setOpen(true)}
            size="xs"
            title="Soạn câu hỏi bằng LaTeX (ex_test) và trình chiếu cho học sinh"
            variant="panel-toggle"
          >
            <span className="hidden lg:inline">Soạn câu hỏi</span>
          </Button>
          <Button
            className="max-sm:w-9 max-sm:px-0"
        aria-label="Hình mẫu"
            icon={<LayoutTemplate size={15} strokeWidth={2.2} />}
            onClick={() => useLibraryStore.getState().setOpen(true)}
            size="xs"
            title="Thư viện hình mẫu: tam giác, đường tròn, hình chóp, lăng trụ, nón, trụ, cầu… (Ctrl+L)"
            variant="panel-toggle"
          >
            <span className="hidden lg:inline">Hình mẫu</span>
          </Button>
          <Button
            active={isRightPanelOpen}
            aria-label="Bảng bên"
            className="max-sm:w-9 max-sm:px-0"
            icon={<PanelRight size={15} strokeWidth={2.2} />}
            onClick={toggleRightPanel}
            size="xs"
            title={isRightPanelOpen ? "Ẩn bảng bên (thuộc tính, đối tượng, các bước)" : "Hiện bảng bên"}
            variant="panel-toggle"
          >
            <span className="hidden lg:inline">Bảng bên</span>
          </Button>
          <ProjectMenu projectState={projectState} />
          <ExportMenu />
          <ThemeGroup />
          <div className="hidden sm:block"><HelpGroup /></div>
        </div>
      </header>
      <ProjectDialogs projectState={projectState} />
    </>
  );
}
