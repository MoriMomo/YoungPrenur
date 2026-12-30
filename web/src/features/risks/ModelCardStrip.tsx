"use client";

import React from "react";
import { MlModelCard } from "@/lib/api";
import { useT } from "@/lib/i18n";

function fmtAuc(v: number | null | undefined): string {
  return typeof v === "number" ? v.toFixed(2) : "n/a";
}

function fmtPct(v: number | null | undefined): string {
  return typeof v === "number" ? `${Math.round(v * 100)}%` : "n/a";
}

/**
 * The model's validation, led by the one claim the product makes publicly
 * (ROC-AUC on held-out real projects vs rule-based scoring), with the breakdown beneath.
 */
export function ModelCardStrip({ card }: { card: MlModelCard }) {
  const t = useT();
  const real = card.real_validation_metrics;
  const dslib = real?.by_source?.dslib;
  const cnc = real?.by_source?.cnc;
  const auc = real?.roc_auc ?? card.synthetic_test_metrics.roc_auc;
  const baseline = real?.baseline_rule_roc_auc ?? card.synthetic_test_metrics.baseline_rule_roc_auc;
  const projects = real?.n_projects ?? (dslib?.n_projects ?? 0) + (cnc?.n_projects ?? 0);

  const breakdown = [
    { label: t("Project schedules (DSLIB)", "Jadwal proyek (DSLIB)"), value: fmtAuc(dslib?.roc_auc), meta: t(`${dslib?.n_projects ?? 15} projects`, `${dslib?.n_projects ?? 15} proyek`) },
    { label: t("CNC production orders (4TU)", "Order produksi CNC (4TU)"), value: fmtAuc(cnc?.roc_auc), meta: t(`${cnc?.n_projects ?? 36} orders`, `${cnc?.n_projects ?? 36} order`) },
    {
      label: t("Late tasks caught", "Tugas terlambat tertangkap"),
      value: fmtPct(real?.recall),
      meta: t(
        `${fmtPct(real?.precision)} of flags were right`,
        `${fmtPct(real?.precision)} tanda ternyata benar`
      ),
    },
    {
      label: t("Average slip error", "Rata-rata galat kemunduran"),
      value: `${(real?.slip_mae_days ?? card.synthetic_test_metrics.slip_mae_days).toFixed(2)} ${t("d", "h")}`,
      meta: t("on late tasks", "pada tugas terlambat"),
    },
  ];

  return (
    <section aria-label={t("Model validation", "Validasi model")}>
      <p className="text-[44px] font-bold leading-none text-stamp-deep">
        {fmtAuc(auc)} <span className="text-base font-semibold">ROC-AUC</span>
      </p>
      <p className="mt-3 max-w-[62ch] text-sm text-ink-2">
        {real
          ? t(
              `How well it ranks late tasks above on-time ones, on ${projects} real projects it never saw. Rule-based scoring reaches ${fmtAuc(baseline)}.`,
              `Seberapa baik model menempatkan tugas terlambat di atas tugas tepat waktu, pada ${projects} proyek nyata yang belum pernah dilihatnya. Penilaian berbasis aturan mencapai ${fmtAuc(baseline)}.`
            )
          : t(`Measured on synthetic test data. Rule-based scoring reaches ${fmtAuc(baseline)}.`, `Diukur pada data uji sintetis. Penilaian berbasis aturan mencapai ${fmtAuc(baseline)}.`)}
      </p>
      <dl className="mt-7 grid grid-cols-2 gap-x-10 gap-y-6 [@container(min-width:760px)]:grid-cols-4">
        {breakdown.map((item) => (
          <div key={item.label} className="flex flex-col-reverse justify-end border-t-2 border-rule pt-3">
            <dd className="text-sm text-ink-2">{item.meta}</dd>
            <dt className="text-sm font-semibold">{item.label}</dt>
            <dd className="tabular text-2xl font-bold">{item.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
