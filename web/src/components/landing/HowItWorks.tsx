"use client";

import React, { useState } from "react";
import { useT } from "@/lib/i18n";
import { Scene3D, useScene } from "@/components/three/Scene3D";

type Pair = [string, string];

// The plain-language version of the method, for visitors who are not planners.
const STEPS: { title: Pair; body: Pair }[] = [
  {
    title: ["Upload the schedule", "Unggah jadwal"],
    body: ["The file the factory already uses: Excel, MS Project or Primavera.", "File yang sudah dipakai pabrik: Excel, MS Project, atau Primavera."],
  },
  {
    title: ["MDIP flags what may run late", "MDIP menandai yang bisa terlambat"],
    body: [
      "Like a maps app that warns you will be late before you leave, and tells you why.",
      "Seperti aplikasi peta yang memberi tahu Anda akan terlambat sebelum berangkat, lengkap dengan alasannya.",
    ],
  },
  {
    title: ["A supervisor decides", "Supervisor memutuskan"],
    body: ["Authorize or override the suggested fix. Every decision is recorded.", "Setujui atau batalkan saran perbaikannya. Setiap keputusan tercatat."],
  },
];

export function HowItWorks() {
  const t = useT();
  const scene = useScene();
  const [step, setStep] = useState<number | null>(null);

  return (
    <section aria-labelledby="how-title" className="wrap pb-20 pt-20 lg:pt-28">
      <h2 id="how-title" className="title-2">
        {t("How it works", "Cara kerjanya")}
      </h2>
      <Scene3D name="steps" control={scene} onPick={(i) => setStep(Number(i))} className="mt-5 h-[620px] min-[720px]:h-[330px]" />
      <ol className="grid gap-x-11 gap-y-9 md:grid-cols-3">
        {STEPS.map(({ title, body }, i) => (
          <li key={title[0]} className={`rail ${i === 1 ? "md:-translate-y-3.5" : ""}`}>
            <h3 className="text-xl font-semibold leading-snug">
              <button
                type="button"
                aria-pressed={step === i}
                onClick={() => {
                  setStep(i);
                  scene.select(i);
                }}
              >
                {i + 1}. {t(...title)}
              </button>
            </h3>
            <p className="mt-2.5 text-ink-2">{t(...body)}</p>
          </li>
        ))}
      </ol>
      <p className="mt-11 text-right">
        <a href="#inspection-title" className="textlink">
          {t("Try it on the example below", "Coba langsung pada contoh di bawah")}
        </a>
      </p>
    </section>
  );
}
