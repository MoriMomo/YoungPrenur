import React from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { KNOWLEDGE_DOCS } from "@/lib/mock-data";
import { Decision, InspectionRow, verdictFor } from "./inspection";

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
      footnote: t("Closed · excluded from active delay scoring", "Ditutup · tidak lagi dinilai risiko keterlambatannya"),
      note:
        overrun > 0
          ? t(`Finished +${overrun} d over plan (${row.planned} d → ${row.forecast} d)`, `Selesai +${overrun} h melebihi rencana (${row.planned} h → ${row.forecast} h)`)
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
      heading: t(`Main reasons for the risk · ${pct}%`, `Alasan utama risiko · ${pct}%`),
      footnote: shap,
      note: null,
      next:
        overrun > 0
          ? t(
              `A supervisor needs to sign off. Check whether ${wc} can win back +${overrun} d by reordering work or overtime, or approve a new schedule.`,
              `Perlu persetujuan supervisor. Pastikan apakah ${wc} bisa mengejar +${overrun} ${d} lewat urutan kerja baru atau lembur, atau setujui jadwal baru.`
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
      heading: t(`Reasons to watch · ${pct}%`, `Alasan yang perlu dipantau · ${pct}%`),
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
    heading: drivers > 0 ? t(`Small remaining risks · ${pct}%`, `Risiko kecil yang tersisa · ${pct}%`) : t(`Low delay risk · ${pct}%`, `Risiko terlambat rendah · ${pct}%`),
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

/** The drawer under an inspection row: the schedule facts and model drivers behind its verdict. */
export function InspectionDetail({
  row,
  id,
  decision,
  onDecide,
}: {
  row: InspectionRow;
  id: string;
  decision?: Decision;
  onDecide?: (decision: Decision) => void;
}) {
  const t = useT();
  const { tone } = verdictFor(row);
  const copy = drawerCopy(row, t);
  const overrun = row.forecast - row.planned;
  const drivers = row.done ? [] : (row.drivers ?? []).slice(0, tone === "pass" ? 2 : 3);
  const positive = row.done || tone === "pass";
  const d = t("d", "h");
  const actionable = !row.done && (tone === "hold" || tone === "warn");
  // The clause text comes from the sample knowledge base; record content is not translated.
  const sop = row.sop && {
    ...row.sop,
    text: KNOWLEDGE_DOCS.find((doc) => doc.code === row.sop?.code)?.sections.find((s) => s.clause === row.sop?.clause)?.content,
  };

  return (
    <div id={id} className="grid gap-5 border-l-2 border-stamp bg-paper px-4 py-4 text-sm sm:grid-cols-3 sm:px-5">
      <div>
        <p className="text-xs font-medium text-ink-3">{t("Schedule facts", "Fakta jadwal")}</p>
        <dl className="mt-2 space-y-1.5 text-ink-2 [&_dd]:font-mono-numbers [&_dd]:text-ink [&>div]:flex [&>div]:justify-between [&>div]:gap-3">
          <div>
            <dt>{t("Starts on", "Mulai pada")}</dt>
            <dd>{t(`day ${row.start}`, `hari ${row.start}`)}</dd>
          </div>
          <div>
            <dt>{t("Planned → forecast", "Rencana → prakiraan")}</dt>
            <dd>
              {row.planned} {d} → {row.forecast} {d}
            </dd>
          </div>
          <div>
            <dt>{t("Extra time", "Tambahan waktu")}</dt>
            <dd className={overrun > 0 ? "font-semibold text-hold" : ""}>{overrun > 0 ? `+${overrun} ${d}` : t("none", "tidak ada")}</dd>
          </div>
          {row.upstreamSlip ? (
            <div>
              <dt>{t("Pushed by earlier tasks", "Terdorong tugas sebelumnya")}</dt>
              <dd>
                +{row.upstreamSlip} {d}
              </dd>
            </div>
          ) : null}
          <div>
            <dt>{t("Spare time", "Cadangan waktu")}</dt>
            <dd>{row.float === null ? "n/a" : `${row.float} ${d}`}</dd>
          </div>
          <div>
            <dt>{t("Sets the finish date", "Menentukan tanggal selesai")}</dt>
            <dd>{row.critical ? t("yes", "ya") : t("no", "tidak")}</dd>
          </div>
          {row.workCenter && (
            <div>
              <dt>{t("Work station", "Stasiun kerja")}</dt>
              <dd>{t(row.workCenter)}</dd>
            </div>
          )}
        </dl>
      </div>

      <div>
        <p className="text-xs font-medium text-ink-3">{copy.heading}</p>
        {drivers.length > 0 && (
          <ol className="mt-2 space-y-1.5">
            {drivers.map((dr, i) => (
              <li key={dr} className="flex gap-2.5 text-ink">
                <span className="font-mono-numbers text-xs leading-5 text-ink-3">{String(i + 1).padStart(2, "0")}</span>
                {t(dr)}
              </li>
            ))}
          </ol>
        )}
        <p className="mt-2 text-xs text-ink-3">{copy.footnote}</p>
        {copy.note && (
          <p className={`mt-2 flex items-center gap-1.5 text-xs font-medium ${positive ? "text-pass" : "text-ink-2"}`}>
            {positive && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />}
            {copy.note}
          </p>
        )}
      </div>

      <div>
        <p className="text-xs font-medium text-ink-3">{t("What happens next", "Langkah berikutnya")}</p>
        <p className="mt-2 leading-relaxed text-ink-2">{copy.next}</p>

        {sop && (
          <blockquote className="mt-3 border-l-2 border-stamp-line bg-sheet px-3 py-2 text-xs leading-relaxed text-ink-2">
            <span className="font-mono-numbers font-medium text-stamp">{sop.code}</span> · {sop.clause}
            {sop.text && <span className="mt-1 block text-ink-3">“{sop.text}”</span>}
          </blockquote>
        )}

        {actionable && onDecide ? (
          decision ? (
            <p
              role="status"
              className={`animate-stamp mt-3 inline-block border-2 px-2.5 py-1 font-display text-sm font-bold uppercase ${
                decision === "authorized" ? "border-pass text-pass" : "border-ink-3 text-ink-2"
              }`}
            >
              {decision === "authorized" ? t("Authorized", "Disetujui") : t("Overridden", "Dibatalkan")}
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => onDecide("authorized")}>
                {t("Authorize", "Setujui")}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => onDecide("overridden")}>
                {t("Override", "Batalkan")}
              </Button>
              <Link
                href="/dashboard/copilot"
                className="inline-flex items-center gap-1 py-1 text-sm font-medium text-stamp hover:text-stamp-deep hover:underline"
              >
                {t("Ask Copilot", "Tanya Copilot")}
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </Link>
            </div>
          )
        ) : (
          <Link
            href={copy.cta.href}
            className="mt-2 inline-flex items-center gap-1 py-1 text-sm font-medium text-stamp hover:text-stamp-deep hover:underline"
          >
            {copy.cta.label}
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </Link>
        )}
        {actionable && onDecide && (
          <p className="mt-2 text-xs text-ink-3">
            {t(
              "A preview on this page. In the dashboard, each decision is saved to the audit log with your name and role.",
              "Pratinjau di halaman ini. Di dasbor, setiap keputusan disimpan di log audit beserta nama dan peran Anda."
            )}
          </p>
        )}
      </div>
    </div>
  );
}
