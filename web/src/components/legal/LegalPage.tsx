"use client";

import React from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { useT } from "@/lib/i18n";

/** Shared shell for the security, privacy and terms pages: each heading beside its own text. */
export function LegalPage({
  title,
  intro,
  updated,
  draft = false,
  en,
  id,
}: {
  title: [string, string];
  intro: [string, string];
  updated: [string, string];
  /** Marks text that has not been reviewed by a lawyer yet. */
  draft?: boolean;
  /** The page body in English and in Bahasa Indonesia. */
  en: React.ReactNode;
  id: React.ReactNode;
}) {
  const t = useT();
  return (
    <>
      <Navbar />
      <main className="wrap pb-16 pt-8">
        <h1 className="title-1">{t(...title)}</h1>
        <p className="lead">{t(...intro)}</p>
        {draft && (
          <p role="note" className="mt-6 max-w-[62ch] font-semibold text-warn">
            {t(
              "Draft pending legal review. This text describes how MDIP works today but is not yet a binding agreement.",
              "Draf menunggu tinjauan hukum. Teks ini menjelaskan cara kerja MDIP saat ini, tetapi belum menjadi perjanjian yang mengikat."
            )}
          </p>
        )}
        <p className="mt-3 text-sm text-ink-2">
          {t("Last updated", "Terakhir diperbarui")} {t(...updated)}
        </p>
        <div className="legal">{t(en, id)}</div>
      </main>
      <Footer />
    </>
  );
}
