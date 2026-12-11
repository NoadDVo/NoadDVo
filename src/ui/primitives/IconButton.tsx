import type { ButtonHTMLAttributes, ReactNode } from "react";
import { clsx } from "clsx";
import { useIsBrutalTheme } from "../../app/store/uiStore";

import { Tooltip } from "./Tooltip";

type IconButtonSize = "sm" | "md" | "lg" | "toolbar";

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  readonly label: string;
  readonly children: ReactNode;
  readonly size?: IconButtonSize;
  readonly active?: boolean;
};

const sizeClasses: Record<IconButtonSize, string> = {
  sm: "size-9",
  md: "size-10",
  lg: "size-11",
  toolbar: "size-12",
};

export function IconButton({
  label,
  children,
  size = "md",
  active = false,
  className,
  type = "button",
  ...props
}: IconButtonProps) {
  const isBrutal = useIsBrutalTheme();

  return (
    <Tooltip label={label}>
      <button
        aria-label={label}
        className={clsx(
          "inline-flex shrink-0 items-center justify-center transition-colors duration-150 ease-out focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40",
          isBrutal ? "border-[1.5px] border-arctic-border text-arctic-text" : "",
          isBrutal && active ? "bg-arctic-active text-arctic-active-text" : "",
          isBrutal && !active ? "bg-transparent hover:bg-arctic-primary hover:text-arctic-text" : "",

          !isBrutal ? "border border-arctic-border/60 rounded-md text-arctic-muted" : "",
          !isBrutal && active ? "bg-arctic-active text-arctic-active-text border-arctic-active-text/40 shadow-[0_0_12px_rgb(var(--color-active-text)/0.15)]" : "",
          !isBrutal && !active ? "bg-arctic-surface hover:bg-arctic-raised hover:text-arctic-text" : "",

          sizeClasses[size],
          className,
        )}
        type={type}
        {...props}
      >
        {children}
      </button>
    </Tooltip>
  );
}
