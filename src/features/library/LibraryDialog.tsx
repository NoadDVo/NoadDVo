import clsx from "clsx";
import { Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { useIsBrutalTheme } from "../../app/store/uiStore";
import { notify, requestValues } from "../../core/dialogs/dialogService";
import {
  CURRICULUM,
  deleteUserTemplate,
  insertUserTemplate,
  LESSON_TEMPLATES,
  listUserTemplates,
  saveUserTemplate,
  TEMPLATE_BY_ID,
  TEMPLATE_CATEGORIES,
  type LessonTemplate,
  type TemplateCategory,
} from "../../core/templates/templateLibrary";
import { previewTemplate } from "../../core/templates/templatePreview";
import { FigureThumbnail } from "./FigureThumbnail";
import { useLibraryStore } from "./libraryStore";

type Tab = number | TemplateCategory | "mine";

/** Where each figure appears in the textbook: "Lớp 9 · Bài 27", … (for search results and tooltips). */
const PLACES: ReadonlyMap<string, readonly string[]> = (() => {
  const places = new Map<string, string[]>();
  CURRICULUM.forEach(({ grade, chapters }) =>
    chapters.forEach(({ lessons }) =>
      lessons.forEach(({ title, templateIds }) =>
        templateIds.forEach((id) => places.set(id, [...(places.get(id) ?? []), `Lớp ${grade} · ${title.split(".")[0]}`])),
      ),
    ),
  );
  return places;
})();

const templatesOf = (ids: readonly string[]) => ids.map((id) => TEMPLATE_BY_ID.get(id)).filter((template): template is LessonTemplate => Boolean(template));
const gradeCount = (grade: number) => new Set(CURRICULUM.find((entry) => entry.grade === grade)?.chapters.flatMap((chapter) => chapter.lessons.flatMap((lesson) => lesson.templateIds))).size;

/**
 * "Thư viện hình": figures arranged as in the "Kết nối tri thức" textbooks
 * (Lớp 6–12 → chương → bài), the same figures by kind, and the user's own.
 */
export function LibraryDialog() {
  const open = useLibraryStore((state) => state.open);
  const setOpen = useLibraryStore((state) => state.setOpen);
  const isBrutal = useIsBrutalTheme();
  const [tab, setTab] = useState<Tab>(6);
  const [chapterIndex, setChapterIndex] = useState<number | null>(null);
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
      text ? `${template.name} ${template.description} ${(PLACES.get(template.id) ?? []).join(" ")}`.toLowerCase().includes(text) : template.category === tab,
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
            placeholder="Tìm: tiếp tuyến, Thalès, lớp 9…"
            value={query}
          />
          <button aria-label="Đóng" className="ml-auto flex size-9 items-center justify-center rounded-control hover:bg-arctic-raised" onClick={() => setOpen(false)} type="button">
            <X size={18} />
          </button>
        </header>
        <nav className="flex gap-2 overflow-x-auto px-3 pb-3 sm:px-6" role="tablist">
          {[
            ...CURRICULUM.map(({ grade }) => ({ count: gradeCount(grade), id: grade as Tab, label: `Lớp ${grade}` })),
            ...TEMPLATE_CATEGORIES.map((category) => ({ count: LESSON_TEMPLATES.filter((template) => template.category === category.id).length, id: category.id as Tab, label: category.label })),
            { count: mine.length, id: "mine" as Tab, label: "Mẫu của tôi" },
          ].map((category, index) => (
            <button
              aria-selected={!query && tab === category.id}
              className={clsx(
                "h-8 shrink-0 whitespace-nowrap px-3 text-[13px]",
                index === CURRICULUM.length && "ml-2 sm:ml-4",
                isBrutal
                  ? clsx("border-[1.5px] border-arctic-border font-bold", !query && tab === category.id ? "bg-arctic-primary" : "bg-arctic-surface")
                  : clsx("rounded-control font-medium", !query && tab === category.id ? "bg-arctic-strong text-arctic-strong-text" : "bg-arctic-surface text-arctic-muted hover:text-arctic-text"),
              )}
              key={category.id}
              onClick={() => {
                setQuery("");
                setTab(category.id);
                setChapterIndex(null);
              }}
              role="tab"
              type="button"
            >
              {category.label}
              <span className="ml-1.5 opacity-60">{category.count}</span>
            </button>
          ))}
        </nav>
        <div className="min-h-0 flex-1 overflow-auto px-3 pb-3 sm:px-6 sm:pb-6">
          {typeof tab === "number" && !query ? (
            <GradeView cardClassName={card} chapterIndex={chapterIndex} grade={tab} isBrutal={isBrutal} onChapter={setChapterIndex} onInsert={insert} />
          ) : tab === "mine" && !query ? (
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
                <TemplateCard className={card} key={template.id} onInsert={() => insert(template)} place={query ? PLACES.get(template.id)?.[0] : undefined} template={template} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function GradeView({
  grade,
  chapterIndex,
  onChapter,
  onInsert,
  cardClassName,
  isBrutal,
}: {
  readonly grade: number;
  readonly chapterIndex: number | null;
  readonly onChapter: (index: number | null) => void;
  readonly onInsert: (template: LessonTemplate) => void;
  readonly cardClassName: string;
  readonly isBrutal: boolean;
}) {
  const chapters = CURRICULUM.find((entry) => entry.grade === grade)?.chapters ?? [];
  const shown = chapterIndex === null ? chapters : chapters.filter((_, index) => index === chapterIndex);
  const chip = (active: boolean) =>
    clsx(
      "shrink-0 px-2.5 py-1 text-left text-[12px] leading-snug",
      isBrutal
        ? clsx("border-[1.5px] border-arctic-border font-semibold", active ? "bg-arctic-primary" : "bg-arctic-surface")
        : clsx("rounded-control", active ? "bg-arctic-active font-semibold text-arctic-text" : "text-arctic-muted hover:bg-arctic-raised hover:text-arctic-text"),
    );

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <nav aria-label={`Chương — Lớp ${grade}`} className="flex gap-1.5 overflow-x-auto pb-1 lg:sticky lg:top-0 lg:w-56 lg:shrink-0 lg:flex-col lg:overflow-visible">
        <button className={chip(chapterIndex === null)} onClick={() => onChapter(null)} type="button">
          Tất cả chương
        </button>
        {chapters.map((chapter, index) => (
          <button className={chip(chapterIndex === index)} key={chapter.title} onClick={() => onChapter(index)} title={chapter.title} type="button">
            <span className="whitespace-nowrap lg:whitespace-normal">{chapter.title}</span>
          </button>
        ))}
      </nav>
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        {shown.map((chapter) => (
          <section key={chapter.title}>
            <h3 className={clsx("mb-2 text-[14px]", isBrutal ? "font-bold uppercase tracking-wide" : "font-display font-semibold")}>{chapter.title}</h3>
            <div className="flex flex-col gap-3">
              {chapter.lessons.map((lesson) => (
                <div key={lesson.title}>
                  <h4 className="mb-1.5 text-[12.5px] font-semibold text-arctic-muted">{lesson.title}</h4>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
                    {templatesOf(lesson.templateIds).map((template) => (
                      <TemplateCard className={cardClassName} key={template.id} onInsert={() => onInsert(template)} template={template} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function TemplateCard({
  template,
  onInsert,
  className,
  place,
}: {
  readonly template: LessonTemplate;
  readonly onInsert: () => void;
  readonly className: string;
  readonly place?: string | undefined;
}) {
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
      <span className="px-3 pb-3 pt-0.5 text-[11px] leading-snug text-arctic-muted">
        {place ? <span className="mb-0.5 block font-semibold text-arctic-text">{place}</span> : null}
        {template.description}
      </span>
    </button>
  );
}
