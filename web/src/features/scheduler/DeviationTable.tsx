"use client";

import React from "react";
import { WbsTask } from "@/types";
import { rowFromTask, verdictFor } from "@/components/landing/inspection";
import { Verdict } from "@/components/ui/Verdict";
import { useT } from "@/lib/i18n";

/** Every task of the schedule in working order, with its slack and how far the forecast is off the plan. */
export function DeviationTable({ tasks, selected, onSelect }: { tasks: WbsTask[]; selected: string | null; onSelect: (code: string) => void }) {
  const t = useT();
  const label = {
    start: t("Starts (day)", "Mulai (hari)"),
    plan: t("Plan (days)", "Rencana (hari)"),
    forecast: t("Forecast (days)", "Prakiraan (hari)"),
    float: "Float",
    verdict: t("Verdict", "Putusan"),
  };
  return (
    <table className="plain tabular mt-7">
      <thead>
        <tr>
          <th scope="col">WBS</th>
          <th scope="col">{t("Task", "Tugas")}</th>
          <th scope="col">{label.start}</th>
          <th scope="col">{label.plan}</th>
          <th scope="col">{label.forecast}</th>
          <th scope="col">{label.float}</th>
          <th scope="col">{label.verdict}</th>
        </tr>
      </thead>
      <tbody>
        {tasks.map((task) => {
          const row = rowFromTask(task);
          const v = verdictFor(row);
          const off = Math.round((task.actualDays - task.plannedDays) * 10) / 10;
          return (
            <tr key={task.code} data-picked={selected === task.code}>
              <td className="whitespace-nowrap font-bold text-stamp-deep">{task.code}</td>
              <td data-wide>
                <button type="button" aria-pressed={selected === task.code} onClick={() => onSelect(task.code)} className="cursor-pointer text-left font-semibold underline-offset-4 hover:underline">
                  {t(task.task)}
                </button>
                <span className="block text-xs text-ink-2">{t(task.status)}</span>
              </td>
              <td data-label={label.start}>{task.startDay}</td>
              <td data-label={label.plan}>{task.plannedDays}</td>
              <td data-label={label.forecast}>
                {task.actualDays}
                {off !== 0 && <b className={off > 0 ? "text-hold" : "text-pass"}> ({off > 0 ? `+${off}` : off})</b>}
              </td>
              <td data-label={label.float}>
                {task.floatDays}
                {task.critical && <span className="block text-xs text-ink-2">{t("critical path", "jalur kritis")}</span>}
              </td>
              <td data-label={label.verdict}>
                <Verdict tone={v.tone}>
                  {t(v.label)}
                  {row.risk !== null && ` ${Math.round(row.risk * 100)}%`}
                </Verdict>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
