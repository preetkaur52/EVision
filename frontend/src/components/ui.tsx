import React, { useId, useState } from "react";
import { ChevronDown, CloudOff } from "lucide-react";

export function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-5 border-b border-line pb-8 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        {eyebrow && (
          <p className="mb-3 text-xs font-medium uppercase tracking-[0.14em] text-ink-muted">
            {eyebrow}
          </p>
        )}
        <h1 className="text-balance font-display text-4xl leading-[1.05] text-ink md:text-5xl">
          {title}
        </h1>
        {description && (
          <p className="mt-4 text-pretty text-base leading-relaxed text-ink-soft">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={cx(
        "rounded-lg border border-line bg-surface shadow-soft transition-shadow duration-300 hover:shadow-lift",
        className
      )}
    >
      {(title || actions) && (
        <div className="flex flex-col gap-3 px-6 pt-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            {title && <h2 className="text-[15px] font-semibold text-ink">{title}</h2>}
            {description && (
              <p className="mt-1 text-sm leading-relaxed text-ink-muted">{description}</p>
            )}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cx("px-6 pb-6 pt-5", bodyClassName)}>{children}</div>
    </section>
  );
}

type Tone = "powder" | "peach" | "lavender" | "sage" | "butter" | "neutral";

const TONE_DOT: Record<Tone, string> = {
  powder: "bg-powder-deep",
  peach: "bg-peach-deep",
  lavender: "bg-lavender-deep",
  sage: "bg-sage-deep",
  butter: "bg-butter-deep",
  neutral: "bg-ink-muted",
};

export function StatStrip({
  items,
}: {
  items: Array<{ label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: Tone }>;
}) {
  return (
    <dl
      className={cx(
        "grid grid-cols-1 overflow-hidden rounded-lg border border-line bg-surface shadow-soft sm:grid-cols-2",
        items.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"
      )}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className="group border-b border-line px-6 py-5 transition-colors last:border-b-0 hover:bg-canvas sm:[&:nth-child(odd)]:border-r lg:border-b-0 lg:border-r lg:last:border-r-0"
        >
          <dt className="flex items-center gap-2 text-xs font-medium text-ink-muted">
            <span className={cx("h-1.5 w-1.5 rounded-full", TONE_DOT[item.tone ?? "neutral"])} />
            {item.label}
          </dt>
          <dd className="tabular mt-2 text-3xl font-semibold tracking-tight text-ink">
            {item.value}
          </dd>
          {item.hint && <dd className="mt-1 text-sm text-ink-muted">{item.hint}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function Segmented<T extends string | number>({
  value,
  onChange,
  options,
  label,
  size = "md",
}: {
  value: T;
  onChange: (v: T) => void;
  options: ReadonlyArray<{ value: T; label: React.ReactNode }>;
  label: string;
  size?: "sm" | "md";
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex flex-wrap rounded-md border border-line bg-canvas p-0.5"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={cx(
              "rounded-[5px] font-medium transition-all duration-200",
              size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm",
              active
                ? "bg-surface text-ink shadow-soft ring-1 ring-line"
                : "text-ink-muted hover:text-ink"
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function Disclosure({
  title,
  description,
  children,
  defaultOpen = false,
  onToggle,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  onToggle?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <section className="rounded-lg border border-line bg-surface shadow-soft">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          const next = !open;
          setOpen(next);
          onToggle?.(next);
        }}
        className="flex w-full items-center justify-between gap-4 rounded-lg px-6 py-5 text-left transition-colors hover:bg-canvas"
      >
        <div>
          <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
          {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
        </div>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface">
          <ChevronDown
            className={cx(
              "h-4 w-4 text-ink-soft transition-transform duration-300",
              open && "rotate-180"
            )}
            aria-hidden="true"
          />
        </span>
      </button>
      <div
        id={id}
        className={cx(
          "grid transition-[grid-template-rows] duration-300 ease-out",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
      >
        <div className="overflow-hidden">
          {open && <div className="border-t border-line p-6">{children}</div>}
        </div>
      </div>
    </section>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: Tone | "forest";
}) {
  const styles: Record<string, string> = {
    powder: "bg-powder text-powder-deep",
    peach: "bg-peach text-peach-deep",
    lavender: "bg-lavender text-lavender-deep",
    sage: "bg-sage text-forest",
    butter: "bg-butter text-[#7A6420]",
    neutral: "bg-canvas text-ink-soft ring-1 ring-line",
    forest: "bg-forest text-canvas",
  };
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium",
        styles[tone]
      )}
    >
      {children}
    </span>
  );
}

export function DataUnavailable({
  title = "Live data unavailable",
  message,
  compact = false,
}: {
  title?: string;
  message?: string;
  compact?: boolean;
}) {
  return (
    <div
      role="status"
      className={cx(
        "flex flex-col items-center justify-center rounded-lg border border-dashed border-line-strong bg-surface text-center",
        compact ? "px-6 py-10" : "px-6 py-16"
      )}
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-canvas ring-1 ring-line">
        <CloudOff className="h-4 w-4 text-ink-muted" aria-hidden="true" />
      </span>
      <p className="mt-4 text-sm font-semibold text-ink">{title}</p>
      <p className="mt-1 max-w-md text-pretty text-sm leading-relaxed text-ink-muted">
        {message ??
          "This view loads results from the EVision FastAPI service. Start the backend to see live data — nothing is shown until real results are available."}
      </p>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-md bg-[#F1EFEA]", className)} />;
}

export function LivePlaceholder({
  className,
  title = "Awaiting live data",
  message = "This section fills in when the EVision API is running.",
}: {
  className?: string;
  title?: string;
  message?: string;
}) {
  return (
    <div
      role="status"
      className={cx(
        "flex flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-line-strong bg-canvas/60 px-6 text-center",
        className
      )}
    >
      <span className="rounded bg-peach/70 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-soft">
        Preview
      </span>
      <p className="text-sm font-medium text-ink">{title}</p>
      {message && <p className="max-w-sm text-xs leading-relaxed text-ink-muted">{message}</p>}
    </div>
  );
}

export function placeholderStats(items: Array<{ label: string; tone?: Tone }>) {
  return items.map((item) => ({
    ...item,
    value: <span className="text-ink-muted/60">—</span>,
    hint: "Live value unavailable",
  }));
}

export function ChartSkeleton({ height = "h-72" }: { height?: string }) {
  return (
    <div className={cx("flex items-end gap-2", height)} aria-hidden="true">
      {[40, 65, 50, 80, 60, 90, 70, 55, 75, 45, 62, 85].map((h, i) => (
        <div
          key={i}
          className="flex-1 animate-pulse rounded-sm bg-[#F1EFEA]"
          style={{ height: `${h}%`, animationDelay: `${i * 60}ms` }}
        />
      ))}
    </div>
  );
}

export function Legend({
  items,
}: {
  items: Array<{ label: string; color: string; dashed?: boolean }>;
}) {
  return (
    <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-soft">
      {items.map((it) => (
        <li key={it.label} className="inline-flex items-center gap-2">
          {it.dashed ? (
            <span
              className="h-0 w-4 border-t-2 border-dashed"
              style={{ borderColor: it.color }}
              aria-hidden="true"
            />
          ) : (
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: it.color }}
              aria-hidden="true"
            />
          )}
          {it.label}
        </li>
      ))}
    </ul>
  );
}

export function ScopeNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-muted">
      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-ink-muted" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
