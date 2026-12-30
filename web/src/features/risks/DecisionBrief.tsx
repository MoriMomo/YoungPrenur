"use client";

import React, { useState } from "react";
import { DecisionAction, KnowledgeDoc } from "@/types";
import { InspectionRow } from "@/components/landing/inspection";
import { actionIdFor, reasonFor, TaskWhy } from "@/features/dashboard/TaskWhy";
import { Button } from "@/components/ui/Button";
import { Cube } from "@/components/ui/Cube";
import { useT } from "@/lib/i18n";

const FIRST = 3;

/** The fixes waiting for a person, three at a time: what is wrong in one sentence, and the reasons only on request. */
export function DecisionBrief({
  actions,
  rows,
  docs,
  onReviewAction,
}: {
  /** Not decided yet, most important first. */
  actions: DecisionAction[];
  rows: InspectionRow[];
  docs: KnowledgeDoc[];
  onReviewAction: (action: DecisionAction) => void;
}) {
  const t = useT();
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const shown = all ? actions : actions.slice(0, FIRST);
  return (
    <section aria-labelledby="decisions-title" className="mt-12">
      <h2 id="decisions-title" className="section-title">
        {actions.length > 0 ? t("Decide these first", "Putuskan ini lebih dulu") : t("Nothing to decide right now", "Tidak ada yang perlu diputuskan sekarang")}
      </h2>
      {actions.length > 0 && (
        <ul className="mt-4 border-t border-rule">
          {shown.map((act, i) => {
            const row = rows.find((r) => actionIdFor(r.code) === act.id);
            return (
              <li key={act.id} className="border-b border-rule py-6">
                <div className="grid items-center gap-x-10 gap-y-4 md:grid-cols-[1fr_auto]">
                  <div>
                    <h3 className="text-xl font-semibold leading-snug">{row ? t(row.task) : act.title}</h3>
                    <p className="mt-1 text-ink-2">{row ? reasonFor(row, t) : act.description}</p>
                    {row && (
                      <button
                        type="button"
                        aria-expanded={open === act.id}
                        aria-controls={`why-${act.id}`}
                        onClick={() => setOpen(open === act.id ? null : act.id)}
                        className="mt-2 inline-flex cursor-pointer items-center gap-3 py-1 text-sm font-semibold text-stamp underline-offset-4 hover:underline"
                      >
                        {t("See why", "Lihat alasannya")}
                        <Cube />
                      </button>
                    )}
                  </div>
                  <Button variant={i === 0 ? "primary" : "secondary"} onClick={() => onReviewAction(act)} className="justify-self-start">
                    {t("Review and decide", "Tinjau dan putuskan")}
                  </Button>
                </div>
                {row && open === act.id && (
                  <div id={`why-${act.id}`} className="animate-open pt-6">
                    <TaskWhy row={row} action={act} docs={docs} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {actions.length > FIRST && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="textlink mt-5">
          {all ? t("Show fewer", "Tampilkan lebih sedikit") : t(`Show all ${actions.length} decisions`, `Tampilkan semua ${actions.length} keputusan`)}
        </button>
      )}
    </section>
  );
}
