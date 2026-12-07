/** Redesign (v2) building blocks: charts, hero card, trust labels, stage track, action rows, checklist. Server-safe (no client state). */
import Link from "next/link";
import type { ReactNode } from "react";
import { Badge, type Tone } from "./Badge";
import { Avatar } from "./Avatar";

export type SegTone = "success" | "warning" | "danger" | "primary" | "accent" | "info" | "muted";

// ── Trust label ────────────────────────────────────────────
export type TrustLevel = "self-reported" | "screenshot" | "analytics" | "verified";
const TRUST: Record<TrustLevel, { tone: Tone; label: string }> = {
  "self-reported": { tone: "info", label: "Self-reported" },
  screenshot: { tone: "neutral", label: "Screenshot" },
  analytics: { tone: "primary", label: "Analytics export" },
  verified: { tone: "accent", label: "✓ Verified" },
};
/** Maps the DB trust level (low/medium/high/verified) to the label level. */
export const trustFromDb = (t: string | null | undefined): TrustLevel => (t === "verified" ? "verified" : t === "high" ? "analytics" : t === "medium" ? "screenshot" : "self-reported");
export function TrustLabel({ level, date }: { level: TrustLevel; date?: string }) {
  const t = TRUST[level];
  return <Badge tone={t.tone} title={date ? `${t.label} · ${date}` : t.label}>{t.label}</Badge>;
}

// ── Split bar ──────────────────────────────────────────────
export function SplitBar({ segments, height = 10, legend, onInk }: { segments: { label?: string; value: number; tone: SegTone }[]; height?: 4 | 8 | 10; legend?: boolean; onInk?: boolean }) {
  const shown = segments.filter((s) => s.value > 0);
  return (
    <div className={onInk ? "on-ink" : undefined} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div className={["splitbar", height !== 10 && `h${height}`, onInk && "on-ink"].filter(Boolean).join(" ")} role="img" aria-label={segments.map((s) => `${s.label ?? s.tone}: ${s.value}`).join(", ")}>
        {shown.map((s, i) => <span key={i} className={`seg-${s.tone}`} style={{ flex: s.value }} />)}
      </div>
      {legend && <div className="legend">{segments.map((s, i) => <span key={i}><i className={`seg-${s.tone}`} />{s.label}</span>)}</div>}
    </div>
  );
}

// ── Sparkline ──────────────────────────────────────────────
export function Sparkline({ points, height = 72, area = true, labels }: { points: number[]; height?: number; area?: boolean; labels?: [string, string, string] }) {
  if (points.length < 2) return null;
  const W = 240, H = 64, min = Math.min(...points), max = Math.max(...points), span = max - min || 1;
  const xy = points.map((p, i) => [(i / (points.length - 1)) * W, H - 6 - ((p - min) / span) * (H - 16)] as const);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <div className="sparkline">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height }} aria-hidden>
        {area && <path className="area" d={`${line} L${W},${H} L0,${H} Z`} />}
        <path className="line" d={line} />
      </svg>
      {labels && <div className="labels"><span>{labels[0]}</span><span>{labels[1]}</span><span>{labels[2]}</span></div>}
    </div>
  );
}

// ── Progress ring ──────────────────────────────────────────
export function ProgressRing({ value, size = 56, tone = "success", label, sub }: { value: number; size?: number; tone?: SegTone; label?: ReactNode; sub?: string }) {
  const v = Math.max(0, Math.min(100, value));
  const c = tone === "muted" ? "var(--color-border-strong)" : `var(--color-${tone})`;
  return (
    <span className="ring" style={{ width: size, height: size, background: `conic-gradient(${c} 0 ${v}%, var(--color-border) ${v}% 100%)` }} role="img" aria-label={`${Math.round(v)}%`}>
      <span className="inner" style={{ fontSize: size > 64 ? 16 : 12 }}>{label ?? `${Math.round(v)}%`}{sub && <small>{sub}</small>}</span>
    </span>
  );
}

// ── Meter / tier progress / quota ─────────────────────────
export function Meter({ value, tone }: { value: number; tone?: "gold" | "platinum" | "silver" | "bronze" }) {
  return <div className={["meter", tone].filter(Boolean).join(" ")}><span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;
}
export function TierProgress({ points, tiers }: { points: number; tiers: { name: string; min: number }[] }) {
  const sorted = [...tiers].sort((a, b) => a.min - b.min);
  const cur = [...sorted].reverse().find((t) => points >= t.min) ?? sorted[0]!;
  const next = sorted.find((t) => t.min > points);
  const pct = next ? ((points - cur.min) / (next.min - cur.min)) * 100 : 100;
  const tone = cur.name.toLowerCase() as "gold" | "platinum" | "silver" | "bronze";
  return (
    <div className="stack-sm">
      <Meter value={pct} tone={tone} />
      <div className="row-between xs muted"><span>{cur.name} · {cur.min}</span>{next ? <span><b style={{ color: "var(--color-text)" }}>{next.min - points}</b> to {next.name} · {next.min}</span> : <span>Top tier</span>}</div>
    </div>
  );
}

// ── Horizontal bar list ───────────────────────────────────
export function HBarList({ rows, max, tone = "primary" }: { rows: { label: ReactNode; value: number; display?: ReactNode }[]; max?: number; tone?: SegTone }) {
  const m = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="hbars">
      {rows.map((r, i) => (
        <div className="hbar" key={i}><span className="small" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.label}</span><div className="track"><span className={`seg-${tone}`} style={{ width: `${(r.value / m) * 100}%` }} /></div><span className="v">{r.display ?? r.value}</span></div>
      ))}
    </div>
  );
}

