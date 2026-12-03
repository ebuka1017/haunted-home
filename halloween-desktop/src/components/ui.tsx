import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Art, type ArtName } from "./art";

export function Card({ title, children, className = "", action }: { title?: string; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={`rounded-xl border border-line bg-panel p-4 shadow-panel ${className}`}>
      {(title || action) && (
        <header className="mb-3 flex items-center justify-between">
          {title && <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">{title}</h3>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, art }: { title: string; subtitle?: string; art?: ArtName }) {
  return (
    <header className="mb-6 flex items-start justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-bone">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm text-neutral-400">{subtitle}</p>}
      </div>
      {art && <Art name={art} size={56} alt="" className="shrink-0 drop-shadow-[0_4px_12px_rgba(0,0,0,0.5)]" />}
    </header>
  );
}

const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2 focus-visible:ring-offset-hex";

export function Button({ variant = "primary", className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  const styles = {
    primary: "bg-pumpkin text-black hover:bg-ember active:scale-[0.98]",
    ghost: "border border-line bg-panel2/40 text-neutral-200 hover:bg-panel2 hover:text-white active:scale-[0.98]",
    danger: "bg-blood text-white hover:bg-red-600 active:scale-[0.98]",
  }[variant];
  return <button {...rest} className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 ${focus} ${styles} ${className}`} />;
}

export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; hint?: string; disabled?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-4 py-1.5 ${disabled ? "opacity-50" : ""}`}>
      {(label || hint) && (
        <span>
          {label && <span className="block text-sm text-neutral-100">{label}</span>}
          {hint && <span className="block text-xs text-neutral-400">{hint}</span>}
        </span>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${focus} ${checked ? "bg-pumpkin" : "bg-panel2"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-lg border border-line bg-panel2/40 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`rounded-md px-3 py-1 text-sm font-medium transition ${focus} ${value === o.value ? "bg-pumpkin text-black" : "text-neutral-300 hover:bg-panel2 hover:text-white"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="rounded-lg border border-line bg-panel2/40 p-3">
      <div className="text-xs uppercase tracking-wider text-neutral-400">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums text-bone">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-neutral-400">{sub}</div>}
    </div>
  );
}

export function Bar({ label, value, max, right }: { label: string; value: number; max: number; right?: string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="mb-2.5">
      <div className="mb-1 flex justify-between text-sm">
        <span className="text-neutral-200">{label}</span>
        <span className="tabular-nums text-neutral-400">{right ?? value}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-panel2">
        <div className="h-full rounded-full bg-gradient-to-r from-pumpkin to-ember transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" | "error" }) {
  const c = {
    info: "border-line bg-panel2/40 text-neutral-300",
    warn: "border-amber-700/70 bg-amber-950/40 text-amber-100",
    error: "border-blood/70 bg-red-950/50 text-red-100",
  }[tone];
  return <div className={`rounded-lg border px-3 py-2 text-sm ${c}`}>{children}</div>;
}
