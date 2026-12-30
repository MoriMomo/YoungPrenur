"use client";

import React, { useEffect, useState } from "react";
import {
  readStoredUserSchedule,
  useDashboard,
  writeStoredUserSchedule,
} from "@/features/workspace/dashboard-context";
import { KpiCards } from "@/features/risks/KpiCards";
import { ModelCardStrip } from "@/features/risks/ModelCardStrip";
import { DecisionBrief } from "@/features/risks/DecisionBrief";
import { actionIdFor, CriticalPath } from "@/features/dashboard/CriticalPath";
import { DecisionLog } from "@/features/dashboard/DecisionLog";
import { StartHere } from "@/features/dashboard/StartHere";
import { ScheduleUploader } from "@/features/scheduler/ScheduleUploader";
import { rowFromTask, verdictFor } from "@/components/landing/inspection";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button, LinkButton } from "@/components/ui/Button";
import { Cube } from "@/components/ui/Cube";
import { ROLE_PRESETS } from "@/lib/mock-data";
import {
  DEFAULT_MODEL_CARD,
  downloadOperationalExport,
  fetchDecisionActions,
  fetchDelayRiskPrediction,
  fetchMlModelCard,
  MlModelCard,
  scoreSopDocument,
} from "@/lib/api";
import { DecisionAction, DelayRiskPrediction, KnowledgeDoc, WbsTask } from "@/types";
import { useT } from "@/lib/i18n";

const verdictOf = (task: WbsTask) => verdictFor(rowFromTask(task)).tone;

function matchSopForTask(task: WbsTask, priorityDepartment: string, docs: KnowledgeDoc[]): string {
  if (docs.length === 0) return "";
  const query = `${task.code} ${task.task} ${task.workCenter || ""} ${priorityDepartment}`.toLowerCase();
  const qTokens = new Set(query.match(/[a-z0-9-]{2,}/g) || []);
  let bestScore = -1;
  let bestCode = docs[0].code;
  for (const doc of docs) {
    const score = scoreSopDocument(doc, query, qTokens);
    if (score > bestScore) {
      bestScore = score;
      bestCode = doc.code;
    }
  }
  return bestCode;
}

function actionsFromTasks(
  tasks: WbsTask[],
  priorityDepartment: string,
  knowledgeDocs: KnowledgeDoc[] = []
): DecisionAction[] {
  return [...tasks]
    .filter((t) => ["hold", "warn"].includes(verdictOf(t)) || (t.varianceDays ?? 0) > 0 || t.actualDays > t.plannedDays)
    .sort((a, b) => b.delayRisk - a.delayRisk)
    .slice(0, 6)
    .map((t) => {
      const pct = Math.round(t.delayRisk * 100);
      const variance = t.varianceDays ?? Math.max(0, t.actualDays - t.plannedDays);
      const urgency: DecisionAction["urgency"] =
        t.riskLevel === "HIGH" || pct >= 65 ? "Urgent" : pct >= 40 ? "High" : "Medium";
      return {
        id: actionIdFor(t.code),
        title: `Mitigate ${t.code}: ${t.task}`,
        urgency,
        department: priorityDepartment,
        confidence: Math.max(55, Math.min(98, pct)),
        description: `Uploaded task (${t.workCenter || "Unassigned cell"}) scores ${pct}% delay risk (+${variance}d variance). ${t.drivers?.[0] || "Monitor schedule float."}`,
        impact: `Protects ${t.critical ? "critical path" : "WBS float"} (${t.plannedDays}d planned vs ${t.actualDays}d forecast).`,
        owner: t.owner || priorityDepartment,
        due: urgency === "Urgent" ? "Immediate" : "Next shift review",
        sourceDoc: matchSopForTask(t, priorityDepartment, knowledgeDocs),
        flagged: false,
        status: "pending",
      };
    });
}

