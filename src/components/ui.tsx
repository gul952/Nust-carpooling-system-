import type { ComponentProps, ReactNode } from "react";

const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: "primary" | "secondary" | "ghost" }) {
  const styles = {
    primary: "bg-brand text-brand-foreground hover:opacity-90",
    secondary: "border border-border bg-surface text-foreground hover:bg-background",
    ghost: "text-brand hover:underline",
  }[variant];
  return (
    <button
      {...props}
      className={`inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${focus} ${className}`}
    />
  );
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
      <label htmlFor={htmlFor} className="text-sm font-medium">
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
  "min-h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-foreground placeholder:text-muted";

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
    error: "border-danger/40 text-danger",
    warning: "border-accent text-foreground",
    info: "border-border text-muted",
  }[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`bg-surface rounded-md border px-3 py-2 text-sm ${styles}`}
    >
      {children}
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
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div
        className={`grid gap-2 ${columns === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2"}`}
      >
        {options.map((o) => (
          <label
            key={o.value}
            className={`has-[:focus-visible]:outline-brand flex min-h-11 cursor-pointer items-center justify-center rounded-md border px-3 text-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${
              value === o.value
                ? "border-brand bg-brand text-brand-foreground"
                : "border-border bg-surface hover:bg-background"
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
