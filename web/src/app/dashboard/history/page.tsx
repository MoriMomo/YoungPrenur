"use client";

import React, { useEffect, useState } from "react";
import { useDashboard } from "@/features/workspace/dashboard-context";
import { Scene3D } from "@/components/three/Scene3D";
import { Button, LinkButton } from "@/components/ui/Button";
import { Cube } from "@/components/ui/Cube";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  fetchPredictionHistory,
  fetchPredictionVersion,
  type PredictionVersion,
  type PredictionVersionComparison,
} from "@/lib/api";
import { useT } from "@/lib/i18n";

const PAGE_SIZE = 50;
const MAX_ROWS = 200; // the API's own limit

const TRIGGERS: Record<PredictionVersion["trigger"], [string, string]> = {
  upload: ["Schedule uploaded", "Jadwal diunggah"],
  reset: ["Back to the sample schedule", "Kembali ke jadwal contoh"],
  retrain: ["Model retrained", "Model dilatih ulang"],
  sop_change: ["SOPs changed", "SOP berubah"],
};

const percent = (risk: number | undefined) => (risk === undefined ? "–" : `${Math.round(risk * 100)}%`);

function Change({ now, before, unit }: { now: number | null; before?: number | null; unit: string }) {
  if (now === null) return <>–</>;
  const diff = before === undefined || before === null ? 0 : Math.round((now - before) * 10) / 10;
  return (
    <>
      {now.toFixed(1)}
      {unit}
      {diff !== 0 && (
        <span className={diff > 0 ? "text-hold" : "text-pass"}>
          {" "}
          ({diff > 0 ? "+" : ""}
          {diff})
        </span>
      )}
    </>
  );
}

