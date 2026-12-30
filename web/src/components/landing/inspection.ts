import type { VerdictTone } from "@/components/ui/Verdict";
import type { WbsTask } from "@/types";
import { cellFor, type SceneTask } from "@/components/three/types";

export type InspectionRow = {
  code: string;
  task: string;
  /** Day the task starts on the critical-path schedule. */
  start: number;
  planned: number;
  forecast: number;
  float: number | null;
  critical?: boolean;
  risk: number | null;
  /** Band from the server (HIGH / MEDIUM / LOW), set with the model's tuned cut-off. */
  level?: string;
  /** Model's risk drivers, most influential first. */
  drivers?: string[];
  workCenter?: string;
  /** Days this task's start was pushed by late predecessors; known for the sample chain only. */
  upstreamSlip?: number;
  /** Sample SOP clause Copilot would cite for this task (codes from the sample knowledge base). */
  sop?: { code: string; clause: string };
  done?: boolean;
};

export type Decision = "authorized" | "overridden";

/** Illustrative rows for the sample project, shown until a real schedule is inspected. One chain, so every task is critical. */
export const SAMPLE_ROWS: InspectionRow[] = [
  { code: "WBS-1.1", task: "Raw ingot delivery and intake", start: 0, planned: 4, forecast: 4, float: 0, critical: true, risk: null, done: true, workCenter: "Receiving dock" },
  {
    code: "WBS-1.2", task: "CNC 5-axis rough machining", start: 4, planned: 6, forecast: 8, float: 0, critical: true, risk: 0.44, workCenter: "MILL-CELL-01", sop: { code: "SOP-LINE2-OPT", clause: "Clause 1.4: Throughput Variance Trigger" },
    drivers: ["Forecast overrun vs. plan", "No float on the critical path", "Long single-machine duration"],
  },
  {
    code: "WBS-1.3", task: "Heat treatment and stress relieving", start: 12, planned: 3, forecast: 3, float: 0, critical: true, risk: 0.8, upstreamSlip: 2, workCenter: "FURNACE-02", sop: { code: "SOP-SCM-12", clause: "Clause 5.3: Commercial Penalty Protection" },
    drivers: ["Upstream predecessor slippage", "No float on the critical path", "Fixed furnace batch window"],
  },
  {
    code: "WBS-1.4", task: "Final stamping and tooling FAT", start: 15, planned: 5, forecast: 7, float: 0, critical: true, risk: 0.8, upstreamSlip: 2, workCenter: "PRESS-P07", sop: { code: "SOP-PRS-04", clause: "Clause 4.1: Die Alignment & Changeover Tolerances" },
    drivers: ["Forecast overrun vs. plan", "Upstream predecessor slippage", "No float on the critical path"],
  },
  {
    code: "WBS-1.5", task: "CMM quality inspection", start: 22, planned: 2, forecast: 2, float: 0, critical: true, risk: 0.34, upstreamSlip: 4, workCenter: "CMM-LAB", sop: { code: "SOP-ENG-02", clause: "Clause 3.1: Tolerancing Verification" },
    drivers: ["Thin schedule float buffer", "Upstream predecessor slippage"],
  },
  {
    code: "WBS-1.6", task: "Packaging and logistics", start: 24, planned: 1, forecast: 1, float: 0, critical: true, risk: 0.33, upstreamSlip: 4, workCenter: "Shipping",
    drivers: ["Upstream predecessor slippage", "Thin schedule float buffer"],
  },
];

/** An uploaded schedule task as an inspection row. */
export function rowFromTask(task: WbsTask): InspectionRow {
  const done = /complete|done|selesai/i.test(task.status);
  return {
    code: task.code,
    task: task.task,
    start: task.startDay,
    planned: task.plannedDays,
    forecast: task.actualDays,
    float: typeof task.floatDays === "number" ? task.floatDays : null,
    risk: done ? null : task.delayRisk,
    level: task.riskLevel,
    critical: task.critical,
    drivers: task.drivers,
    workCenter: task.workCenter,
    done,
  };
}

/** Everyday English for the model's reason labels (backend/ml/features.py); the Indonesian ones are already plain. */
const PLAIN_REASON: Record<string, string> = {
  "Activity duration": "It is a long task",
  "Thin schedule float buffer": "Little or no spare time",
  "On critical path (zero float)": "Sets the finish date, with no spare time",
  "Forecast overrun vs. plan": "Forecast to take longer than planned",
  "Upstream predecessor slippage": "Earlier tasks are running late",
  "External vendor / subcontract dependency": "Depends on an outside vendor",
  "Dependency fan-in": "Waits for several other tasks",
  "Work-center capacity load": "The work station is busy",
  "Drawing revision churn": "Drawings keep changing",
  "Quality / metrology gate": "Has to pass a quality check",
};
export const reasonText = (label: string, t: (en: string, id?: string) => string) => t(PLAIN_REASON[label] ?? label, t(label));

export function verdictFor(row: InspectionRow): { tone: VerdictTone; label: string } {
  if (row.done) return { tone: "neutral", label: "Complete" };
  if (row.risk === null) return { tone: "neutral", label: "Not scored" };
  if (row.level === "HIGH") return { tone: "hold", label: "Hold" };
  if (row.level === "MEDIUM") return { tone: "warn", label: "Watch" };
  if (row.level === "LOW") return { tone: "pass", label: "Pass" };
  if (row.risk >= 0.6) return { tone: "hold", label: "Hold" };
  if (row.risk >= 0.35) return { tone: "warn", label: "Watch" };
  return { tone: "pass", label: "Pass" };
}

/** The tasks a scene has room for: the riskiest ones, kept in schedule order. */
export function rowsForScene(rows: InspectionRow[], max: number): InspectionRow[] {
  if (rows.length <= max) return rows;
  const weight = (r: InspectionRow) => ({ hold: 3, warn: 2, pass: 1, info: 0, neutral: 0 })[verdictFor(r).tone] + (r.critical ? 0.2 : 0) + (r.risk ?? 0) / 10;
  const kept = new Set([...rows].sort((a, b) => weight(b) - weight(a)).slice(0, max));
  return rows.filter((r) => kept.has(r));
}

export function toSceneTask(row: InspectionRow, index: number, t: (s: string) => string): SceneTask {
  const v = verdictFor(row);
  return {
    code: row.code,
    name: t(row.task),
    tone: v.tone,
    cell: cellFor(`${row.workCenter ?? ""} ${row.task}`, index),
    station: t(row.workCenter ?? row.code).replace(/\s*\(.*\)$/, ""),
    verdict: row.risk === null ? t(v.label) : `${t(v.label)} ${Math.round(row.risk * 100)}%`,
    start: row.start,
    plan: row.planned,
    forecast: row.forecast,
  };
}
