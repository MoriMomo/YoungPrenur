import React from "react";
import Link from "next/link";
import { useT } from "@/lib/i18n";
import { TONE_TEXT } from "@/components/ui/Verdict";
import { InspectionRow, reasonText, verdictFor } from "./inspection";

type T = ReturnType<typeof useT>;

type DrawerCopy = {
  heading: string;
  footnote: string;
  /** Why it is not worse: shown under the drivers (green for pass/complete, muted for watch). */
  note: string | null;
  next: string;
  cta: { label: string; href: string };
};

/** Verdict-specific wording for the drawer; upstream slip is only mentioned when it is known. */
function drawerCopy(row: InspectionRow, t: T): DrawerCopy {
  const { tone } = verdictFor(row);
  const pct = row.risk === null ? 0 : Math.round(row.risk * 100);
  const overrun = Math.max(0, row.forecast - row.planned);
  const upstream = row.upstreamSlip ?? 0;
  const wc = row.workCenter || t("the assigned work station", "stasiun kerja yang ditugaskan");
  const d = t("d", "h");
  const onPlan = t(`Duration on plan (${row.planned} d → ${row.forecast} d)`, `Durasi sesuai rencana (${row.planned} h → ${row.forecast} h)`);
  const shap = t("Biggest reason first", "Alasan terbesar di urutan pertama");
  const scheduler = "/dashboard/scheduler";

  if (row.done) {
    return {
      heading: t("Completion record", "Catatan penyelesaian"),
      footnote: t("Closed, no longer scored for delay", "Ditutup, tidak lagi dinilai risiko keterlambatannya"),
      note:
        overrun > 0
          ? t(
              `Finished +${overrun} d over plan (${row.planned} d → ${row.forecast} d)`,
              `Selesai +${overrun} h melebihi rencana (${row.planned} h → ${row.forecast} h)`
            )
          : t(`Finished on plan (${row.planned} d)`, `Selesai sesuai rencana (${row.planned} h)`),
      next: t(
        "Its actual duration is used in every simulation, so any extra time still pushes the tasks after it. The decisions around it stay in the audit log.",
        "Durasi aktualnya dipakai di setiap simulasi, jadi kelebihan waktunya tetap mendorong tugas sesudahnya. Keputusan terkait tetap tersimpan di log audit."
      ),
      cta: { label: t("View audit trail", "Lihat jejak audit"), href: "/dashboard" },
    };
  }
  if (tone === "hold") {
    return {
      heading: t(`Main reasons for the risk (${pct}%)`, `Alasan utama risiko (${pct}%)`),
      footnote: shap,
      note: null,
      next:
        overrun > 0
          ? t(
              `A supervisor needs to sign off. Check whether ${wc} can win back ${overrun} ${overrun === 1 ? "day" : "days"} by reordering work or overtime, or approve a new schedule.`,
              `Perlu persetujuan supervisor. Pastikan apakah ${wc} bisa mengejar ${overrun} hari lewat urutan kerja baru atau lembur, atau setujui jadwal baru.`
            )
          : upstream > 0
            ? t(
                `Pushed +${upstream} d late by earlier tasks. Hold the ${wc} start or speed up the handover from the task before it, before work stops.`,
                `Terdorong +${upstream} ${d} oleh tugas sebelumnya. Tahan mulainya ${wc} atau percepat serah terima dari tugas sebelumnya, sebelum pekerjaan berhenti.`
              )
            : t(
                `A supervisor needs to sign off. Check ${wc} capacity and the handover from the task before it before the next shift update.`,
                `Perlu persetujuan supervisor. Periksa kapasitas ${wc} dan serah terima dari tugas sebelumnya sebelum pembaruan shift berikutnya.`
              ),
      cta: { label: t("Review intervention in scheduler", "Tinjau intervensi di penjadwal"), href: scheduler },
    };
  }
  if (tone === "warn") {
    return {
      heading: t(`Reasons to watch (${pct}%)`, `Alasan yang perlu dipantau (${pct}%)`),
      footnote: shap,
      note: overrun === 0 ? onPlan : null,
      next: t(
        `Delay risk is rising, but nothing has stopped yet. Check ${wc} capacity and whether the task before it is ready before the next schedule upload, so this does not become a hold.`,
        `Risiko terlambat naik, tapi belum ada yang berhenti. Periksa kapasitas ${wc} dan kesiapan tugas sebelumnya sebelum unggahan jadwal berikutnya, agar tidak menjadi tahan.`
      ),
      cta: { label: t("Check spare time in the scheduler", "Periksa cadangan waktu di penjadwal"), href: scheduler },
    };
  }
  const drivers = row.drivers?.length ?? 0;
  return {
    heading:
      drivers > 0
        ? t(`Small remaining risks (${pct}%)`, `Risiko kecil yang tersisa (${pct}%)`)
        : t(`Low delay risk (${pct}%)`, `Risiko terlambat rendah (${pct}%)`),
    footnote:
      drivers > 0
        ? t("Too small to raise an alert", "Terlalu kecil untuk memicu peringatan")
        : t("Nothing large enough to raise an alert", "Tidak ada yang cukup besar untuk memicu peringatan"),
    note: overrun === 0 ? onPlan : row.float ? t(`${row.float} d of spare time`, `Cadangan waktu ${row.float} h`) : null,
    next:
      row.critical && upstream > 0
        ? t(
            `Its own duration is on plan (${row.planned} d), but it can only start once +${upstream} d of delay in earlier tasks is cleared. No action on ${wc} yet; it is checked again on the next upload.`,
            `Durasinya sendiri sesuai rencana (${row.planned} h), tetapi baru bisa mulai setelah keterlambatan +${upstream} h di tugas sebelumnya selesai. Belum perlu tindakan di ${wc}; tugas diperiksa ulang pada unggahan berikutnya.`
          )
        : t(
            "Running to plan. It stays on the active schedule and is checked again automatically on the next upload.",
            "Berjalan sesuai rencana. Tugas tetap di jadwal aktif dan diperiksa ulang otomatis pada unggahan berikutnya."
          ),
    cta: { label: t("Open in the scheduler", "Buka di penjadwal"), href: scheduler },
  };
}

