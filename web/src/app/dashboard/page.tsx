"use client";

import React, { useEffect, useState } from "react";
import {
  readStoredUserSchedule,
  useDashboard,
  writeStoredUserSchedule,
} from "@/features/workspace/dashboard-context";
import { ModelCardStrip } from "@/features/risks/ModelCardStrip";
import { DecisionBrief } from "@/features/risks/DecisionBrief";
import { CriticalPath } from "@/features/dashboard/CriticalPath";
import { actionIdFor } from "@/features/dashboard/TaskWhy";
import { DecisionLog } from "@/features/dashboard/DecisionLog";
import { StartHere } from "@/features/dashboard/StartHere";
import { ScheduleUploader } from "@/features/scheduler/ScheduleUploader";
import { rowFromTask, verdictFor } from "@/components/landing/inspection";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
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

  const hold = tasks.filter((t) => verdictOf(t) === "hold").length;
  const riskOf = new Map(tasks.map((t) => [actionIdFor(t.code), t.delayRisk]));
  const pendingActions = activeActions.filter((a) => !a.flagged).toSorted((a, b) => (riskOf.get(b.id) ?? 0) - (riskOf.get(a.id) ?? 0));
  // A schedule parsed in the browser has no simulation behind it, so nothing can be said about the due date.
  const simulated = /monte carlo/i.test(prediction?.methodology ?? "");
  const slip = Math.round(prediction?.estimated_project_slippage_days ?? 0);
  const days = slip === 1 ? "day" : "days";
  const miss = Math.round(prediction?.overall_delay_probability ?? 0);

  const headline = !prediction
    ? tr("Risk overview", "Ringkasan risiko")
    : slip < 1
      ? tr("On track to finish as planned", "Sesuai jalur untuk selesai tepat rencana")
      : simulated
        ? tr(`Likely to finish ${slip} ${days} behind plan`, `Kemungkinan selesai ${slip} hari lebih lambat dari rencana`)
        : tr(`Tasks run ${slip} ${days} over plan in total`, `Total tugas melebihi rencana ${slip} hari`);
  const dueDate = !simulated
    ? ""
    : miss >= 95
      ? tr("The due date will almost certainly be missed.", "Tenggat hampir pasti terlewati.")
      : tr(`There is a ${miss}% chance of missing the due date.`, `Peluang melewati tenggat ${miss}%.`);

  const handleExportSummary = () => {
    downloadOperationalExport(selectedRole, activeActions, auditLog);
    showToast(tr(`Exported operational brief (.txt) for ${selectedRole}.`, `Ringkasan operasional (.txt) untuk ${tr(selectedRole)} diekspor.`));
  };

  return (
    <>
      <PageHeader
        title={headline}
        description={
          prediction ? (
            <>
              <b className="font-semibold text-ink">{prediction.project_name || prediction.filename}</b>
              {tr(`: ${hold} of ${tasks.length} tasks are likely to run late. ${dueDate}`, `: ${hold} dari ${tasks.length} tugas kemungkinan terlambat. ${dueDate}`)}
            </>
          ) : loadingSchedule ? undefined : (
            tr("Upload a schedule to see which tasks may run late, and why.", "Unggah jadwal untuk melihat tugas mana yang berisiko terlambat, dan alasannya.")
          )
        }
        actions={
          prediction && (
            <Button variant="secondary" onClick={handleExportSummary}>
              {tr("Export brief", "Ekspor ringkasan")}
            </Button>
          )
        }
      />

      {loadingSchedule && !prediction && (
        <p role="status" className="mt-14 flex items-center gap-4 text-ink-2">
          <Cube busy className="ml-1" />
          {tr("Checking for an uploaded schedule…", "Memeriksa jadwal yang diunggah…")}
        </p>
      )}

      {!loadingSchedule && !prediction && <StartHere hasSchedule={false} />}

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
          <DecisionBrief actions={pendingActions} rows={tasks.map(rowFromTask)} docs={knowledgeDocs} onReviewAction={setReviewingAction} />
          <CriticalPath
            tasks={tasks}
            actions={activeActions}
            docs={knowledgeDocs}
            cutoff={modelCard.decision_threshold ?? DEFAULT_MODEL_CARD.decision_threshold!}
            revision={revision}
          />
          <StartHere hasSchedule />
          <div className="mt-16 border-b border-rule">
            <DecisionLog entries={auditLog} />
            <details className="@container border-t border-rule py-5">
              <summary className="cursor-pointer text-lg font-semibold">{tr("How reliable is this forecast?", "Seberapa andal prakiraan ini?")}</summary>
              <div className="mt-6">
                <ModelCardStrip card={modelCard} />
              </div>
            </details>
          </div>
        </>
      )}
    </>
  );
}