function VersionDetail({ versionId }: { versionId: string }) {
  const t = useT();
  const [data, setData] = useState<PredictionVersionComparison | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    fetchPredictionVersion(versionId).then((res) => {
      if (active) setData(res);
    });
    return () => {
      active = false;
    };
  }, [versionId]);

  if (data === undefined) return <p role="status" className="text-sm text-ink-2">{t("Loading…", "Memuat…")}</p>;
  if (data === null) {
    return (
      <p role="alert" className="text-sm text-hold">
        {t("Could not load this version. Close it and try again.", "Versi ini gagal dimuat. Tutup lalu coba lagi.")}
      </p>
    );
  }

  const { version, previous } = data;
  const fingerprints: [string, string | null, string | null | undefined][] = [
    [t("Schedule", "Jadwal"), version.schedule_hash, previous?.schedule_hash],
    ["SOP", version.sop_version_hash, previous?.sop_version_hash],
    ["Model", version.model_version, previous?.model_version],
  ];

  const now = new Map(version.tasks?.map((task) => [task.code, task]));
  const before = new Map(previous?.tasks?.map((task) => [task.code, task]));
  const comparable = Boolean(version.tasks && previous?.tasks);
  const rows = [...new Set([...now.keys(), ...before.keys()])]
    .map((code) => ({ code, now: now.get(code), before: before.get(code) }))
    .filter((row) => !comparable || row.now?.delay_risk !== row.before?.delay_risk)
    .sort((a, b) =>
      comparable
        ? Math.abs((b.now?.delay_risk ?? 0) - (b.before?.delay_risk ?? 0)) -
          Math.abs((a.now?.delay_risk ?? 0) - (a.before?.delay_risk ?? 0))
        : (b.now?.delay_risk ?? 0) - (a.now?.delay_risk ?? 0)
    );

  return (
    <div>
      <dl className="flex flex-wrap gap-x-12 gap-y-4 text-sm">
        {fingerprints.map(([label, hash, old]) => (
          <div key={label}>
            <dt className="text-ink-2">{label}</dt>
            <dd className="font-semibold">
              {hash?.slice(0, 8) ?? "–"}
              {previous && hash !== old && (
                <span className="block font-normal text-warn">
                  {t("was", "sebelumnya")} {old?.slice(0, 8) ?? "–"}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>

      {!version.tasks ? (
        <p className="mt-6 text-sm text-ink-2">
          {t("This version was recorded before per-task predictions were kept.", "Versi ini dicatat sebelum prediksi per tugas disimpan.")}
        </p>
      ) : comparable && rows.length === 0 ? (
        <p className="mt-6 text-sm text-ink-2">
          {t("No task risk changed from the version before.", "Tidak ada risiko tugas yang berubah dari versi sebelumnya.")}
        </p>
      ) : (
        <div className="mt-6 max-h-[28rem] overflow-y-auto">
          <table className="plain tabular">
            <caption className="pb-4 text-left font-semibold">
              {comparable
                ? t(`${rows.length} tasks with a different risk`, `${rows.length} tugas dengan risiko berbeda`)
                : t("Delay risk of each task", "Risiko terlambat tiap tugas")}
            </caption>
            <thead>
              <tr>
                <th scope="col">{t("Task", "Tugas")}</th>
                {comparable && <th scope="col">{t("Before", "Sebelum")}</th>}
                <th scope="col">{comparable ? t("After", "Sesudah") : t("Risk", "Risiko")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const rose = (row.now?.delay_risk ?? 0) > (row.before?.delay_risk ?? 0);
                return (
                  <tr key={row.code}>
                    <td data-wide>
                      <b className="text-stamp-deep">{row.code}</b> {(row.now ?? row.before)?.task}
                    </td>
                    {comparable && (
                      <td data-label={t("Before", "Sebelum")} className="whitespace-nowrap text-ink-2">
                        {row.before ? percent(row.before.delay_risk) : t("new task", "tugas baru")}
                      </td>
                    )}
                    <td
                      data-label={comparable ? t("After", "Sesudah") : t("Risk", "Risiko")}
                      className={`whitespace-nowrap font-bold ${!comparable || !row.now ? "" : rose ? "text-hold" : "text-pass"}`}
                    >
                      {row.now ? percent(row.now.delay_risk) : t("removed", "dihapus")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function HistoryPage() {
  const { userId } = useDashboard();
  const t = useT();
  const [versions, setVersions] = useState<PredictionVersion[] | null | undefined>(undefined);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchPredictionHistory(limit).then((rows) => {
      if (active) setVersions(rows);
    });
    return () => {
      active = false;
    };
  }, [userId, limit]);

  return (
    <>
      <PageHeader
        title={t("Prediction history", "Riwayat prediksi")}
        description={t(
          "Every time the schedule, the SOPs or the model changes, the prediction is saved here. Saved entries cannot be edited.",
          "Setiap kali jadwal, SOP, atau model berubah, prediksinya disimpan di sini. Catatan yang tersimpan tidak bisa diubah."
        )}
      />

      {versions === undefined ? (
        <p role="status" className="mt-14 flex items-center gap-4 text-ink-2">
          <Cube busy className="ml-1" />
          {t("Loading the history…", "Memuat riwayat…")}
        </p>
      ) : !versions || versions.length === 0 ? (
        <div className="py-10 text-center">
          <Scene3D name="ledger" params={{ n: 0 }} className="h-[190px]" />
          <h2 className="text-xl font-bold">
            {versions ? t("Nothing recorded yet", "Belum ada catatan") : t("The history could not be loaded", "Riwayat gagal dimuat")}
          </h2>
          <p className="mx-auto mb-6 mt-2 max-w-[48ch] text-ink-2">
            {versions
              ? t("Upload a schedule to save the first prediction.", "Unggah jadwal untuk menyimpan prediksi pertama.")
              : t("Check that the MDIP service is running, then reload the page.", "Pastikan layanan MDIP berjalan, lalu muat ulang halaman.")}
          </p>
          {versions ? (
            <LinkButton href="/dashboard/scheduler">{t("Open scheduler", "Buka penjadwal")}</LinkButton>
          ) : (
            <Button onClick={() => window.location.reload()}>{t("Reload page", "Muat ulang halaman")}</Button>
          )}
        </div>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-x-9 gap-y-3">
            <Scene3D name="ledger" introKey={versions.length} params={{ n: versions.length }} className="h-[190px] !w-[260px] shrink-0" />
            <p className="flex-1 basis-[260px]">
              <b className="tabular mr-2.5 text-[46px] leading-none">{versions.length}</b>
              {versions.length === limit ? t("latest predictions", "prediksi terbaru") : t("saved predictions", "prediksi tersimpan")}
            </p>
          </div>
          <ul className="mt-6 border-b border-rule">
            {versions.map((version, index) => {
              const previous = versions[index + 1];
              const open = openId === version.version_id;
              const same = version.trigger === "upload" && previous?.schedule_hash === version.schedule_hash;
              const figures = [
                [
                  t("Deadline risk", "Risiko tenggat"),
                  <Change key="risk" now={version.overall_delay_probability} before={previous?.overall_delay_probability} unit="%" />,
                ],
                [
                  t("Expected delay", "Perkiraan mundur"),
                  <Change key="slip" now={version.p50_slippage_days} before={previous?.p50_slippage_days} unit={t(" days", " hari")} />,
                ],
                [t("High-risk tasks", "Tugas berisiko tinggi"), `${version.high_risk_count} / ${version.task_count}`],
              ] as const;
              return (
                <li key={version.version_id} className="border-t border-rule">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : version.version_id)}
                    className="group grid w-full cursor-pointer grid-cols-[1fr_auto] gap-x-7 gap-y-1 px-1 py-6 text-left transition-colors hover:bg-paper lg:grid-cols-[190px_1fr_auto]"
                  >
                    <span className="col-start-1 text-sm text-ink-2">
                      {new Date(version.created_at).toLocaleString(t("en-GB", "id-ID"), { dateStyle: "medium", timeStyle: "short" })}
                    </span>
                    <span className="col-start-1 min-w-0 lg:col-start-2 lg:row-start-1">
                      <b className="block text-lg font-semibold leading-snug">
                        {same ? t("Same schedule uploaded again", "Jadwal yang sama diunggah lagi") : t(...TRIGGERS[version.trigger])}
                      </b>
                      {version.project_name && <span className="block truncate text-sm text-ink-2">{version.project_name}</span>}
                      <span className="tabular mt-2.5 flex flex-wrap gap-x-9 gap-y-1.5 text-sm">
                        {figures.map(([label, value]) => (
                          <span key={label}>
                            <span className="text-ink-2">{label}</span> <b className="whitespace-nowrap font-semibold">{value}</b>
                          </span>
                        ))}
                      </span>
                    </span>
                    <Cube className="col-start-2 row-span-2 row-start-1 mr-4 mt-3 lg:col-start-3 lg:row-span-1" />
                  </button>
                  {open && (
                    <div className="animate-open pb-9 pl-1 pt-2 lg:pl-[218px]">
                      <VersionDetail versionId={version.version_id} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {versions.length === limit && limit < MAX_ROWS && (
            <Button variant="secondary" className="mt-7" onClick={() => setLimit(MAX_ROWS)}>
              {t("Show older entries", "Tampilkan catatan lama")}
            </Button>
          )}
        </>
      )}
    </>
  );
}
