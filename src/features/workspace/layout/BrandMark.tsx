import { clsx } from "clsx";

/**
 * NoadDVo logo: the letter N drawn as a geometry figure — three segments
 * through four labelled points, with a small right-angle mark at the foot.
 */
export function BrandMark({ brutal, onClick, label, title }: { readonly brutal: boolean; readonly onClick?: () => void; readonly label?: string; readonly title?: string }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      aria-label={onClick ? label : undefined}
      className={clsx("flex shrink-0 items-center gap-2.5", onClick && "group cursor-pointer rounded-control focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-arctic-active")}
      onClick={onClick}
      title={title ?? "NoadDVo Geometry Studio"}
      {...(onClick ? { type: "button" as const } : {})}
    >
      <div
        className={clsx(
          "flex size-10 items-center justify-center transition-[colors,transform] duration-200",
          onClick && "group-hover:-translate-y-px group-active:translate-y-px",
          brutal
            ? "rounded-none border-[1.5px] border-arctic-border bg-arctic-primary text-arctic-text shadow-brutal-sm"
            : "rounded-control bg-arctic-strong text-arctic-strong-text",
        )}
      >
        <svg aria-hidden="true" fill="none" height="28" viewBox="0 0 28 28" width="28">
          {/* right-angle mark at the bottom-left vertex */}
          <path d="M7 19.5h2.5V22" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.2" />
          {/* the N: up, diagonal down, up */}
          <path d="M7 22V6l14 16V6" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" />
          {/* vertices as geometry points */}
          {[
            [7, 22],
            [7, 6],
            [21, 22],
            [21, 6],
          ].map(([x, y]) => (
            <circle cx={x} cy={y} fill={brutal ? "rgb(var(--color-primary))" : "rgb(var(--color-strong))"} key={`${x}-${y}`} r="2.3" stroke="currentColor" strokeWidth="1.6" />
          ))}
        </svg>
      </div>
      <span
        className={clsx(
          "hidden select-none font-display text-[19px] leading-none sm:inline",
          brutal ? "font-black tracking-tight text-arctic-text" : "font-semibold tracking-tight text-arctic-text",
        )}
      >
        Noad<span className={clsx("italic", brutal ? "text-arctic-active" : "text-arctic-strong opacity-70")}>DVo</span>
      </span>
    </Tag>
  );
}
