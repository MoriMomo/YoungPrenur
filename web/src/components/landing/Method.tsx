"use client";

import React, { useState } from "react";
import { useT } from "@/lib/i18n";
import { Scene3D, useScene } from "@/components/three/Scene3D";

type Pair = [string, string];

const METHOD: { title: Pair; body: Pair }[] = [
  {
    title: ["Ingest the schedule", "Masukkan jadwal"],
    body: [
      "CSV or Excel exports with planned and forecast durations. Column names in English or Indonesian are recognised and normalised into WBS work packages.",
      "Ekspor CSV atau Excel berisi durasi rencana dan prakiraan. Nama kolom berbahasa Inggris atau Indonesia dikenali dan dinormalkan menjadi paket kerja WBS.",
    ],
  },
  {
    title: ["Trace the critical path", "Telusuri jalur kritis"],
    body: [
      "A forward and backward pass computes start days, float and the critical path, and carries slip from late predecessors to the tasks that depend on them.",
      "Perhitungan maju dan mundur menghasilkan hari mulai, float, dan jalur kritis, lalu meneruskan keterlambatan pendahulu ke tugas yang bergantung padanya.",
    ],
  },
  {
    title: ["Score and explain", "Nilai dan jelaskan"],
    body: [
      "An XGBoost model scores each task's chance of finishing beyond its float and names the drivers behind it. 2,000 Monte Carlo runs turn task risk into project risk.",
      "Model XGBoost menilai peluang tiap tugas selesai melewati float-nya dan menyebut pemicunya. 2.000 simulasi Monte Carlo mengubah risiko tugas menjadi risiko proyek.",
    ],
  },
  {
    title: ["Sign off", "Pengesahan"],
    body: [
      "Recommended actions cite the SOP clause they rely on. A named supervisor authorizes or overrides each one, and every decision lands in the audit log.",
      "Tindakan yang disarankan mengutip klausul SOP yang menjadi dasarnya. Supervisor bernama menyetujui atau membatalkan tiap tindakan, dan semua keputusan tercatat di log audit.",
    ],
  },
];

export function Method() {
  const t = useT();
  const scene = useScene();
  const [step, setStep] = useState<number | null>(null);

  return (
    <section id="method" aria-labelledby="method-title" className="wrap pb-20 pt-20 lg:pt-28">
      <h2 id="method-title" className="title-2">
        {t("How a verdict is reached", "Bagaimana putusan dibuat")}
      </h2>
      <p className="lead">
        {t(
          "Trained on 4,149 real planned-versus-actual tasks from 251 public projects plus synthetic schedules. On 51 held-out real projects, MDIP ranks late tasks at ROC-AUC 0.79 versus 0.53 for rule-based scoring, tuned for early-warning coverage before downstream work cells stall.",
          "Dilatih dengan 4.149 tugas nyata (rencana vs. aktual) dari 251 proyek publik ditambah jadwal sintetis. Pada 51 proyek nyata yang tidak dipakai saat pelatihan, MDIP mengurutkan tugas terlambat dengan ROC-AUC 0,79 dibanding 0,53 untuk penilaian berbasis aturan, diatur untuk peringatan dini sebelum sel kerja hilir berhenti."
        )}
      </p>
      <Scene3D name="method" control={scene} onPick={(i) => setStep(Number(i))} className="mt-6 h-[380px] min-[720px]:h-[340px]" />
      <ol className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
        {METHOD.map(({ title, body }, i) => (
          <li key={title[0]} className={`rail border-l-4 border-t-0 py-1.5 pl-[18px] ${i % 2 ? "lg:mt-11" : ""}`}>
            <p aria-hidden="true" className="text-3xl font-bold leading-none text-stamp">
              {i + 1}
            </p>
            <h3 className="mt-3 text-lg font-semibold leading-snug">
              <button
                type="button"
                aria-pressed={step === i}
                onClick={() => {
                  setStep(i);
                  scene.select(i);
                }}
              >
                {t(...title)}
              </button>
            </h3>
            <p className="mt-2.5 text-sm text-ink-2">{t(...body)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