export default function DashboardOverviewPage() {
  const tr = useT(); // `t` is the task variable throughout this file
  const {
    userId,
    selectedRole,
    knowledgeDocs,
    actions,
    setActions,
    auditLog,
    setReviewingAction,
    showToast,
    askCopilotWithPrompt,
  } = useDashboard();

  const [prediction, setPrediction] = useState<DelayRiskPrediction | null>(null);
  const [loadingSchedule, setLoadingSchedule] = useState(true);
  const [modelCard, setModelCard] = useState<MlModelCard>(DEFAULT_MODEL_CARD);
  /** Counts uploads, so the timeline builds up again for each new schedule. */
  const [revision, setRevision] = useState(0);
  const currentRolePreset = ROLE_PRESETS[selectedRole] || ROLE_PRESETS["Operations Manager"];

  useEffect(() => {
    let active = true;
    Promise.all([fetchDelayRiskPrediction(), fetchMlModelCard()]).then(([pred, card]) => {
      if (!active) return;
      if (pred) {
        setPrediction(pred);
        writeStoredUserSchedule(pred, userId);
      } else {
        setPrediction(readStoredUserSchedule(userId));
      }
      setModelCard(card);
      setLoadingSchedule(false);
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
    setRevision((n) => n + 1);
    if (data?.source === "backend") {
      const [pred, freshActions] = await Promise.all([
        fetchDelayRiskPrediction(),
        fetchDecisionActions(),
      ]);
      if (pred) {
        setPrediction(pred);
        writeStoredUserSchedule(pred, userId);
      }
      if (freshActions && freshActions.length > 0) setActions(freshActions);
      return;
    }
    if (data?.tasks && data.tasks.length > 0) {
      const tasks = data.tasks;
      const highRisk = tasks.filter((t) => verdictOf(t) === "hold").length;
      const crit = tasks.filter((t) => t.critical).length;
      const avgRisk = Math.round((tasks.reduce((s, t) => s + t.delayRisk, 0) / tasks.length) * 100);
      const totalOverrun = tasks.reduce((s, t) => s + Math.max(0, t.actualDays - t.plannedDays), 0);
      const localPred: DelayRiskPrediction = {
        source: "upload",
        filename: data.filename,
        extraction_method: data.extraction_method || "table",
        document_summary: data.document_summary ?? null,
        project_name:
          data.filename?.replace(/\.(csv|xlsx|xls|pdf|docx|doc)$/i, "").replace(/_/g, " ") ||
          "Uploaded Schedule",
        overall_delay_probability: avgRisk,
        critical_path_tasks_count: crit,
        high_risk_tasks_count: highRisk,
        estimated_project_slippage_days: totalOverrun,
        risk_drivers: [],
        tasks,
        methodology: "Local schedule parse",
      };
      setPrediction(localPred);
      writeStoredUserSchedule(localPred, userId);
    }
  };

  const tasks = prediction?.tasks ?? [];
  const taskCodes = new Set(tasks.map((t) => t.code.toLowerCase()));
  const backendTaskActions = actions.filter((a) => {
    const hay = `${a.id} ${a.title}`.toLowerCase();
    return Array.from(taskCodes).some((code) => hay.includes(code));
  });
  const activeActions = (
    backendTaskActions.length > 0
      ? backendTaskActions
      : actionsFromTasks(tasks, currentRolePreset.priorityDepartment, knowledgeDocs)
  ).toSorted((a, b) => {
    const aMatch = a.department === currentRolePreset.priorityDepartment ? 0 : 1;
    const bMatch = b.department === currentRolePreset.priorityDepartment ? 0 : 1;
    return aMatch - bMatch;
  });

  const onPlan = tasks.filter((t) => t.actualDays <= t.plannedDays).length;
  const hold = tasks.filter((t) => verdictOf(t) === "hold").length;
  const pendingActions = activeActions.filter((a) => !a.flagged);
  const urgent = pendingActions.filter((a) => a.urgency === "Urgent").length;
  // A schedule parsed in the browser has no simulation behind it.
  const simulated = /monte carlo/i.test(prediction?.methodology ?? "");
  const d = tr("d", "h");

  const handleExportSummary = () => {
    downloadOperationalExport(selectedRole, activeActions, auditLog);
    showToast(tr(`Exported operational brief (.txt) for ${selectedRole}.`, `Ringkasan operasional (.txt) untuk ${tr(selectedRole)} diekspor.`));
  };

  return (
    <>
      <PageHeader
        title={tr("Risk overview", "Ringkasan risiko")}
        description={
          prediction ? (
            <>
              <b className="font-semibold text-ink">{prediction.project_name || prediction.filename}</b>
              {tr(
                `: ${onPlan} of ${tasks.length} tasks on plan (${Math.round((onPlan / tasks.length) * 100)}%), ${prediction.critical_path_tasks_count} on the critical path.`,
                `: ${onPlan} dari ${tasks.length} tugas sesuai rencana (${Math.round((onPlan / tasks.length) * 100)}%), ${prediction.critical_path_tasks_count} di jalur kritis.`
              )}
            </>
          ) : loadingSchedule ? undefined : (
            tr("Upload a schedule to see which tasks may run late, and why.", "Unggah jadwal untuk melihat tugas mana yang berisiko terlambat, dan alasannya.")
          )
        }
        actions={
          prediction && (
            <>
              <LinkButton href="/dashboard/scheduler" variant="secondary">
                {tr("Open scheduler", "Buka penjadwal")}
              </LinkButton>
              <Button variant="secondary" onClick={handleExportSummary}>
                {tr("Export brief", "Ekspor ringkasan")}
              </Button>
              {pendingActions[0] && <Button onClick={() => setReviewingAction(pendingActions[0])}>{tr("Review top priority", "Tinjau prioritas utama")}</Button>}
            </>
          )
        }
      />

      {loadingSchedule && !prediction && (
        <p role="status" className="mt-14 flex items-center gap-4 text-ink-2">
          <Cube busy className="ml-1" />
          {tr("Checking for an uploaded schedule…", "Memeriksa jadwal yang diunggah…")}
        </p>
      )}

      {!loadingSchedule && <StartHere hasSchedule={Boolean(prediction)} />}

      {!loadingSchedule && !prediction && (
        <div className="mt-10">
          <ScheduleUploader
            onUploadComplete={(res) => {
              void handleUploadComplete(res);
            }}
            onAskCopilot={(q) => {
              void askCopilotWithPrompt(q);
            }}
            onToast={showToast}
          />
        </div>
      )}

      {prediction && tasks.length > 0 && (
        <>
          <div className="mt-6">
            <KpiCards
              kpis={[
                {
                  label: tr("Tasks on hold", "Tugas ditahan"),
                  value: hold,
                  format: (n) => `${Math.round(n)} / ${tasks.length}`,
                  note: tr(`${tasks.length - onPlan} forecast over plan`, `${tasks.length - onPlan} diperkirakan melebihi rencana`),
                  scene: { n: 0, tones: tasks.map(verdictOf) },
                  tone: hold > 0 ? "text-hold" : "text-pass",
                },
                {
                  label: tr("Expected delay", "Perkiraan mundur"),
                  value: prediction.estimated_project_slippage_days,
                  format: (n) => `+${n.toFixed(1)} ${d}`,
                  note: simulated ? tr("Middle of 2,000 simulations", "Nilai tengah 2.000 simulasi") : tr("Sum of days over plan", "Jumlah hari melebihi rencana"),
                  scene: { n: 1 },
                },
                {
                  label: tr("Deadline risk", "Risiko tenggat"),
                  value: prediction.overall_delay_probability,
                  format: (n) => `${n.toFixed(1)}%`,
                  note: simulated ? tr("Due date = plan + 15% buffer", "Tenggat = rencana + cadangan 15%") : tr("Average risk in your file", "Rata-rata risiko di file Anda"),
                  scene: { n: 2, value: prediction.overall_delay_probability },
                },
                {
                  label: tr("Open decisions", "Keputusan terbuka"),
                  value: pendingActions.length,
                  format: (n) => String(Math.round(n)),
                  note: tr(`${urgent} urgent, ${auditLog.length} recorded`, `${urgent} mendesak, ${auditLog.length} tercatat`),
                  scene: { n: 3 },
                },
              ]}
            />
          </div>

          <CriticalPath
            tasks={tasks}
            actions={activeActions}
            docs={knowledgeDocs}
            cutoff={modelCard.decision_threshold ?? DEFAULT_MODEL_CARD.decision_threshold!}
            revision={revision}
            onReview={setReviewingAction}
          />
          <DecisionBrief actions={activeActions} role={selectedRole} department={currentRolePreset.priorityDepartment} onReviewAction={setReviewingAction} />
          <DecisionLog entries={auditLog} />

          <section aria-labelledby="model-title" className="@container mt-16 border-t-2 border-rule pt-10">
            <h2 id="model-title" className="section-title mb-6">
              {tr("How far to trust the model", "Seberapa jauh model bisa dipercaya")}
            </h2>
            <ModelCardStrip card={modelCard} />
          </section>
        </>
      )}
    </>
  );
}
