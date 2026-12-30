"use client";

import React from "react";
import { Button, LinkButton } from "@/components/ui/Button";
import { useT } from "@/lib/i18n";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useT();
  return (
    <main className="wrap flex min-h-screen flex-col justify-center py-16">
      <h1 className="title-2 max-w-[18ch]">{t("This page stopped working", "Halaman ini berhenti bekerja")}</h1>
      <p className="lead mt-5 max-w-[52ch]">
        {t("Your saved data is not affected. Try again, or go back to the start page.", "Data tersimpan Anda tidak terpengaruh. Coba lagi, atau kembali ke halaman awal.")}
      </p>
      {error?.digest && (
        <p className="tabular mt-4 text-sm text-ink-2">
          {t("Error code", "Kode galat")} {error.digest}
        </p>
      )}
      <div className="mt-8 flex flex-wrap gap-4">
        <Button onClick={reset}>{t("Try again", "Coba lagi")}</Button>
        <LinkButton href="/" variant="secondary">
          {t("Go to start page", "Ke halaman awal")}
        </LinkButton>
      </div>
    </main>
  );
}
