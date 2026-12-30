"use client";

import React, { useState, useEffect } from "react";
import { readStoredUserSchedule, useDashboard, writeStoredUserSchedule } from "@/features/workspace/dashboard-context";
import { ScheduleUploader } from "@/features/scheduler/ScheduleUploader";
import { GanttTimeline } from "@/features/scheduler/GanttTimeline";
import { DeviationTable } from "@/features/scheduler/DeviationTable";
import { ModelCardStrip } from "@/features/risks/ModelCardStrip";
import { rowFromTask, rowsForScene, toSceneTask, verdictFor } from "@/components/landing/inspection";
import { Scene3D, useScene } from "@/components/three/Scene3D";
import { CountUp } from "@/components/ui/CountUp";
import { DEFAULT_MODEL_CARD, fetchDecisionActions, fetchDelayRiskPrediction, fetchMlModelCard, MlModelCard } from "@/lib/api";
import { DelayRiskPrediction, WbsTask, RiskDriver } from "@/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { useT } from "@/lib/i18n";

export default function SchedulerPage() {
  const { userId, showToast, setActions, askCopilotWithPrompt } = useDashboard();
  const tr = useT();
  const [tasks, setTasks] = useState<WbsTask[]>([]);
  const [projectName, setProjectName] = useState<string | null>(null);
  const [activeFilename, setActiveFilename] = useState<string | null>(null);
  const [extractionMethod, setExtractionMethod] = useState<string | null>(null);
  const [documentSummary, setDocumentSummary] = useState<string | null>(null);
  const [overallRisk, setOverallRisk] = useState<number | null>(null);
  const [slippageDays, setSlippageDays] = useState<number | null>(null);
  const [methodology, setMethodology] = useState<string | null>(null);
  const [p80Days, setP80Days] = useState<number | null>(null);
  const [drivers, setDrivers] = useState<RiskDriver[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  /** Counts loaded schedules, so the 3D views build up again for each new one. */
  const [revision, setRevision] = useState(0);
  const [modelCard, setModelCard] = useState<MlModelCard>(DEFAULT_MODEL_CARD);

  const applyPrediction = (pred: DelayRiskPrediction) => {
    setProjectName(pred.project_name || null);
    setActiveFilename(pred.filename || null);
    setExtractionMethod(pred.extraction_method || null);
    setDocumentSummary(pred.document_summary ?? null);
    setTasks(pred.tasks || []);
    setOverallRisk(pred.overall_delay_probability);
    setSlippageDays(pred.estimated_project_slippage_days);
    setP80Days(pred.p80_slippage_days ?? null);
    setMethodology(pred.methodology);
    setDrivers(pred.risk_drivers || []);
    setPicked(null);
    setRevision((n) => n + 1);
  };

  useEffect(() => {
    let active = true;
    fetchDelayRiskPrediction().then((pred) => {
      if (!active) return;
      const resolved = pred && pred.tasks.length > 0 ? pred : readStoredUserSchedule(userId);
      if (resolved) {
        applyPrediction(resolved);
        if (pred && pred.tasks.length > 0) writeStoredUserSchedule(pred, userId);
      } else {
        setTasks([]);
        setProjectName(null);
        setActiveFilename(null);
        setExtractionMethod(null);
        setDocumentSummary(null);
        setOverallRisk(null);
        setSlippageDays(null);
        setMethodology(null);
        setDrivers([]);
      }
    });
    fetchMlModelCard().then((card) => {
      if (active) setModelCard(card);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const handleUploadComplete = async (data: {
    tasks?: WbsTask[];
    source?: string;
    filename?: string;
    extraction_method?: string;
    document_summary?: string | null;
  }) => {
    if (data?.source === "backend") {
      // Backend scored the uploaded schedule; pull the updated analysis and computed decisions.
      const [pred, freshActions] = await Promise.all([fetchDelayRiskPrediction(), fetchDecisionActions()]);
      if (pred) {
        const mergedPred = {
          ...pred,
          filename: pred.filename || data.filename,
          extraction_method: pred.extraction_method || data.extraction_method,
          document_summary: pred.document_summary ?? data.document_summary ?? null,
        };
        applyPrediction(mergedPred);
        writeStoredUserSchedule(mergedPred, userId);
      }
      if (freshActions && freshActions.length > 0) {
        setActions(freshActions);
      }
      return;
    }
    if (data?.tasks && data.tasks.length > 0) {
      const cleanName = data.filename ? data.filename.replace(/\.(csv|xlsx|xlsm|xls|xer|xml|pdf|docx|doc)$/i, "").replace(/_/g, " ") : "Uploaded schedule";
      const totalSlip = data.tasks.reduce((acc, t) => acc + Math.max(0, t.actualDays - t.plannedDays), 0);
      const avgRisk = Math.round((data.tasks.reduce((acc, t) => acc + t.delayRisk, 0) / data.tasks.length) * 1000) / 10;
      const localPred: DelayRiskPrediction = {
        source: "upload",
        filename: data.filename,
        extraction_method: data.extraction_method || "table",
        document_summary: data.document_summary ?? null,
        project_name: cleanName,
        overall_delay_probability: avgRisk,
        critical_path_tasks_count: data.tasks.filter((t) => t.critical).length,
        high_risk_tasks_count: data.tasks.filter((t) => verdictFor(rowFromTask(t)).tone === "hold").length,
        estimated_project_slippage_days: Math.round(totalSlip * 10) / 10,
        risk_drivers: [],
        tasks: data.tasks,
        methodology: "Local CSV parse (backend offline — connect MDIP service for CPM + XGBoost scoring)",
      };
      applyPrediction(localPred);
      writeStoredUserSchedule(localPred, userId);
    }
  };

  const path = useScene();
  const drums = rowsForScene(tasks.map(rowFromTask), 8);
  const at = drums.findIndex((r) => r.code === picked);
  useEffect(() => {
    path.select(...(at >= 0 ? [at] : []));
  }, [path, at]);
  // A schedule parsed in the browser has no simulation behind it.
  const simulated = /monte carlo/i.test(methodology ?? "");

  return (
    <>
      <PageHeader
        title={tr("Critical path scheduler", "Penjadwal jalur kritis")}
        description={tr(
          "MDIP reads your schedule, works out when each task can start and how much it can slip, then passes a late task's delay on to the tasks that depend on it.",
          "MDIP membaca jadwal Anda, menghitung kapan tiap tugas bisa mulai dan seberapa jauh boleh mundur, lalu meneruskan keterlambatan ke tugas yang bergantung padanya."
        )}
      />

      <div className="mt-8">
        <ScheduleUploader
          activeFilename={activeFilename}
          activeTaskCount={tasks.length}
          activeExtractionMethod={extractionMethod}
          activeDocumentSummary={documentSummary}
          onUploadComplete={handleUploadComplete}
          onAskCopilot={askCopilotWithPrompt}
          onToast={showToast}
        />
      </div>

      {tasks.length > 0 && (
        <>
          <section aria-labelledby="path-title" className="mt-14">
            <h2 id="path-title" className="section-title">
              {projectName || tr("Critical path", "Jalur kritis")}
            </h2>
            <p className="mt-1 text-sm text-ink-2">
              {tr("A taller drum is a longer task; its colour is the verdict.", "Tabung lebih tinggi berarti tugas lebih lama; warnanya adalah putusan.")}
              {drums.length < tasks.length &&
                ` ${tr(`Showing the ${drums.length} riskiest of ${tasks.length}.`, `Menampilkan ${drums.length} yang paling berisiko dari ${tasks.length}.`)}`}
            </p>
            <Scene3D
              name="cpm"
              control={path}
              introKey={revision}
              params={{ tasks: drums.map((r, i) => toSceneTask(r, i, tr)), days: tr("days", "hari") }}
              onPick={(i) => setPicked(drums[Number(i)].code)}
              className="mt-5 h-[280px] overflow-hidden rounded-xl bg-sheet-sunk sm:h-[390px]"
            />
            <DeviationTable tasks={tasks} selected={picked} onSelect={(code) => setPicked(code === picked ? null : code)} />
          </section>

          <section aria-labelledby="monte-carlo-title" className="mt-16">
            <h2 id="monte-carlo-title" className="section-title">
              {tr("Monte Carlo simulation", "Simulasi Monte Carlo")}
            </h2>
            <p className="mt-2 max-w-[70ch] text-ink-2">
              {simulated
                ? tr(
                    "2,000 simulated runs turn task risk into project risk. The due date is the plan plus a 15% buffer.",
                    "2.000 simulasi mengubah risiko tugas menjadi risiko proyek. Tenggat adalah rencana ditambah cadangan 15%."
                  )
                : tr(
                    "Not simulated: this file was read in the browser because the MDIP service was offline. The figures are simple sums from the file.",
                    "Belum disimulasikan: file ini dibaca di peramban karena layanan MDIP sedang offline. Angkanya hanya penjumlahan dari file."
                  )}
            </p>
            <div className="mt-6 grid gap-x-10 gap-y-7 sm:grid-cols-3">
              {[
                {
                  value: slippageDays ?? 0,
                  format: (n: number) => `+${n.toFixed(1)}`,
                  label: simulated
                    ? tr("days late, typical run (P50)", "hari mundur, hasil tengah (P50)")
                    : tr("days over plan in total", "hari melebihi rencana"),
                },
                ...(p80Days === null
                  ? []
                  : [
                      {
                        value: p80Days,
                        format: (n: number) => `+${n.toFixed(1)}`,
                        label: tr("days late or less in 8 of 10 runs (P80)", "hari mundur atau kurang di 8 dari 10 simulasi (P80)"),
                      },
                    ]),
                {
                  value: overallRisk ?? 0,
                  format: (n: number) => `${n.toFixed(1)}%`,
                  label: simulated ? tr("chance of missing the due date", "peluang melewati tenggat") : tr("average task risk", "rata-rata risiko tugas"),
                },
              ].map((f, i) => (
                <p key={i} className="border-t-4 border-rule pt-3">
                  <b className="block whitespace-nowrap text-[44px] leading-tight">
                    <CountUp value={f.value} format={f.format} />
                  </b>
                  <span className="block max-w-[26ch] text-sm text-ink-2">{f.label}</span>
                </p>
              ))}
            </div>

            <h3 className="mt-9 text-lg font-semibold text-stamp-deep">{tr("What drives the risk", "Pemicu risiko")}</h3>
            {drivers.length > 0 ? (
              <ul className="mt-3 border-t border-rule">
                {drivers.map((drv, idx) => (
                  <li key={idx} className="grid gap-x-8 gap-y-0.5 border-b border-rule py-3.5 md:grid-cols-[minmax(0,2fr)_110px_minmax(0,3fr)]">
                    <span className="font-semibold">{tr(drv.factor)}</span>
                    <span className="tabular font-semibold text-stamp">{drv.weight}</span>
                    <span className="text-sm text-ink-2">{drv.impact}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-ink-2">{tr("Shown once the MDIP service has scored the schedule.", "Muncul setelah layanan MDIP menilai jadwal.")}</p>
            )}
          </section>

          <GanttTimeline key={revision} tasks={tasks} baseRisk={overallRisk ?? 0} baseSlipDays={slippageDays ?? 0} />
        </>
      )}

      <section aria-labelledby="model-title" className="@container mt-16 border-t-2 border-rule pt-10">
        <h2 id="model-title" className="section-title">
          {tr("How far to trust the model", "Seberapa jauh model bisa dipercaya")}
        </h2>
        <p className="mb-8 mt-2 max-w-[75ch] text-ink-2">
          {tr(
            `Trained on ${modelCard.n_real_tasks.toLocaleString("en-US")} real tasks from DSLIB projects and 4TU CNC orders, mixed with ${(modelCard.n_tasks - modelCard.n_real_tasks).toLocaleString("en-US")} synthetic ones.`,
            `Dilatih dengan ${modelCard.n_real_tasks.toLocaleString("id-ID")} tugas nyata dari proyek DSLIB dan order CNC 4TU, dicampur ${(modelCard.n_tasks - modelCard.n_real_tasks).toLocaleString("id-ID")} tugas sintetis.`
          )}{" "}
          {methodology && `${tr("Method:", "Metode:")} ${methodology}.`}
        </p>
        <ModelCardStrip card={modelCard} />
      </section>
    </>
  );
}
