"use client";

import React, { useEffect, useState } from "react";
import { useT } from "@/lib/i18n";
import { LinkButton } from "@/components/ui/Button";
import { CountUp } from "@/components/ui/CountUp";
import { Scene3D, useScene } from "@/components/three/Scene3D";
import { InspectionRow, rowsForScene, toSceneTask, verdictFor } from "./inspection";

/** The dashboard's critical-path view of the same rows as the inspection table. Picking a bar opens that task's drawer. */
export function CockpitPreview({
  rows,
  selected,
  revision,
  onSelect,
}: {
  rows: InspectionRow[];
  selected: string | null;
  /** Changes with every inspected schedule, so the bars fill in again. */
  revision: number;
  onSelect: (code: string) => void;
}) {
  const t = useT();
  const board = useScene();
  // A figure stays pressed until another task is opened.
  const [figure, setFigure] = useState<{ id: string; selected: string | null } | null>(null);
  const shown = rowsForScene(rows, 12);
  const isHold = (r: InspectionRow) => verdictFor(r).tone === "hold";
  const isLate = (r: InspectionRow) => r.forecast > r.planned;
  const slip = rows.reduce((sum, r) => sum + Math.max(0, r.forecast - r.planned), 0);
  const d = t("d", "h");

  const at = shown.findIndex((r) => r.code === selected);
  useEffect(() => {
    board.select(...(at >= 0 ? [at] : []));
  }, [board, at]);

  const figures = [
    { id: "hold", value: rows.filter(isHold).length, format: (n: number) => `${n}/${rows.length}`, label: t("Tasks on hold", "Tugas ditahan"), match: isHold },
    { id: "critical", value: rows.filter((r) => r.critical).length, format: String, label: t("Set the finish date", "Menentukan tanggal selesai"), match: (r: InspectionRow) => Boolean(r.critical) },
    { id: "late", value: slip, format: (n: number) => `+${n} ${d}`, label: t("Expected delay", "Perkiraan terlambat"), match: isLate },
  ];

  return (
    <section aria-labelledby="cockpit-title" className="on-royal bg-stamp pb-16 pt-20 text-white sm:pt-24">
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-8">
          <div>
            <h2 id="cockpit-title" className="title-2">
              {t("Inside the dashboard", "Di dalam dasbor")}
            </h2>
            <p className="lead text-white">
              {t(
                "The same schedule as a timeline, the way planners see it. Red bars are tasks on hold; select a bar to see why.",
                "Jadwal yang sama dalam bentuk garis waktu, seperti yang dilihat perencana. Batang merah adalah tugas yang ditahan; pilih batang untuk melihat alasannya."
              )}
            </p>
          </div>
          <LinkButton href="/dashboard" variant="light" size="lg">
            {t("Sign in to the dashboard", "Masuk ke dasbor")}
          </LinkButton>
        </div>

        <div className="mt-12 flex flex-wrap gap-x-[76px] gap-y-6" role="group" aria-label={t("Highlight tasks on the timeline", "Sorot tugas di garis waktu")}>
          {figures.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={figure?.id === f.id && figure.selected === selected}
              onClick={() => {
                setFigure({ id: f.id, selected });
                board.select(...shown.flatMap((r, i) => (f.match(r) ? [i] : [])));
              }}
              className="cursor-pointer border-b-4 border-white/30 pb-2 text-left transition-[translate,border-color] duration-200 hover:-translate-y-1 hover:border-white focus-visible:outline-white aria-pressed:-translate-y-1 aria-pressed:border-white"
            >
              <b className="block text-[44px] font-bold leading-[1.15] sm:text-[64px]">
                <CountUp value={f.value} format={f.format} />
              </b>
              <span className="text-base">{f.label}</span>
            </button>
          ))}
        </div>

        <Scene3D
          name="gantt"
          control={board}
          introKey={revision}
          params={{ tasks: shown.map((r, i) => toSceneTask(r, i, t)), day: d }}
          onPick={(i) => {
            setFigure(null);
            onSelect(shown[Number(i)].code);
          }}
          className="mt-4 h-[300px] sm:h-[clamp(430px,40vw,560px)]"
        />
        <p className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <span className="inline-flex items-center gap-3">
            <span className="h-4 w-[34px] border-2 border-dashed border-white" aria-hidden="true" />
            {t("Planned", "Rencana")}
          </span>
          <span className="inline-flex items-center gap-3">
            <span className="flex h-4 w-[34px] border-2 border-white" aria-hidden="true">
              <span className="flex-1 bg-[#d9382c]" />
              <span className="flex-1 bg-[#e09a1a]" />
              <span className="flex-1 bg-[#22a062]" />
            </span>
            {t("Forecast, coloured by verdict", "Prakiraan, diwarnai sesuai putusan")}
          </span>
          {shown.length < rows.length && (
            <span>{t(`The ${shown.length} riskiest of ${rows.length} tasks`, `${shown.length} tugas paling berisiko dari ${rows.length}`)}</span>
          )}
        </p>
      </div>
    </section>
  );
}
