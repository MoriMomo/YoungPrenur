"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { DecisionAction, KnowledgeDoc, WbsTask } from "@/types";
import { actionIdFor, reasonFor, TaskWhy } from "./TaskWhy";
import { InspectionRow, rowFromTask, rowsForScene, toSceneTask, verdictFor } from "@/components/landing/inspection";
import { Scene3D, useScene } from "@/components/three/Scene3D";
import { RiskBar } from "@/components/ui/RiskBar";
import { Verdict } from "@/components/ui/Verdict";
import { useT } from "@/lib/i18n";

gsap.registerPlugin(useGSAP);

/** Every task, riskiest first; the notch on each bar is where the model starts to warn. */
function AllTasks({ rows, tasks, cutoff, onSelect }: { rows: InspectionRow[]; tasks: WbsTask[]; cutoff: number; onSelect: (code: string) => void }) {
  const t = useT();
  const table = useRef<HTMLTableElement>(null);
  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      gsap.from("[data-risk-fill]", { scaleX: 0, duration: 0.6, stagger: 0.04, ease: "power3.out", clearProps: "transform" });
    },
    { scope: table }
  );
  const owner = new Map(tasks.map((task) => [task.code, task.owner]));
  const d = t("d", "h");
  return (
    <>
      <table ref={table} className="plain mt-7">
        <thead>
          <tr>
            <th scope="col">WBS</th>
            <th scope="col">{t("Task", "Tugas")}</th>
            <th scope="col">{t("Work station", "Stasiun kerja")}</th>
            <th scope="col">{t("Forecast / plan", "Prakiraan / rencana")}</th>
            <th scope="col">{t("Delay risk", "Risiko terlambat")}</th>
            <th scope="col">{t("Verdict", "Putusan")}</th>
          </tr>
        </thead>
        <tbody>
          {[...rows]
            .sort((a, b) => (b.risk ?? -1) - (a.risk ?? -1))
            .map((r) => (
              <tr key={r.code}>
                <td className="tabular whitespace-nowrap font-bold text-stamp-deep">{r.code}</td>
                <td data-wide>
                  <button type="button" onClick={() => onSelect(r.code)} className="cursor-pointer text-left font-semibold underline-offset-4 hover:underline">
                    {t(r.task)}
                  </button>
                </td>
                <td data-label={t("Work station", "Stasiun kerja")}>
                  {r.workCenter ? t(r.workCenter) : t("Unassigned", "Belum ditugaskan")}
                  {owner.get(r.code) && <span className="block text-xs text-ink-2">{t(owner.get(r.code)!)}</span>}
                </td>
                <td data-label={t("Forecast / plan", "Prakiraan / rencana")} className="tabular whitespace-nowrap">
                  <b className={r.forecast > r.planned ? "text-hold" : ""}>
                    {r.forecast} {d}
                  </b>{" "}
                  / {r.planned} {d}
                </td>
                <td data-label={t("Delay risk", "Risiko terlambat")} className="md:w-[21%]">
                  {r.risk === null ? (
                    <span className="text-ink-2">{t("Finished", "Selesai")}</span>
                  ) : (
                    <span className="flex items-center gap-3">
                      <span className="relative flex-1">
                        <RiskBar pct={r.risk * 100} tone={verdictFor(r).tone} />
                        <span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${cutoff * 100}%` }} aria-hidden="true" />
                      </span>
                      <b className="tabular">{Math.round(r.risk * 100)}%</b>
                    </span>
                  )}
                </td>
                <td data-label={t("Verdict", "Putusan")}>
                  <Verdict tone={verdictFor(r).tone}>{t(verdictFor(r).label)}</Verdict>
                </td>
              </tr>
            ))}
        </tbody>
      </table>
      <p className="mt-4 text-sm text-ink-2">
        {t(
          `The line on each bar marks ${Math.round(cutoff * 100)}%, where the model starts to flag a task.`,
          `Garis pada tiap batang menandai ${Math.round(cutoff * 100)}%, batas model mulai menandai tugas.`
        )}
      </p>
    </>
  );
}

/** The schedule as a 3D timeline of its riskiest tasks, or as a table of every task. Selecting a task explains it below. */
export function CriticalPath({
  tasks,
  actions,
  docs,
  cutoff,
  revision,
}: {
  tasks: WbsTask[];
  actions: DecisionAction[];
  docs: KnowledgeDoc[];
  /** Risk at which the model starts to flag a task, from its model card. */
  cutoff: number;
  /** Changes with every uploaded schedule, so the bars fill in again. */
  revision: number;
}) {
  const t = useT();
  const board = useScene();
  const [view, setView] = useState<"timeline" | "table">("timeline");
  const [picked, setPicked] = useState<string | null>(null);

  const rows = tasks.map(rowFromTask);
  const shown = rowsForScene(rows, 8);
  const row = rows.find((r) => r.code === picked);
  const at = shown.findIndex((r) => r.code === picked);
  useEffect(() => {
    board.select(...(at >= 0 ? [at] : []));
  }, [board, at]);

  const tabs = [
    { id: "timeline" as const, label: t("Timeline", "Linimasa") },
    { id: "table" as const, label: t(`All tasks (${rows.length})`, `Semua tugas (${rows.length})`) },
  ];

  return (
    <section aria-labelledby="schedule-title" className="mt-16">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <h2 id="schedule-title" className="section-title">
          {t("Where the delay is", "Di mana keterlambatannya")}
        </h2>
        <div role="tablist" aria-label={t("Schedule view", "Tampilan jadwal")} className="flex gap-7">
          {tabs.map((tab) => (
            <button key={tab.id} type="button" role="tab" id={`cp-tab-${tab.id}`} aria-selected={view === tab.id} aria-controls="cp-panel" onClick={() => setView(tab.id)} className="tab">
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div role="tabpanel" id="cp-panel" aria-labelledby={`cp-tab-${view}`}>
        {view === "table" ? (
          <AllTasks
            rows={rows}
            tasks={tasks}
            cutoff={cutoff}
            onSelect={(code) => {
              setPicked(code);
              setView("timeline");
            }}
          />
        ) : (
          <>
            <Scene3D
              name="gantt"
              control={board}
              introKey={revision}
              params={{ tasks: shown.map((r, i) => toSceneTask(r, i, t)), day: t("d", "h") }}
              onPick={(i) => setPicked(shown[Number(i)].code)}
              className="mt-5 h-[300px] overflow-hidden rounded-xl bg-sheet-sunk sm:h-[clamp(360px,28vw,420px)]"
            />
            <p className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
              <Verdict tone="hold">{t("Likely late", "Kemungkinan terlambat")}</Verdict>
              <Verdict tone="warn">{t("Watch", "Pantau")}</Verdict>
              <Verdict tone="pass">{t("On time", "Tepat waktu")}</Verdict>
              <span className="text-ink-2">{t("Dashed outline is the plan", "Garis putus-putus adalah rencana")}</span>
              {shown.length < rows.length && (
                <span className="text-ink-2">{t(`${shown.length} riskiest of ${rows.length} tasks`, `${shown.length} tugas paling berisiko dari ${rows.length}`)}</span>
              )}
            </p>

            {row ? (
              <article key={row.code} className="mt-8 animate-open border-t border-rule pt-6">
                <h3 className="text-xl font-semibold leading-snug">{t(row.task)}</h3>
                <p className="mb-6 mt-1 text-ink-2">{reasonFor(row, t)}</p>
                <TaskWhy row={row} action={actions.find((a) => a.id === actionIdFor(row.code))} docs={docs} />
              </article>
            ) : (
              <p className="mt-2 text-sm text-ink-2">{t("Select a bar to see the reason.", "Pilih batang untuk melihat alasannya.")}</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
