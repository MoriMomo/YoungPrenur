"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { Verdict } from "@/components/ui/Verdict";
import { useDashboard } from "@/features/workspace/dashboard-context";
import { useT } from "@/lib/i18n";

const noopSubscribe = () => () => {};

/** First-run guide on the overview: three steps that tick themselves off, hidden for good once all are done. */
export function StartHere({ hasSchedule }: { hasSchedule: boolean }) {
  const t = useT();
  const { userId, knowledgeDocs, chatMessages, askCopilotWithPrompt } = useDashboard();
  const key = `mdip-onboarded-${userId ?? "guest"}`;
  // The Copilot step is only known for this session, so finishing is remembered in the browser.
  const finishedBefore = useSyncExternalStore(
    noopSubscribe,
    () => {
      try {
        return window.localStorage.getItem(key) === "1";
      } catch {
        return false;
      }
    },
    () => true
  );

  const steps = [
    {
      done: hasSchedule,
      label: t("Upload a schedule", "Unggah jadwal"),
      hint: t("CSV, Excel, Primavera P6 or MS Project export", "Ekspor CSV, Excel, Primavera P6, atau MS Project"),
      action: <Link href="/dashboard/scheduler" className="textlink">{t("Open the scheduler", "Buka penjadwal")}</Link>,
    },
    {
      done: knowledgeDocs.length > 0,
      label: t("Add your SOPs", "Tambahkan SOP Anda"),
      hint: t("Upload your own or load the sample plant SOPs", "Unggah milik Anda atau muat SOP contoh pabrik"),
      action: <Link href="/dashboard/knowledge" className="textlink">{t("Open SOP knowledge", "Buka pengetahuan SOP")}</Link>,
    },
    {
      done: chatMessages.some((m) => m.sender === "you"),
      label: t("Ask Copilot a question", "Tanyakan sesuatu ke Copilot"),
      hint: t("It answers from your SOPs and schedule, with citations", "Copilot menjawab dari SOP dan jadwal Anda, dengan kutipan"),
      action: (
        <button
          type="button"
          className="textlink"
          onClick={() => void askCopilotWithPrompt(t("What needs attention first today?", "Apa yang paling perlu diperhatikan hari ini?"))}
        >
          {t("Ask a first question", "Ajukan pertanyaan pertama")}
        </button>
      ),
    },
  ];
  const allDone = steps.every((s) => s.done);

  useEffect(() => {
    if (!allDone) return;
    try {
      window.localStorage.setItem(key, "1");
    } catch {
      // Private mode: the guide may show again next visit.
    }
  }, [allDone, key]);

  if (finishedBefore || allDone) return null;

  return (
    <section aria-labelledby="start-here-title" className="mt-9 rounded-xl bg-sheet-sunk px-6 py-7 sm:px-9 sm:py-8">
      <h2 id="start-here-title" className="text-xl font-bold">
        {t("Start here", "Mulai di sini")}
      </h2>
      <ol className="mt-5 grid gap-x-10 gap-y-7 md:grid-cols-3">
        {steps.map((step, i) => (
          <li key={i} className={`border-t-4 pt-3.5 transition-colors ${step.done ? "border-pass" : "border-rule-strong"}`}>
            <p className="font-semibold">
              {i + 1}. {step.label}
            </p>
            <p className="mt-0.5 text-sm text-ink-2">{step.hint}</p>
            <div className="mt-2.5 text-sm">{step.done ? <Verdict tone="pass">{t("Done", "Selesai")}</Verdict> : step.action}</div>
          </li>
        ))}
      </ol>
    </section>
  );
}
