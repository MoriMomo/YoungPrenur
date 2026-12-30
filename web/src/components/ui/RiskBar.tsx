import { TONE_TEXT, VerdictTone } from "./Verdict";

/** Extruded bar whose length is the delay risk. The number beside it carries the value for screen readers. */
export function RiskBar({ pct, tone, className = "" }: { pct: number; tone: VerdictTone; className?: string }) {
  return (
    <span className={`bar3d ${TONE_TEXT[tone]} ${className}`} aria-hidden="true">
      <i data-risk-fill style={{ width: `${Math.max(1, Math.min(100, pct))}%` }} />
    </span>
  );
}
