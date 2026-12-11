import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { clsx } from "clsx";
import { useIsBrutalTheme } from "../../app/store/uiStore";

type ButtonVariant = "primary" | "secondary" | "ghost" | "outline" | "topbar" | "panel-toggle";
type ButtonSize = "xs" | "sm" | "md" | "lg";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  readonly children: ReactNode;
  readonly icon?: ReactNode;
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly active?: boolean;
};

const variantClasses: Record<ButtonVariant, Record<"brutal" | "soft", string>> = {
  primary: {
    brutal: "border-[1.5px] border-arctic-border bg-arctic-primary text-arctic-text shadow-brutal-sm hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-none active:translate-x-0 active:translate-y-0 active:shadow-none",
    soft: "border border-transparent bg-arctic-strong text-arctic-strong-text rounded-control hover:brightness-110",
  },
  secondary: {
    brutal: "border-[1.5px] border-arctic-border bg-arctic-surface text-arctic-text hover:bg-arctic-active hover:text-arctic-active-text",
    soft: "border border-arctic-border/60 bg-arctic-surface text-arctic-text rounded-control hover:bg-arctic-raised",
  },
  ghost: {
    brutal: "border-[1.5px] border-transparent bg-transparent text-arctic-text hover:border-arctic-border hover:bg-arctic-active hover:text-arctic-active-text",
    soft: "border border-transparent bg-transparent text-arctic-muted hover:bg-arctic-raised/50 hover:text-arctic-text rounded-control",
  },
  outline: {
    brutal: "border-[1.5px] border-arctic-border bg-transparent text-arctic-text hover:bg-arctic-primary hover:text-arctic-text",
    soft: "border border-arctic-border bg-transparent text-arctic-text hover:bg-arctic-raised rounded-control",
  },
  topbar: {
    brutal: "border-[1.5px] border-arctic-border bg-transparent text-arctic-text shadow-none hover:bg-arctic-primary hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-none active:translate-x-0 active:translate-y-0 active:shadow-none",
    soft: "border border-transparent bg-transparent text-arctic-muted hover:bg-arctic-raised/50 hover:text-arctic-text rounded-control",
  },
  "panel-toggle": {
    brutal: "border-[1.5px] border-arctic-border bg-transparent text-arctic-text shadow-none hover:bg-arctic-primary hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-none active:translate-x-0 active:translate-y-0 active:shadow-none",
    soft: "border border-transparent bg-transparent text-arctic-muted hover:bg-arctic-raised/50 hover:text-arctic-text rounded-control",
  },
};

const sizeClasses: Record<ButtonSize, string> = {
  xs: "h-7 px-2.5 text-[10px] gap-1.5",
  sm: "h-8 px-3 text-xs gap-2",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-12 px-5 text-sm gap-2",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({
  children,
  icon,
  variant = "secondary",
  size = "md",
  active = false,
  className,
  type = "button",
  ...props
}, ref) {
  const isBrutal = useIsBrutalTheme();

  return (
    <button
      aria-pressed={active}
      className={clsx(
        "inline-flex items-center justify-center font-semibold uppercase tracking-[0.08em] transition-all duration-150 ease-out focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40",
        active && isBrutal ? "!bg-arctic-active !text-arctic-active-text !shadow-none translate-x-0 translate-y-0" : "",
        active && !isBrutal ? "bg-arctic-raised text-arctic-text" : "",
        variantClasses[variant][isBrutal ? "brutal" : "soft"],
        sizeClasses[size],
        className,
      )}
      ref={ref}
      type={type}
      {...props}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
});
