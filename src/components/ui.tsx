import type { ComponentProps, ReactNode } from "react";

const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "onDark";

const BUTTON_STYLES: Record<ButtonVariant, string> = {
  primary: "bg-brand text-brand-foreground hover:bg-night",
  secondary: "border border-brand bg-surface text-brand hover:bg-tint",
  ghost: "text-brand hover:bg-tint",
  danger: "border border-danger bg-surface text-danger hover:bg-danger-tint",
  onDark: "border border-white/40 text-white hover:bg-white/10",
};

/**
 * The class string for a button. Use it on a <Link> to make a link look like a button
 * (`<Link className={buttonClass("primary")}>`), so links and buttons stay identical.
 */
export function buttonClass(variant: ButtonVariant = "primary", extra = "") {
  return `inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_STYLES[variant]} ${focus} ${extra}`;
}

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant }) {
  return <button {...props} className={buttonClass(variant, className)} />;
}

export function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-muted text-xs">{hint}</p>}
      {error && (
        <p role="alert" className="text-danger text-xs">
          {error}
        </p>
      )}
    </div>
  );
}

const inputBase =
  "min-h-11 w-full rounded-md border border-field bg-surface px-3 text-base text-foreground placeholder:text-muted";

export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return <input {...props} className={`${inputBase} ${focus} ${className}`} />;
}

export function Select({ className = "", ...props }: ComponentProps<"select">) {
  return <select {...props} className={`${inputBase} ${focus} ${className}`} />;
}

export function Alert({
  tone = "error",
  children,
}: {
  tone?: "error" | "warning" | "info";
  children: ReactNode;
}) {
  const styles = {
    error: "border-danger/40 border-l-danger bg-danger-tint text-danger",
    warning: "border-accent/60 border-l-accent bg-warning-tint text-foreground",
    info: "border-border border-l-brand bg-tint text-foreground",
  }[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-md border border-l-4 px-3 py-2 text-sm ${styles}`}
    >
      {children}
    </div>
  );
}

type ChipTone = "neutral" | "info" | "success" | "warning" | "danger";

const CHIP_STYLES: Record<ChipTone, string> = {
  neutral: "bg-background text-muted border border-border",
  info: "bg-tint text-brand",
  success: "bg-success-tint text-success",
  warning: "bg-warning-tint text-accent-text",
  danger: "bg-danger-tint text-danger",
};

/** A small status label. Always carries words, never colour alone. */
export function Chip({
  tone = "neutral",
  children,
  className = "",
}: {
  tone?: ChipTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${CHIP_STYLES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function CheckIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      width="14"
      height="14"
      viewBox="0 0 16 16"
      className={`inline-block shrink-0 ${className}`}
    >
      <path
        d="M3 8.5l3.2 3L13 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Page title block: small brass label, serif title, optional lead line and a right-hand action. */
export function PageHeader({
  eyebrow,
  title,
  lead,
  action,
}: {
  eyebrow?: string;
  title: ReactNode;
  lead?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">{title}</h1>
        {lead && <p className="text-muted mt-1.5 max-w-2xl text-sm">{lead}</p>}
      </div>
      {action}
    </div>
  );
}

/** A flat white card with a hairline border and a coloured top rule. */
export function Card({
  children,
  tone = "brand",
  className = "",
  as = "div",
  ...rest
}: {
  children: ReactNode;
  tone?: "brand" | "success" | "accent" | "plain";
  className?: string;
  as?: "div" | "section" | "article" | "li";
} & Omit<ComponentProps<"div">, "children" | "className">) {
  const top = {
    brand: "border-t-4 border-t-brand",
    success: "border-t-4 border-t-success",
    accent: "border-t-4 border-t-accent",
    plain: "",
  }[tone];
  // Only the tag name varies; every allowed tag accepts the same div props.
  const Tag = as as "div";
  return (
    <Tag
      {...rest}
      className={`border-border bg-surface rounded-md border ${top} ${className}`}
    >
      {children}
    </Tag>
  );
}

/** An empty-state box: dashed, calm, with a way forward. */
export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="border-border bg-background/60 rounded-md border border-dashed p-8 text-center">
      <p className="font-semibold">{title}</p>
      {children && <p className="text-muted mx-auto mt-1 max-w-md text-sm">{children}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

/** Radio group rendered as large segmented choices. */
export function Choice<T extends string>({
  name,
  legend,
  value,
  options,
  onChange,
  columns = 2,
}: {
  name: string;
  legend: string;
  value: T | "";
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  columns?: 2 | 3;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-semibold">{legend}</legend>
      <div
        className={`grid gap-2 ${columns === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2"}`}
      >
        {options.map((o) => (
          <label
            key={o.value}
            className={`has-[:focus-visible]:outline-brand flex min-h-11 cursor-pointer items-center justify-center rounded-md border px-3 text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${
              value === o.value
                ? "border-brand bg-brand text-brand-foreground"
                : "border-field bg-surface text-foreground hover:bg-tint"
            }`}
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="sr-only"
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A numbered progress line for multi-step flows (registration, the trip steps). */
export function Steps({ labels, current }: { labels: string[]; current: number }) {
  return (
    <ol aria-label="Progress" className="flex items-center">
      {labels.map((label, i) => {
        const n = i + 1;
        const done = n < current;
        const on = n === current;
        return (
          <li
            key={label}
            aria-current={on ? "step" : undefined}
            className="flex flex-1 items-center last:flex-none"
          >
            <span className="flex items-center gap-2">
              <span
                className={`grid size-6 shrink-0 place-items-center rounded-full border-2 text-xs font-bold ${
                  on
                    ? "border-accent bg-accent text-night"
                    : done
                      ? "border-accent bg-brand text-white"
                      : "border-field bg-surface text-muted"
                }`}
              >
                {done ? <CheckIcon /> : n}
              </span>
              <span
                className={`text-xs font-semibold ${on ? "text-brand" : "text-muted hidden sm:inline"}`}
              >
                {label}
              </span>
            </span>
            {i < labels.length - 1 && (
              <span
                aria-hidden
                className={`mx-2 h-0.5 min-w-3 flex-1 ${done ? "bg-accent" : "bg-border"}`}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Chevron({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      width="16"
      height="16"
      viewBox="0 0 16 16"
      className={`shrink-0 transition-transform ${className}`}
    >
      <path
        d="M4 6l4 4 4-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * A section the reader can open and close (a native <details>, so it works with the keyboard and
 * screen readers and needs no script). Used to keep the detail one click away instead of always on screen.
 */
export function Disclosure({
  summary,
  hint,
  children,
  defaultOpen = false,
  className = "",
  id,
}: {
  summary: ReactNode;
  /** A short line next to the title, shown even when closed. */
  hint?: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  className?: string;
  id?: string;
}) {
  return (
    <details id={id} open={defaultOpen} className={`group ${className}`}>
      <summary
        className={`text-brand hover:bg-tint/60 focus-visible:outline-brand flex min-h-11 list-none items-center justify-between gap-3 rounded-md px-1 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden`}
      >
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-3">
          <span>{summary}</span>
          {hint && <span className="text-muted text-sm font-normal">{hint}</span>}
        </span>
        <Chevron className="group-open:rotate-180" />
      </summary>
      <div className="pt-2">{children}</div>
    </details>
  );
}
