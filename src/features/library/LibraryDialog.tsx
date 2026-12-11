import clsx from "clsx";
import { Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { useIsBrutalTheme } from "../../app/store/uiStore";
import { notify, requestValues } from "../../core/dialogs/dialogService";
import {
  deleteUserTemplate,
  insertUserTemplate,
  LESSON_TEMPLATES,
  listUserTemplates,
  saveUserTemplate,
  TEMPLATE_CATEGORIES,
  type LessonTemplate,
  type TemplateCategory,
} from "../../core/templates/templateLibrary";
import { previewTemplate } from "../../core/templates/templatePreview";
import { FigureThumbnail } from "./FigureThumbnail";
import { useLibraryStore } from "./libraryStore";

type Tab = TemplateCategory | "mine";

/** "Thư viện hình": familiar plane figures, solids and graphs, plus the user's own. */
export function LibraryDialog() {
  const open = useLibraryStore((state) => state.open);
  const setOpen = useLibraryStore((state) => state.setOpen);
  const isBrutal = useIsBrutalTheme();
  const [tab, setTab] = useState<Tab>("plane");
  const [query, setQuery] = useState("");
  const [mine, setMine] = useState(listUserTemplates);

  useEffect(() => {
    if (open) setMine(listUserTemplates());
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  const templates = useMemo(() => {
    const text = query.trim().toLowerCase();
    return LESSON_TEMPLATES.filter((template) =>
      text ? `${template.name} ${template.description}`.toLowerCase().includes(text) : template.category === tab,
    );
  }, [query, tab]);

  if (!open) return null;

  const insert = (template: LessonTemplate) => {
    setOpen(false);
    const result = template.build();
    notify(result.message, result.ok ? "success" : "error");
  };

  const card = clsx(
    "group flex flex-col overflow-hidden text-left transition",
    isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface hover:bg-arctic-active" : "rounded-card border border-arctic-border/70 bg-arctic-surface hover:border-arctic-primary hover:shadow-md",
  );

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-arctic-overlay/30 p-2 sm:p-6" onMouseDown={(event) => event.target === event.currentTarget && setOpen(false)} role="presentation">
      <div
        aria-label="Thư viện hình"
        aria-modal="true"
        className={clsx(
          "flex h-[min(760px,94dvh)] w-[min(1040px,98vw)] flex-col text-arctic-text",
          isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-background" : "rounded-card bg-arctic-background shadow-2xl",
        )}
        role="dialog"
      >
        <header className="flex flex-wrap items-center gap-2 px-3 pb-3 pt-3 sm:flex-nowrap sm:gap-4 sm:px-6 sm:pt-5">
          <h2 className={clsx("whitespace-nowrap text-[17px] sm:text-[20px]", isBrutal ? "font-bold uppercase tracking-wide" : "font-display font-semibold")}>Thư viện hình</h2>
          <input
            aria-label="Tìm hình"
            className={clsx("order-last h-9 w-full px-3 text-[13px] outline-none sm:order-none sm:w-64", isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface" : "rounded-control border border-arctic-border bg-arctic-surface")}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm: tiếp tuyến, chóp, nón…"
            value={query}
          />
          <button aria-label="Đóng" className="ml-auto flex size-9 items-center justify-center rounded-control hover:bg-arctic-raised" onClick={() => setOpen(false)} type="button">
            <X size={18} />
          </button>
        </header>
        <nav className="flex gap-2 overflow-x-auto px-3 pb-3 sm:px-6" role="tablist">
          {[...TEMPLATE_CATEGORIES, { id: "mine" as const, label: "Mẫu của tôi" }].map((category) => (
            <button
              aria-selected={!query && tab === category.id}
              className={clsx(
                "h-8 shrink-0 whitespace-nowrap px-3 text-[13px] sm:px-4",
                isBrutal
                  ? clsx("border-[1.5px] border-arctic-border font-bold", !query && tab === category.id ? "bg-arctic-primary" : "bg-arctic-surface")
                  : clsx("rounded-control font-medium", !query && tab === category.id ? "bg-arctic-strong text-arctic-strong-text" : "bg-arctic-surface text-arctic-muted hover:text-arctic-text"),
              )}
              key={category.id}
              onClick={() => {
                setQuery("");
                setTab(category.id);
              }}
              role="tab"
              type="button"
            >
              {category.label}
              <span className="ml-1.5 opacity-60">
                {category.id === "mine" ? mine.length : LESSON_TEMPLATES.filter((template) => template.category === category.id).length}
              </span>
            </button>
          ))}
        </nav>
        <div className="min-h-0 flex-1 overflow-auto px-3 pb-3 sm:px-6 sm:pb-6">
          {tab === "mine" && !query ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
              <button
                className={clsx(card, "items-center justify-center p-6 text-[13px] font-semibold")}
                onClick={() =>
                  requestValues(
                    {
                      description: "Lưu các đối tượng đang chọn (kèm những gì chúng phụ thuộc), hoặc cả hình nếu chưa chọn gì.",
                      fields: [{ defaultValue: "Mẫu của tôi", key: "name", label: "Tên mẫu" }],
                      submitLabel: "Lưu mẫu",
                      title: "Lưu hình hiện tại làm mẫu",
                    },
                    (values) => {
                      const result = saveUserTemplate(values.name ?? "");
                      notify(result.message, result.ok ? "success" : "error");
                      setMine(listUserTemplates());
                    },
                  )
                }
                type="button"
              >
                + Lưu hình hiện tại làm mẫu
              </button>
              {mine.map((template) => (
                <div className={card} key={template.id}>
                  <button
                    className="flex flex-1 flex-col text-left"
                    onClick={() => {
                      setOpen(false);
                      const result = insertUserTemplate(template);
                      notify(result.message, result.ok ? "success" : "error");
                    }}
                    type="button"
                  >
                    <div className="aspect-[4/3] w-full p-3 text-arctic-text">
                      <FigureThumbnail objects={template.objects} />
                    </div>
                    <span className="px-3 pb-3 text-[13px] font-semibold">{template.name}</span>
                  </button>
                  <button
                    aria-label={`Xóa mẫu ${template.name}`}
                    className="flex items-center gap-1 self-end px-3 pb-2 text-[11px] text-arctic-muted hover:text-[rgb(var(--color-danger))]"
                    onClick={() => {
                      deleteUserTemplate(template.id);
                      setMine(listUserTemplates());
                    }}
                    type="button"
                  >
                    <Trash2 size={12} /> Xóa
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
              {templates.length === 0 ? <p className="text-[13px] text-arctic-muted">Không tìm thấy hình nào.</p> : null}
              {templates.map((template) => (
                <TemplateCard className={card} key={template.id} onInsert={() => insert(template)} template={template} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TemplateCard({ template, onInsert, className }: { readonly template: LessonTemplate; readonly onInsert: () => void; readonly className: string }) {
  // Built after render (it briefly swaps the store and restores it).
  const [objects, setObjects] = useState<ReturnType<typeof previewTemplate>>(null);

  useEffect(() => {
    setObjects(previewTemplate(template));
  }, [template]);

  return (
    <button className={className} onClick={onInsert} title={template.description} type="button">
      <div className="aspect-[4/3] w-full border-b border-arctic-border/40 bg-arctic-canvas p-3 text-[#111]">
        {objects ? <FigureThumbnail objects={objects} /> : null}
      </div>
      <span className="px-3 pt-2 text-[13px] font-semibold leading-snug">{template.name}</span>
      <span className="px-3 pb-3 pt-0.5 text-[11px] leading-snug text-arctic-muted">{template.description}</span>
    </button>
  );
}
