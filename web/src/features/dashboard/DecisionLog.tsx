"use client";

import React from "react";
import Link from "next/link";
import { AuditLogEntry } from "@/types";
import { Scene3D } from "@/components/three/Scene3D";
import { Verdict } from "@/components/ui/Verdict";
import { useT } from "@/lib/i18n";

/** Every authorize or override, newest first, with who made it and why. */
export function DecisionLog({ entries }: { entries: AuditLogEntry[] }) {
  const t = useT();
  return (
    <section id="decision-log" aria-labelledby="decision-log-title" className="mt-16 scroll-mt-28">
      <div className="flex flex-wrap items-center gap-x-9 gap-y-2">
        <Scene3D name="ledger" introKey={entries.length} params={{ n: entries.length }} className="h-[150px] !w-[210px] shrink-0" />
        <div className="min-w-0 flex-1 basis-[320px]">
          <h2 id="decision-log-title" className="section-title">
            {t("Decision log", "Log keputusan")}
          </h2>
          <p className="mt-1.5 max-w-[62ch] text-sm text-ink-2">
            {t(
              "Every approval or override is kept with the reviewer's role, the SOP it cites, the note and the time (ISO 9001 clause 7.5, AS9100D).",
              "Setiap persetujuan atau pembatalan dicatat beserta peran peninjau, SOP yang dikutip, catatan, dan waktunya (ISO 9001 klausul 7.5, AS9100D)."
            )}
          </p>
          <p className="mt-2 font-semibold">{t(`${entries.length} recorded`, `${entries.length} tercatat`)}</p>
        </div>
      </div>

      {entries.length === 0 ? (
        <p className="mt-6">{t("No decisions yet for this schedule.", "Belum ada keputusan untuk jadwal ini.")}</p>
      ) : (
        <div className="mt-6 max-h-[560px] overflow-y-auto">
          {entries.map((entry) => (
            <article key={entry.id} className="grid animate-open gap-x-7 gap-y-1 border-t border-rule py-5 sm:grid-cols-[190px_1fr]">
              <p className="text-sm text-ink-2">{entry.timestamp}</p>
              <div>
                <h3 className="text-lg font-semibold leading-snug">
                  <Verdict tone={entry.decision === "AUTHORIZED" ? "pass" : "warn"}>
                    {entry.decision === "AUTHORIZED" ? t("Authorized", "Disetujui") : t("Overridden", "Dibatalkan")}
                  </Verdict>{" "}
                  {entry.actionTitle}
                </h3>
                {entry.notes && <p className="mt-1 text-sm">{entry.notes}</p>}
                <p className="mt-1.5 text-sm text-ink-2">
                  {t(entry.reviewerRole)}
                  {", "}
                  {entry.sopRef ? (
                    <Link href={`/dashboard/knowledge?doc=${encodeURIComponent(entry.sopRef)}`} className="textlink">
                      {entry.sopRef}
                    </Link>
                  ) : (
                    t("no SOP linked", "belum ada SOP terkait")
                  )}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
