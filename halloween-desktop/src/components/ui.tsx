import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Art, type ArtName } from "./art";

export function Card({ title, children, className = "", action }: { title?: string; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={`rounded-xl border border-neutral-800 bg-neutral-900/70 p-4 ${className}`}>
      {(title || action) && (
        <header className="mb-3 flex items-center justify-between">
          {title && <h3 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">{title}</h3>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, art }: { title: string; subtitle?: string; art?: ArtName }) {
  return (
    <header className="mb-5 flex items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-neutral-400">{subtitle}</p>}
      </div>
      {art && <Art name={art} size={56} alt="" className="shrink-0 opacity-90" />}
    </header>
  );
}

export function Button({ variant = "primary", className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  const styles = {
    primary: "bg-pumpkin text-black hover:bg-orange-500",
    ghost: "border border-neutral-700 text-neutral-200 hover:bg-neutral-800",
    danger: "bg-red-800 text-white hover:bg-red-700",
  }[variant];
  return <button {...rest} className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${styles} ${className}`} />;
}

export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={`flex items-center justify-between gap-4 py-1.5 ${disabled ? "opacity-50" : ""}`}>
      {(label || hint) && (
        <span>
          {label && <span className="block text-sm text-neutral-100">{label}</span>}
          {hint && <span className="block text-xs text-neutral-500">{hint}</span>}
        </span>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? "bg-pumpkin" : "bg-neutral-700"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${checked ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-lg border border-neutral-700 p-0.5">
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} className={`rounded-md px-3 py-1 text-sm transition ${value === o.value ? "bg-pumpkin text-black" : "text-neutral-300 hover:bg-neutral-800"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="rounded-lg border border-neutral-800 bg-neutral-950/60 p-3">
      <div className="text-xs uppercase tracking-wide text-neutral-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-neutral-100">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-neutral-500">{sub}</div>}
    </div>
  );
}

export function Bar({ label, value, max, right }: { label: string; value: number; max: number; right?: string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="mb-2">
      <div className="mb-1 flex justify-between text-sm">
        <span className="text-neutral-200">{label}</span>
        <span className="text-neutral-400">{right ?? value}</span>
      </div>
      <div className="h-2 overflow-hidden rounded bg-neutral-800">
        <div className="h-full rounded bg-pumpkin" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" | "error" }) {
  const c = { info: "border-neutral-700 text-neutral-300", warn: "border-amber-700 bg-amber-950/40 text-amber-200", error: "border-red-800 bg-red-950/50 text-red-200" }[tone];
  return <div className={`rounded-lg border px-3 py-2 text-sm ${c}`}>{children}</div>;
}
