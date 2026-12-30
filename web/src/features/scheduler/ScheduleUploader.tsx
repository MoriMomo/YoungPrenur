"use client";

import React, { useEffect, useState } from "react";
import { ScheduleUploadError, uploadScheduleFile } from "@/lib/api";
import { Scene3D, useScene } from "@/components/three/Scene3D";
import { Button } from "@/components/ui/Button";
import { FileDrop } from "@/components/ui/FileDrop";
import { WbsTask } from "@/types";
import { useT } from "@/lib/i18n";

const CSV_TEMPLATE_HEADER =
  "WBS_Code,Activity_Name,Planned_Duration_Days,Actual_Forecast_Days,Critical_Path,Delay_Risk,Assigned_Work_Center,Owner,Predecessors,Status\n";

const HEADER_ALIASES = {
  code: ["wbscode", "wbs", "code", "taskid", "id", "activityid", "kodewbs"],
  task: ["activityname", "activity", "taskname", "task", "name", "description", "aktivitas", "namaaktivitas"],
  planned: ["planneddurationdays", "plannedduration", "planneddays", "planned", "durationdays", "duration", "durasi", "durasirencana"],
  actual: ["actualforecastdays", "forecastdays", "actualdays", "actualduration", "forecastduration", "forecast", "actual", "durasiaktual"],
  critical: ["criticalpath", "critical", "iscritical", "jalurkritis"],
  risk: ["delayrisk", "risk", "riskscore"],
  workCenter: ["assignedworkcenter", "workcenter", "workcentre", "resource", "machine", "stasiunkerja"],
  owner: ["owner", "pic", "assignee", "responsible", "penanggungjawab"],
  status: ["status"],
} as const;

interface ScheduleUploadResult {
  tasks?: WbsTask[];
  tasks_extracted?: number;
  source?: string;
  filename?: string;
  extraction_method?: string;
  document_summary?: string | null;
  ai_parsed?: boolean;
}

interface ScheduleUploaderProps {
  activeFilename?: string | null;
  activeTaskCount?: number;
  activeExtractionMethod?: string | null;
  activeDocumentSummary?: string | null;
  onUploadComplete?: (data: ScheduleUploadResult) => void;
  onAskCopilot?: (query: string) => void;
  onToast?: (message: string, tone?: "success" | "error") => void;
}

function splitCsvRow(line: string, sep: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === sep && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function findHeaderIndex(headers: string[], aliases: readonly string[]): number {
  for (const alias of aliases) {
    const idx = headers.indexOf(alias);
    if (idx !== -1) return idx;
  }
  return -1;
}

/** Parses an uploaded CSV into WBS tasks using recognized column headers when offline. */
function parseCsvToWbs(csvText: string): WbsTask[] {
  const lines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const sep = lines[0].split(";").length > lines[0].split(",").length ? ";" : ",";
  const normHeaders = splitCsvRow(lines[0], sep).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));

  const colIdx = {
    code: findHeaderIndex(normHeaders, HEADER_ALIASES.code),
    task: findHeaderIndex(normHeaders, HEADER_ALIASES.task),
    planned: findHeaderIndex(normHeaders, HEADER_ALIASES.planned),
    actual: findHeaderIndex(normHeaders, HEADER_ALIASES.actual),
    critical: findHeaderIndex(normHeaders, HEADER_ALIASES.critical),
    risk: findHeaderIndex(normHeaders, HEADER_ALIASES.risk),
    workCenter: findHeaderIndex(normHeaders, HEADER_ALIASES.workCenter),
    owner: findHeaderIndex(normHeaders, HEADER_ALIASES.owner),
    status: findHeaderIndex(normHeaders, HEADER_ALIASES.status),
  };

  if (colIdx.task === -1 || colIdx.planned === -1) return [];

  let cursor = 0;
  const tasks: WbsTask[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvRow(lines[i], sep);
    const cell = (idx: number) => (idx >= 0 && idx < cols.length ? cols[idx].trim() : "");

    const taskName = cell(colIdx.task);
    const rawPlanned = parseFloat(cell(colIdx.planned).replace(",", "."));
    if (!taskName || !Number.isFinite(rawPlanned) || rawPlanned <= 0) continue;

    const planned = rawPlanned;
    const rawActual = parseFloat(cell(colIdx.actual).replace(",", "."));
    const actual = Number.isFinite(rawActual) && rawActual > 0 ? rawActual : planned;
    const critical = /^(true|yes|y|1|ya|x)$/i.test(cell(colIdx.critical));
    const rawRisk = parseFloat(cell(colIdx.risk).replace(",", ".").replace("%", ""));
    const delayRisk = Number.isFinite(rawRisk) ? Math.min(0.99, Math.max(0, rawRisk > 1 ? rawRisk / 100 : rawRisk)) : 0;

    const varianceDays = Math.max(0, Math.round((actual - planned) * 100) / 100);
    const workCenter = cell(colIdx.workCenter) || undefined;
    const owner = cell(colIdx.owner) || undefined;
    const code = cell(colIdx.code) || `WBS-${tasks.length + 1}`;
    const status = cell(colIdx.status) || (actual > planned ? `Delayed (+${Math.round((actual - planned) * 10) / 10}d)` : "Scheduled");

    tasks.push({
      code,
      task: taskName,
      startDay: cursor,
      plannedDays: planned,
      actualDays: actual,
      floatDays: 0,
      critical,
      delayRisk,
      status,
      varianceDays,
      workCenter,
      owner,
    });
    cursor += Math.max(1, Math.floor(planned * 0.8));
  }
  return tasks;
}

