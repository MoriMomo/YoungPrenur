"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { DecisionAction, KnowledgeDoc, WbsTask } from "@/types";
import { InspectionDetail, SopQuote } from "@/components/landing/InspectionDetail";
import { InspectionRow, rowFromTask, rowsForScene, toSceneTask, verdictFor } from "@/components/landing/inspection";
import { Scene3D, useScene } from "@/components/three/Scene3D";
import { Button } from "@/components/ui/Button";
import { RiskBar } from "@/components/ui/RiskBar";
import { Verdict } from "@/components/ui/Verdict";
import { useT } from "@/lib/i18n";

gsap.registerPlugin(useGSAP);

/** Same id the backend gives the decision for a task. */
export const actionIdFor = (code: string) => `act-${code.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

/** The clause of the cited SOP that shares the most words with the task. */
function quoteFor(row: InspectionRow, action: DecisionAction | undefined, docs: KnowledgeDoc[]): SopQuote | undefined {
  const doc = docs.find((d) => d.code === action?.sourceDoc);
  if (!doc) return undefined;
  const words = new Set(`${row.task} ${row.workCenter ?? ""}`.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []);
  const shared = (text: string) => [...words].filter((w) => text.toLowerCase().includes(w)).length;
  const [best] = [...doc.sections].sort((a, b) => shared(b.content) - shared(a.content));
  return { code: doc.code, clause: best?.clause, text: best?.content };
}

function RiskVerdict({ row }: { row: InspectionRow }) {
  const t = useT();
  const v = verdictFor(row);
  return (
    <Verdict tone={v.tone}>
      {t(v.label)}
      {row.risk !== null && ` ${Math.round(row.risk * 100)}%`}
    </Verdict>
  );
}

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

/** The uploaded schedule as a 3D timeline with one task explained below it, or as a table of every task. */
export function CriticalPath({
  tasks,
  actions,
  docs,
  cutoff,
  revision,
  onReview,
}: {
  tasks: WbsTask[];
  actions: DecisionAction[];
  docs: KnowledgeDoc[];
  /** Risk at which the model starts to flag a task, from its model card. */
  cutoff: number;
  /** Changes with every uploaded schedule, so the bars fill in again. */
  revision: number;
  onReview: (action: DecisionAction) => void;
}) {
  const t = useT();
  const board = useScene();
  const [view, setView] = useState<"timeline" | "table">("timeline");
  const [picked, setPicked] = useState<string | null>(null);

  const rows = tasks.map(rowFromTask);
  const shown = rowsForScene(rows, 12);
  const row = rows.find((r) => r.code === picked) ?? rowsForScene(rows, 1)[0];
  const at = shown.findIndex((r) => r.code === row.code);
  useEffect(() => {
    board.select(...(at >= 0 ? [at] : []));
  }, [board, at]);

  const action = actions.find((a) => a.id === actionIdFor(row.code));
  const tabs = [
    { id: "timeline" as const, label: t("Timeline", "Linimasa") },
    { id: "table" as const, label: t(`All tasks (${rows.length})`, `Semua tugas (${rows.length})`) },
  ];

  return (
    <section aria-labelledby="critical-path-title" className="mt-14">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div>
          <h2 id="critical-path-title" className="section-title">
            {t("Critical path and delay risk", "Jalur kritis dan risiko terlambat")}
          </h2>
          <p className="mt-1 text-sm text-ink-2">
            {t("Dashed outline: plan. Solid bar: forecast, coloured by verdict.", "Garis putus-putus: rencana. Batang solid: prakiraan, diwarnai sesuai putusan.")}
          </p>
        </div>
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
              className="mt-5 h-[300px] overflow-hidden rounded-xl bg-sheet-sunk sm:h-[clamp(380px,30vw,440px)]"
            />
            <div role="group" aria-label={t("Select a task", "Pilih tugas")} className="mt-6 flex flex-wrap gap-3">
              {shown.map((r) => (
                <button key={r.code} type="button" aria-pressed={r.code === row.code} onClick={() => setPicked(r.code)} className="chip tabular !px-3.5 text-sm">
                  {r.code} <RiskVerdict row={r} />
                </button>
              ))}
            </div>

            <article key={row.code} className="mt-9 animate-open">
              <div className="mb-7 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b-[3px] border-stamp-deep pb-3 text-xl">
                <h3 className="font-bold">
                  {row.code} {t(row.task)}
                </h3>
                <RiskVerdict row={row} />
              </div>
              <InspectionDetail row={row} sop={quoteFor(row, action, docs)}>
                {action && (
                  <div className="mt-6">
                    {action.flagged ? (
                      <p className="text-lg font-semibold">
                        {action.status === "overridden" ? t("Overridden.", "Dibatalkan.") : t("Authorized.", "Disetujui.")}{" "}
                        <a href="#decision-log" className="textlink">
                          {t("See the decision log", "Lihat log keputusan")}
                        </a>
                      </p>
                    ) : (
                      <Button onClick={() => onReview(action)}>{t("Review and decide", "Tinjau dan putuskan")}</Button>
                    )}
                    <p className="mt-4 text-sm text-ink-2">
                      {t("Owner:", "Pemilik:")} <b className="font-semibold text-ink">{t(action.owner)}</b>
                      <br />
                      {t("Due:", "Batas waktu:")} <b className="font-semibold text-ink">{t(action.due)}</b>
                    </p>
                  </div>
                )}
              </InspectionDetail>
            </article>
          </>
        )}
      </div>
    </section>
  );
}
