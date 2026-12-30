"use client";

import React from "react";
import { DecisionAction } from "@/types";
import { Verdict, VerdictTone } from "@/components/ui/Verdict";
import { useT } from "@/lib/i18n";

const URGENCY: Record<DecisionAction["urgency"], VerdictTone> = { Urgent: "hold", High: "warn", Medium: "info" };

/** The queue of suggested fixes that a person still has to authorize or override. */
export function DecisionBrief({
  actions,
  role,
  department,
  onReviewAction,
}: {
  actions: DecisionAction[];
  role: string;
  /** Department whose decisions are listed first for this role. */
  department: string;
  onReviewAction: (action: DecisionAction) => void;
}) {
  const t = useT();
  return (
    <section aria-labelledby="decisions-title" className="mt-16">
      <h2 id="decisions-title" className="section-title">
        {t("Decisions to make", "Keputusan yang perlu diambil")}
      </h2>
      <p className="mt-1 text-sm text-ink-2">
        {t(`Shown first for the ${role}: ${department}`, `Yang tampil lebih dulu untuk ${t(role)}: ${t(department)}`)}
      </p>
      {actions.length === 0 ? (
        <p className="mt-6">{t("Nothing needs a decision on this schedule.", "Tidak ada yang perlu diputuskan di jadwal ini.")}</p>
      ) : (
        <ul className="mt-5 border-t-[3px] border-stamp-deep">
          {actions.map((act) => (
            <li key={act.id} className="grid items-center gap-x-10 gap-y-4 border-b border-rule py-6 md:grid-cols-[1fr_auto]">
              <div>
                <h3 className="text-lg font-semibold leading-snug">{act.title}</h3>
                <p className="mt-1.5 max-w-[75ch] text-sm text-ink-2">{act.description}</p>
                <p className="mt-2.5 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                  <Verdict tone={URGENCY[act.urgency]}>{t(act.urgency)}</Verdict>
                  <span>{t(act.department)}</span>
                  <span className="text-ink-2">{t(`${act.confidence}% confidence`, `Keyakinan ${act.confidence}%`)}</span>
                </p>
              </div>
              <button type="button" onClick={() => onReviewAction(act)} className="textlink justify-self-start">
                {act.flagged
                  ? act.status === "overridden"
                    ? t("Overridden, view", "Dibatalkan, lihat")
                    : t("Authorized, view", "Disetujui, lihat")
                  : t("Review and decide", "Tinjau dan putuskan")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