/** The emblem over its tray rises while a file is held above it or being read. */
function UploadScene({ hot, onPick }: { hot: boolean; onPick: () => void }) {
  const emblem = useScene();
  useEffect(() => emblem.hot(hot), [emblem, hot]);
  return (
    <div onPointerEnter={() => emblem.hot(true)} onPointerLeave={() => emblem.hot(hot)}>
      <Scene3D name="upload" control={emblem} onPick={onPick} className="h-[220px] sm:h-[270px]" />
    </div>
  );
}

export const ScheduleUploader: React.FC<ScheduleUploaderProps> = ({
  activeFilename = null,
  activeTaskCount = 0,
  activeExtractionMethod = null,
  activeDocumentSummary = null,
  onUploadComplete,
  onAskCopilot,
  onToast,
}) => {
  const t = useT();
  const [isUploading, setIsUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [parsedCount, setParsedCount] = useState<number>(0);
  const [lastMethod, setLastMethod] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<string | null>(null);

  const clearSelection = () => {
    setSelectedFile(null);
    setParsedCount(0);
    setLastMethod(null);
    setLastSummary(null);
  };

  const handleFile = async (file: File) => {
    setIsUploading(true);
    const isDocument = /\.(pdf|docx|doc)$/i.test(file.name);
    onToast?.(
      isDocument
        ? t(`Reading ${file.name} and extracting WBS schedule...`, `Membaca ${file.name} dan mengekstrak jadwal WBS...`)
        : t(`Ingesting and parsing WBS schedule from ${file.name}...`, `Memasukkan dan mengurai jadwal WBS dari ${file.name}...`)
    );

    try {
      await ingest(file, file.name, () => file.text());
    } finally {
      setIsUploading(false);
    }
  };

  /** Sends uploaded schedule to backend for CPM + XGBoost scoring; falls back to header-validated local CSV parsing when offline. */
  const ingest = async (blob: Blob, name: string, readText: () => Promise<string>) => {
    try {
      const result = await uploadScheduleFile(blob, name);
      if (result) {
        setSelectedFile(name);
        setParsedCount(result.tasks_extracted || result.tasks.length);
        setLastMethod(result.extraction_method ?? null);
        setLastSummary(result.document_summary ?? null);
        onUploadComplete?.(result);
        onToast?.(
          result.message ||
            t(
              `Normalized ${result.tasks_extracted} activities from ${name} and scored delay risk with XGBoost.`,
              `${result.tasks_extracted} aktivitas dari ${name} dinormalkan dan dinilai risiko terlambatnya dengan XGBoost.`
            )
        );
        return;
      }
    } catch (err) {
      clearSelection();
      onToast?.(err instanceof ScheduleUploadError ? err.message : t(`Could not ingest ${name}.`, `Tidak dapat memasukkan ${name}.`), "error");
      return;
    }

    if (name.toLowerCase().endsWith(".csv")) {
      const parsed = parseCsvToWbs(await readText());
      if (parsed.length > 0) {
        setSelectedFile(name);
        setParsedCount(parsed.length);
        setLastMethod("table");
        setLastSummary(null);
        onUploadComplete?.({ tasks: parsed, tasks_extracted: parsed.length, filename: name });
        onToast?.(
          t(
            `Backend offline: parsed ${parsed.length} WBS rows locally from ${name}.`,
            `Backend offline: ${parsed.length} baris WBS dari ${name} diurai secara lokal.`
          )
        );
        return;
      }
    }

    clearSelection();
    onToast?.(
      t(
        "Backend offline: upload a valid CSV matching the template headers, or connect the MDIP service for Excel, Primavera P6 (.xer), MS Project (.xml), PDF, and Word files.",
        "Backend offline: unggah CSV valid sesuai header template, atau hubungkan layanan MDIP untuk file Excel, Primavera P6 (.xer), MS Project (.xml), PDF, dan Word."
      ),
      "error"
    );
  };

  /** Runs the bundled sample schedule through the same scoring path as an upload, so the timeline is never empty in a demo. */
  const handleLoadSample = async () => {
    setIsUploading(true);
    try {
      const res = await fetch("/sample_master_schedule_wbs.csv");
      if (!res.ok) {
        onToast?.(t("The sample schedule could not be loaded.", "Jadwal contoh tidak dapat dimuat."), "error");
        return;
      }
      const text = await res.text();
      await ingest(new Blob([text], { type: "text/csv" }), "sample_master_schedule_wbs.csv", async () => text);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([CSV_TEMPLATE_HEADER], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "wbs_schedule_template.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onToast?.(t("Downloaded blank CSV schedule template.", "Template jadwal CSV kosong diunduh."));
  };

  const displayFile = selectedFile || activeFilename || null;
  const displayCount = selectedFile ? parsedCount : activeTaskCount;
  const displayMethod = selectedFile ? lastMethod : activeExtractionMethod;
  const displaySummary = selectedFile ? lastSummary : activeDocumentSummary;
  const isAiParsed = Boolean(displayMethod?.startsWith("gemini") || displayMethod?.startsWith("deepseek"));

  return (
    <FileDrop
      accept=".csv,.xlsx,.xls,.xer,.xml,.pdf,.docx,.doc"
      maxBytes={4 * 1024 * 1024}
      disabled={isUploading}
      onFile={(file) => void handleFile(file)}
      onReject={(message) => onToast?.(message, "error")}
      className={`bg-sheet-sunk ${displayFile ? "rounded-xl px-6 py-6 sm:px-8" : "rounded-2xl px-6 pb-9 pt-5 sm:px-10 sm:py-8"}`}
    >
      {(open, dragging) => {
        const buttons = (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
            <Button onClick={open} disabled={isUploading}>
              {isUploading
                ? t("Reading the schedule…", "Membaca jadwal…")
                : displayFile
                  ? t("Upload a newer schedule", "Unggah jadwal terbaru")
                  : t("Upload schedule", "Unggah jadwal")}
            </Button>
            <Button variant="secondary" onClick={() => void handleLoadSample()} disabled={isUploading}>
              {t("Load sample schedule", "Muat jadwal contoh")}
            </Button>
            <button type="button" onClick={handleDownloadTemplate} disabled={isUploading} className="textlink text-sm disabled:opacity-50">
              {t("Download CSV template", "Unduh template CSV")}
            </button>
          </div>
        );
        if (displayFile) {
          return (
            <>
              <h2 className="break-words text-lg font-bold">{displayFile}</h2>
              <p className="mt-0.5 flex flex-wrap gap-x-5 text-sm text-ink-2">
                {isAiParsed
                  ? t(`${displayCount} tasks, read by AI`, `${displayCount} tugas, dibaca AI`)
                  : t(`${displayCount} tasks read`, `${displayCount} tugas terbaca`)}
                {onAskCopilot && (
                  <button
                    type="button"
                    onClick={() =>
                      onAskCopilot(
                        t(
                          `Review the uploaded schedule ${displayFile} and summarize the key tasks, bottlenecks, and SOP actions.`,
                          `Tinjau jadwal ${displayFile} yang diunggah dan ringkas tugas utama, hambatan, serta tindakan SOP-nya.`
                        )
                      )
                    }
                    className="textlink"
                  >
                    {t("Ask Copilot about it", "Tanya Copilot tentang ini")}
                  </button>
                )}
              </p>
              {displaySummary && <p className="mt-2 max-w-[75ch] text-sm">{displaySummary}</p>}
              <div className="mt-5">{buttons}</div>
            </>
          );
        }
        return (
          <div className="grid items-center gap-x-12 gap-y-4 lg:grid-cols-[1fr_1.35fr]">
            <UploadScene hot={dragging || isUploading} onPick={() => !isUploading && open()} />
            <div>
              <h2 className="section-title">{t("Upload your schedule", "Unggah jadwal Anda")}</h2>
              <p className="mb-6 mt-2 max-w-[52ch] text-ink-2">
                {t(
                  "Drop a CSV, Excel, Primavera P6 (.xer), MS Project (.xml), PDF or Word file here, up to 4 MB. MDIP finds the critical path and scores each task's delay risk.",
                  "Letakkan file CSV, Excel, Primavera P6 (.xer), MS Project (.xml), PDF, atau Word di sini, maksimal 4 MB. MDIP mencari jalur kritis dan menilai risiko terlambat tiap tugas."
                )}
              </p>
              {buttons}
            </div>
          </div>
        );
      }}
    </FileDrop>
  );
};