// ── Stacked vertical bar chart ────────────────────────────
export function BarChart({ categories, series, grouped }: { categories: string[]; series: { key: string; label: string; tone: SegTone; values: number[] }[]; grouped?: boolean }) {
  const totals = categories.map((_, i) => series.reduce((a, s) => a + (s.values[i] ?? 0), 0));
  const max = Math.max(1, ...(grouped ? series.flatMap((s) => s.values) : totals));
  return (
    <div className="barchart">
      <div className="cols">
        {categories.map((c, i) => (
          <div className={grouped ? "col grouped" : "col"} key={c} title={`${c}: ${series.map((s) => `${s.label} ${s.values[i] ?? 0}`).join(", ")}`}>
            {series.map((s) => (s.values[i] ?? 0) > 0 && <span key={s.key} className={`seg-${s.tone}`} style={{ height: `${((s.values[i] ?? 0) / max) * 100}%` }} />)}
          </div>
        ))}
      </div>
      <div className="xl">{categories.map((c) => <span key={c}>{c}</span>)}</div>
      <div className="legend">{series.map((s) => <span key={s.key}><i className={`seg-${s.tone}`} />{s.label}</span>)}</div>
    </div>
  );
}

// ── Hero money card (ink) ─────────────────────────────────
export function HeroMoneyCard({ label, amount, caption, segments, tiles, action }: { label: ReactNode; amount: ReactNode; caption?: ReactNode; segments?: { label: string; value: number; tone: "success" | "warning" | "danger" }[]; tiles?: { label: ReactNode; value: ReactNode; caption?: ReactNode; tone?: "danger"; flag?: ReactNode }[]; action?: ReactNode }) {
  return (
    <section className="hero-ink">
      <div className="row-between" style={{ alignItems: "flex-start" }}>
        <div><div className="small muted" style={{ marginBottom: 8 }}>{label}</div><div className="amount">{amount}</div>{caption && <div className="small muted" style={{ marginTop: 10 }}>{caption}</div>}</div>
        {action}
      </div>
      {segments && <SplitBar segments={segments} legend onInk />}
      {tiles && tiles.length > 0 && (
        <div className="hero-tiles">
          {tiles.map((t, i) => (
            <div key={i} className={["hero-tile", t.tone && `tone-${t.tone}`].filter(Boolean).join(" ")}>
              <div className="row-between small muted"><span>{t.label}</span>{t.flag && <span className="flag">{t.flag}</span>}</div>
              <div className="v">{t.value}</div>
              {t.caption && <div className="xs muted">{t.caption}</div>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ── Stage track + next-action bar (deals) ─────────────────
export function StageTrack({ stages, current, disputed, labels = "all" }: { stages: string[]; current: number; disputed?: boolean; labels?: "all" | "current" }) {
  return (
    <div className={["stage-track", disputed && "disputed"].filter(Boolean).join(" ")} role="list">
      {stages.map((s, i) => (
        <div role="listitem" key={s} className={["st", i < current && "done", i === current && "current"].filter(Boolean).join(" ")} aria-current={i === current ? "step" : undefined}>
          <i />{(labels === "all" || i === current) && <span>{s}</span>}
        </div>
      ))}
    </div>
  );
}
export function NextActionBar({ title, detail, cta }: { title: ReactNode; detail?: ReactNode; cta?: ReactNode }) {
  return <div className="next-action"><div><div style={{ fontWeight: 600 }}>{title}</div>{detail && <div className="d">{detail}</div>}</div>{cta}</div>;
}

// ── Action row (next steps / needs your action) ───────────
export function ActionRow({ avatar, title, subtitle, stage, when, action, href }: { avatar: { name: string; src?: string | null; shape?: "circle" | "rounded" }; title: ReactNode; subtitle?: ReactNode; stage?: { label: ReactNode; tone: Tone }; when?: ReactNode; action?: ReactNode; href?: string }) {
  return (
    <div className="action-row">
      <Avatar name={avatar.name} src={avatar.src} size={40} shape={avatar.shape ?? "rounded"} />
      <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
        <div className="t">{href ? <Link href={href} style={{ color: "inherit" }}>{title}</Link> : title}</div>
        {subtitle && <div className="s">{subtitle}</div>}
      </div>
      <div className="meta">{stage && <Badge tone={stage.tone}>{stage.label}</Badge>}{when && <span>{when}</span>}</div>
      <div>{action}</div>
    </div>
  );
}

// ── Checklist ─────────────────────────────────────────────
export function Checklist({ items, showSegments = true }: { items: { label: ReactNode; detail?: ReactNode; done: boolean; href?: string }[]; showSegments?: boolean }) {
  return (
    <div className="stack">
      {showSegments && <div className="segments" aria-hidden>{items.map((it, i) => <span key={i} className={it.done ? "on" : undefined} />)}</div>}
      <ul className="checklist">
        {items.map((it, i) => (
          <li key={i}>
            <span className={`tick ${it.done ? "done" : "todo"}`} aria-label={it.done ? "Done" : "To do"}>{it.done ? "✓" : ""}</span>
            <div style={{ flex: 1, minWidth: 0 }}><div className="l">{it.href && !it.done ? <Link href={it.href}>{it.label}</Link> : it.label}</div>{it.detail && <div className="d">{it.detail}</div>}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}