export type SopQuote = { code: string; clause?: string; text?: string };

/** Why a task got its verdict: the schedule facts, the model's reasons and the next step. */
export function InspectionDetail({
  row,
  sop,
  className = "",
  brief = false,
  children,
}: {
  row: InspectionRow;
  sop?: SopQuote;
  className?: string;
  /** Only the reasons and the next step, without the schedule facts. */
  brief?: boolean;
  /** Controls for deciding on the task; a link to the scheduler takes their place when there are none. */
  children?: React.ReactNode;
}) {
  const t = useT();
  const { tone } = verdictFor(row);
  const copy = drawerCopy(row, t);
  const overrun = row.forecast - row.planned;
  const drivers = row.done ? [] : (row.drivers ?? []).slice(0, tone === "pass" ? 2 : 3);
  const positive = row.done || tone === "pass";
  const d = t("d", "h");

  const facts: { label: string; value: string; big?: boolean; late?: boolean }[] = [
    {
      label: t("Planned to forecast", "Rencana ke prakiraan"),
      value: t(`${row.planned} to ${row.forecast} days`, `${row.planned} ke ${row.forecast} hari`),
      big: true,
    },
    { label: t("Extra time", "Tambahan waktu"), value: overrun > 0 ? `+${overrun} ${d}` : t("none", "tidak ada"), late: overrun > 0 },
    { label: t("Starts on", "Mulai pada"), value: t(`day ${row.start}`, `hari ${row.start}`) },
    ...(row.upstreamSlip ? [{ label: t("Pushed by earlier tasks", "Terdorong tugas sebelumnya"), value: `+${row.upstreamSlip} ${d}` }] : []),
    { label: t("Spare time", "Cadangan waktu"), value: row.float === null ? "n/a" : `${row.float} ${d}` },
    { label: t("Sets the finish date", "Menentukan tanggal selesai"), value: row.critical ? t("yes", "ya") : t("no", "tidak") },
    ...(row.workCenter ? [{ label: t("Work station", "Stasiun kerja"), value: t(row.workCenter) }] : []),
  ];

  return (
    // Sized by its container: the dashboard column is narrower than the landing page.
    <div className={`@container ${className}`}>
      <div className={`grid gap-x-11 gap-y-9 ${brief ? "@2xl:grid-cols-[1fr_1.6fr]" : "@2xl:grid-cols-2 @min-[60rem]:grid-cols-[1.05fr_1fr_1.35fr]"}`}>
        {!brief && (
          <div>
            <h4 className="text-base font-semibold text-stamp-deep">{t("Schedule facts", "Fakta jadwal")}</h4>
            <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-4">
              {facts.map((f) => (
                <div key={f.label} className="flex flex-col-reverse justify-end">
                  <dt className="text-sm text-ink-2">{f.label}</dt>
                  <dd className={`tabular font-semibold leading-tight ${f.big ? "text-[30px]" : "text-xl"} ${f.late ? "text-hold" : ""}`}>{f.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        <div>
          <h4 className="text-base font-semibold text-stamp-deep">{copy.heading}</h4>
          {drivers.length > 0 && (
            <ol className="mt-3 space-y-2.5">
              {drivers.map((dr, i) => (
                <li key={dr} className={i === 0 ? `text-xl font-semibold ${TONE_TEXT[tone]}` : "text-base"}>
                  {reasonText(dr, t)}
                </li>
              ))}
            </ol>
          )}
          {copy.note && <p className={`mt-3 text-base font-semibold ${positive ? "text-pass" : "text-ink-2"}`}>{copy.note}</p>}
          <p className="mt-3 text-sm text-ink-2">{copy.footnote}</p>
        </div>

        <div className={brief ? "" : "@2xl:@max-[60rem]:col-span-2"}>
          <h4 className="text-base font-semibold text-stamp-deep">{t("What happens next", "Langkah berikutnya")}</h4>
          <p className="mt-3 text-base">{copy.next}</p>

          {sop && (
            <figure className="mt-5 border-l-4 border-stamp pl-5">
              {sop.text && <blockquote className="text-base">“{sop.text}”</blockquote>}
              <figcaption className="mt-2 text-sm text-ink-2">
                <b className="font-semibold text-ink">{sop.code}</b> {sop.clause}
              </figcaption>
            </figure>
          )}

          {children ?? (
            <Link href={copy.cta.href} className="textlink mt-5 inline-block">
              {copy.cta.label}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
