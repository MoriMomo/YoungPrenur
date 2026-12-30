"use client";

import React, { useState } from "react";
import { WbsTask } from "@/types";
import { rowFromTask, rowsForScene, toSceneTask } from "@/components/landing/inspection";
import { Scene3D, useScene } from "@/components/three/Scene3D";
import { CountUp } from "@/components/ui/CountUp";
import { useT } from "@/lib/i18n";

const MAX_SLIP = 7;

/** Add days to the critical path and see where every later critical task ends up. Remount it for a new schedule. */
export function GanttTimeline({
  tasks,
  baseRisk = 0,
  baseSlipDays = 0,
}: {
  tasks: WbsTask[];
  /** Project-level delay probability (%) from the active analysis. */
  baseRisk?: number;
  /** Project-level P50 slippage (days) from the active analysis. */
  baseSlipDays?: number;
}) {
  const t = useT();
  const board = useScene();
  const [slip, setSlip] = useState(0);
  const d = t("d", "h");

  const rows = rowsForScene(tasks.map(rowFromTask), 12);
  const first = rows.find((r) => r.critical && !r.done);
  const horizon = Math.max(1, ...rows.map((r) => r.start + Math.max(r.planned, r.forecast))) + MAX_SLIP;
  // The delay lands on the first open critical task and pushes every later critical task by as much.
  const slide = (days: number) => {
    setSlip(days);
    board.move(
      rows.map((r, i) => {
        if (r === first) return toSceneTask({ ...r, forecast: r.forecast + days }, i, t);
        return toSceneTask(first && r.critical && r.start > first.start ? { ...r, start: r.start + days } : r, i, t);
      })
    );
  };

  return (
    <section aria-labelledby="what-if-title" className="mt-16">
      <h2 id="what-if-title" className="section-title">
        {t("What if the critical path slips?", "Bagaimana kalau jalur kritis mundur?")}
      </h2>
      <p className="mt-1.5 max-w-[70ch] text-ink-2">
        {first
          ? t(
              `Add days to ${first.code}, the first open task on the critical path. Every later critical task moves with it.`,
              `Tambahkan hari pada ${first.code}, tugas terbuka pertama di jalur kritis. Semua tugas kritis sesudahnya ikut bergeser.`
            )
          : t("This schedule has no open task on the critical path.", "Jadwal ini tidak punya tugas terbuka di jalur kritis.")}
      </p>

      <div className="mt-7 grid items-start gap-x-14 gap-y-7 lg:grid-cols-[1fr_auto_auto]">
        <div>
          <label htmlFor="slippage-slider" className="font-semibold">
            {t("Extra delay:", "Tambahan mundur:")} <span className="tabular text-stamp">{t(`+${slip} ${slip === 1 ? "day" : "days"}`, `+${slip} hari`)}</span>
          </label>
          <input
            id="slippage-slider"
            type="range"
            min={0}
            max={MAX_SLIP}
            step={1}
            value={slip}
            disabled={!first}
            onChange={(e) => slide(Number(e.target.value))}
            aria-valuetext={t(`${slip} ${slip === 1 ? "day" : "days"}`, `${slip} hari`)}
            style={{ "--at": `${(slip / MAX_SLIP) * 100}%` } as React.CSSProperties}
            className="range mt-2"
          />
          <div role="group" aria-label={t("Scenarios", "Skenario")} className="mt-3 flex flex-wrap gap-3">
            {[0, 2, 4, 7].map((days) => (
              <button key={days} type="button" disabled={!first} aria-pressed={slip === days} onClick={() => slide(days)} className="chip tabular !py-1.5 text-sm">
                {days === 0 ? t("As forecast", "Sesuai prakiraan") : `+${days} ${d}`}
              </button>
            ))}
          </div>
        </div>
        <p>
          <b className="block whitespace-nowrap text-[44px] leading-tight">
            <CountUp value={+(baseSlipDays + slip).toFixed(1)} format={(n) => `+${n} ${d}`} />
          </b>
          <span className="text-sm text-ink-2">{t("Project delay", "Kemunduran proyek")}</span>
        </p>
        <p className="max-w-[260px]">
          <b className="block whitespace-nowrap text-[44px] leading-tight">
            <CountUp
              value={slip ? Math.max(baseRisk, Math.min(99.4, baseRisk + slip * 4.8)) : baseRisk}
              format={(n) => (slip ? `~${Math.round(n)}%` : `${n.toFixed(1)}%`)}
            />
          </b>
          <span className="text-sm text-ink-2">
            {slip > 0
              ? t("Deadline risk, straight-line estimate", "Risiko tenggat, perkiraan garis lurus")
              : t("Deadline risk from the simulation", "Risiko tenggat dari simulasi")}
          </span>
        </p>
      </div>

      <Scene3D
        name="gantt"
        control={board}
        params={{ tasks: rows.map((r, i) => toSceneTask(r, i, t)), day: d, horizon }}
        className="mt-7 h-[300px] overflow-hidden rounded-xl bg-sheet-sunk sm:h-[clamp(380px,30vw,440px)]"
      />
    </section>
  );
}
