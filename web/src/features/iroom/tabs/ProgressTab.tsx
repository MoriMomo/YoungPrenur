"use client";

import React from "react";
import { ProjectProgressItem } from "@/types";
import { cellFor } from "@/components/three/types";
import { RiskBar } from "@/components/ui/RiskBar";
import { Verdict, VerdictTone } from "@/components/ui/Verdict";
import { useT } from "@/lib/i18n";
import { RecordName } from "../IRoomTable";
import { station, StreamProps, StreamView } from "../StreamView";

const TONE: Record<ProjectProgressItem["status"], VerdictTone> = { "Critical Risk": "hold", Delayed: "warn", "On Schedule": "pass" };

export function ProgressTab({ rows, search, onAsk }: StreamProps<ProjectProgressItem>) {
  const t = useT();
  const behind = (p: ProjectProgressItem) =>
    p.delayVarianceDays > 0 ? t(`${p.delayVarianceDays} ${p.delayVarianceDays === 1 ? "day" : "days"} behind`, `mundur ${p.delayVarianceDays} hari`) : t("on time", "tepat waktu");
  return (
    <StreamView
      rows={rows}
      matches={(p) => `${p.name} ${p.customer} ${p.projectCode}`.toLowerCase().includes(search)}
      tone={(p) => TONE[p.status]}
      scene={(shown) => ({
        name: "line",
        params: { tasks: shown.map((p, i) => station(p.projectCode, TONE[p.status], t(`${p.progressPercent}% done`, `${p.progressPercent}% selesai`), cellFor(p.currentMilestone, i))) },
      })}
      sceneClass={`${rows.length > 3 ? "h-[440px]" : "h-[330px]"} sm:h-[330px]`}
      columns={[
        { label: t("Project", "Proyek"), cell: (p) => <RecordName title={p.name} sub={`${p.projectCode}, ${p.customer}`} /> },
        { label: t("Now at", "Tahap saat ini"), cell: (p) => p.currentMilestone },
        {
          label: t("Progress", "Progres"),
          cell: (p) => (
            <span className="flex items-center gap-3">
              <span className="w-24 shrink-0">
                <RiskBar pct={p.progressPercent} tone="info" />
              </span>
              {p.progressPercent}%
            </span>
          ),
        },
        { label: t("Schedule", "Jadwal"), cell: behind },
        { label: "Status", cell: (p) => <Verdict tone={TONE[p.status]}>{t(p.status)}</Verdict> },
      ]}
      lead={(p) => ({
        name: `${p.projectCode}, ${p.name}`,
        text: t(
          `${p.progressPercent}% done and ${behind(p)}, now at ${p.currentMilestone}.`,
          `Selesai ${p.progressPercent}% dan ${behind(p)}, kini di tahap ${p.currentMilestone}.`
        ),
        note: t(`${p.customer}, due ${p.targetCompletion}`, `${p.customer}, target ${p.targetCompletion}`),
      })}
      action={t("Audit WBS", "Audit WBS")}
      onAction={(p) => onAsk(p.name, `Milestone ${p.currentMilestone}, slippage +${p.delayVarianceDays}d, customer ${p.customer}`)}
    />
  );
}
