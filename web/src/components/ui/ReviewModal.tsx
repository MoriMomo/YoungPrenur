"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { DecisionAction } from "@/types";
import { X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useT } from "@/lib/i18n";

interface ReviewModalProps {
  action: DecisionAction | null;
  onClose: () => void;
  onSubmitDecision: (
    actionId: string,
    decision: "AUTHORIZED" | "OVERRIDDEN",
    notes: string
  ) => Promise<void>;
}

export const ReviewModal: React.FC<ReviewModalProps> = ({
  action,
  onClose,
  onSubmitDecision,
}) => {
  const t = useT();
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && action) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [action, onClose]);

  if (!action) return null;

  const checklist = action.checklist || [
    t("Confirm telemetry and physical inventory match source records", "Pastikan telemetri dan stok fisik cocok dengan catatan sumber"),
    action.sourceDoc
      ? t(`Verify compliance with ${action.sourceDoc}`, `Verifikasi kepatuhan terhadap ${action.sourceDoc}`)
      : t("Verify compliance against your uploaded plant SOPs", "Verifikasi kepatuhan terhadap SOP pabrik yang Anda unggah"),
  ];

  const submit = async (decision: "AUTHORIZED" | "OVERRIDDEN") => {
    if (saving) return;
    if (decision === "OVERRIDDEN" && !notes.trim()) {
      setErrorMsg(t("Enter an override reason.", "Masukkan alasan pembatalan."));
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      await onSubmitDecision(action.id, decision, notes.trim());
      setNotes("");
      setCheckedItems({});
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : t("Could not confirm that the review was saved.", "Tidak dapat memastikan tinjauan tersimpan."));
    } finally {
      setSaving(false);
    }
  };

  const status = action.status === "overridden" ? t("Overridden", "Dibatalkan") : t("Authorized", "Disetujui");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-[680px] animate-open flex-col overflow-hidden rounded-2xl bg-sheet shadow-2xl">
        <div className="flex items-start justify-between gap-6 px-6 pb-5 pt-6 sm:px-9 sm:pt-8">
          <div>
            <h2 id="review-modal-title" className="section-title">
              {action.title}
            </h2>
            <p className="mt-1.5 text-sm text-ink-2">
              {t("Your decision is recorded with your name and role.", "Keputusan Anda dicatat beserta nama dan peran Anda.")}
            </p>
          </div>
          <button type="button" onClick={onClose} className="-mr-2 cursor-pointer rounded-md p-2 text-ink-2 hover:bg-sheet-sunk hover:text-ink" aria-label={t("Close review dialog", "Tutup dialog tinjauan")}>
            <X className="size-6" />
          </button>
        </div>

        <div className="space-y-6 overflow-y-auto border-y-2 border-rule px-6 py-6 text-sm sm:px-9">
          <dl className="space-y-5 [&_dt]:font-semibold [&_dt]:text-stamp-deep">
            <div>
              <dt>{t("Why this is suggested", "Mengapa ini disarankan")}</dt>
              <dd className="mt-1 text-base">{action.description}</dd>
            </div>
            <div>
              <dt>{t("Expected effect on the milestone", "Perkiraan dampak pada milestone")}</dt>
              <dd className="mt-1 font-semibold text-pass">{action.impact}</dd>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <dt>{t("Action owner", "Pemilik tindakan")}</dt>
                <dd className="mt-1">{t(action.owner)}</dd>
              </div>
              <div>
                <dt>{t("Due", "Batas waktu")}</dt>
                <dd className="mt-1">{t(action.due)}</dd>
              </div>
            </div>
            <div>
              <dt>{t("SOP it relies on", "SOP yang menjadi dasar")}</dt>
              <dd className="mt-1">
                <Link
                  href={action.sourceDoc ? `/dashboard/knowledge?doc=${encodeURIComponent(action.sourceDoc)}` : "/dashboard/knowledge"}
                  onClick={onClose}
                  className="textlink"
                >
                  {action.sourceDoc || t("None yet. Upload an SOP", "Belum ada. Unggah SOP")}
                </Link>
              </dd>
            </div>
          </dl>

          <fieldset>
            <legend className="font-semibold text-stamp-deep">{t("Check before you decide", "Periksa sebelum memutuskan")}</legend>
            {checklist.map((item, idx) => (
              <label key={idx} className="mt-3 flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={!!checkedItems[idx]}
                  onChange={(e) => setCheckedItems((prev) => ({ ...prev, [idx]: e.target.checked }))}
                  className="mt-0.5 size-5 shrink-0 cursor-pointer accent-stamp"
                />
                {item}
              </label>
            ))}
          </fieldset>

          <div>
            <label htmlFor="hitl-notes" className="mb-2 block font-semibold">
              {t("Note (required to override)", "Catatan (wajib untuk membatalkan)")}
            </label>
            <textarea
              id="hitl-notes"
              rows={2}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              aria-invalid={Boolean(errorMsg)}
              placeholder={t("Write your reason", "Tulis alasan Anda")}
              className="field"
            />
            {errorMsg && (
              <p role="alert" className="mt-2 font-semibold text-hold">
                {errorMsg}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 px-6 pb-7 pt-5 sm:px-9">
          <p aria-live="polite" className="text-sm text-ink-2">
            {action.flagged
              ? t(`Recorded: ${status}`, `Tercatat: ${status}`)
              : saving
                ? t("Saving review…", "Menyimpan tinjauan…")
                : t("Waiting for a supervisor", "Menunggu supervisor")}
          </p>
          <div className="flex gap-4">
            <Button variant="secondary" onClick={() => void submit("OVERRIDDEN")} disabled={action.flagged || saving}>
              {t("Override", "Batalkan")}
            </Button>
            <Button onClick={() => void submit("AUTHORIZED")} disabled={action.flagged || saving}>
              {t("Authorize", "Setujui")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
