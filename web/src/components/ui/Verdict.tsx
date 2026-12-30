import React from "react";

export type VerdictTone = "pass" | "hold" | "warn" | "info" | "neutral";

export const TONE_TEXT: Record<VerdictTone, string> = {
  pass: "text-pass",
  hold: "text-hold",
  warn: "text-warn",
  info: "text-stamp",
  neutral: "text-ink-3",
};

/** A verdict is a word in its colour, never a pill: Hold, Watch, Pass, Complete. */
export function Verdict({
  tone = "neutral",
  children,
  className = "",
}: {
  tone?: VerdictTone;
  children: React.ReactNode;
  className?: string;
}) {
  return <span className={`font-bold md:whitespace-nowrap ${TONE_TEXT[tone]} ${className}`}>{children}</span>;
}
