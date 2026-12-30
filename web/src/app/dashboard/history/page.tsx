"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useDashboard } from "@/features/workspace/dashboard-context";
import { Button } from "@/components/ui/Button";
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
        <span className={`ml-1.5 ${diff > 0 ? "text-hold" : "text-pass"}`}>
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

  if (data === undefined) return <p className="text-xs text-ink-2">{t("Loading…", "Memuat…")}</p>;
  if (data === null) {
    return (
      <p className="text-xs text-hold">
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
    <div className="space-y-4">
      <dl className="flex flex-wrap gap-x-8 gap-y-3 text-xs">
        {fingerprints.map(([label, hash, old]) => (
          <div key={label}>
            <dt className="text-ink-2">{label}</dt>
            <dd className="font-mono-numbers text-ink">
              {hash?.slice(0, 8) ?? "–"}
              {previous && hash !== old && (
                <span className="ml-1.5 text-warn">
                  {t("changed from", "berubah dari")} {old?.slice(0, 8) ?? "–"}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>

      {!version.tasks ? (
        <p className="text-xs text-ink-2">
          {t(
            "This version was recorded before per-task predictions were kept.",
            "Versi ini dicatat sebelum prediksi per tugas disimpan."
          )}
        </p>
      ) : comparable && rows.length === 0 ? (
        <p className="text-xs text-ink-2">
          {t("No task risk changed from the version before.", "Tidak ada risiko tugas yang berubah dari versi sebelumnya.")}
        </p>
      ) : (
        <div className="max-h-96 overflow-auto">
          <table className="w-full text-left text-xs">
            <caption className="pb-2 text-left text-ink-2">
              {comparable
                ? t(`${rows.length} tasks with a different risk`, `${rows.length} tugas dengan risiko berbeda`)
                : t("Delay risk of each task", "Risiko terlambat tiap tugas")}
            </caption>
            <thead>
              <tr className="border-b border-rule text-ink-2">
                <th className="py-2 pr-3 font-semibold">{t("Task", "Tugas")}</th>
                {comparable && <th className="py-2 pr-3 text-right font-semibold">{t("Before", "Sebelum")}</th>}
                <th className="py-2 text-right font-semibold">{comparable ? t("After", "Sesudah") : t("Risk", "Risiko")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule-soft">
              {rows.map((row) => {
                const rose = (row.now?.delay_risk ?? 0) > (row.before?.delay_risk ?? 0);
                return (
                  <tr key={row.code}>
                    <td className="py-2 pr-3 text-ink">
                      <span className="font-mono-numbers font-semibold">{row.code}</span> {(row.now ?? row.before)?.task}
                    </td>
                    {comparable && (
                      <td className="whitespace-nowrap py-2 pr-3 text-right font-mono-numbers text-ink-2">
                        {row.before ? percent(row.before.delay_risk) : t("new task", "tugas baru")}
                      </td>
                    )}
                    <td
                      className={`whitespace-nowrap py-2 text-right font-mono-numbers font-medium ${
                        !comparable || !row.now ? "text-ink" : rose ? "text-hold" : "text-pass"
                      }`}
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
    <div className="space-y-6">
      <PageHeader
        title={t("Prediction history", "Riwayat prediksi")}
        description={t(
          "Every time the schedule, the SOPs or the model changes, the prediction is saved here. Saved entries cannot be edited.",
          "Setiap kali jadwal, SOP, atau model berubah, prediksinya disimpan di sini. Catatan yang tersimpan tidak bisa diubah."
        )}
      />

      {!versions || versions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-rule-strong bg-white px-4 py-8 text-center text-sm text-ink-2">
          {versions === undefined
            ? t("Loading…", "Memuat…")
            : versions === null
            ? t(
                "Could not load the history. Check that the MDIP service is running, then reload the page.",
                "Riwayat gagal dimuat. Pastikan layanan MDIP berjalan, lalu muat ulang halaman."
              )
            : t(
                "Nothing recorded yet. Upload a schedule in Scheduler to save the first prediction.",
                "Belum ada catatan. Unggah jadwal di Penjadwal untuk menyimpan prediksi pertama."
              )}
        </div>
      ) : (
        <>
          <ul className="divide-y divide-rule-soft rounded-xl border border-rule bg-white">
            {versions.map((version, index) => {
              const previous = versions[index + 1];
              const open = openId === version.version_id;
              const same = version.trigger === "upload" && previous?.schedule_hash === version.schedule_hash;
              return (
                <li key={version.version_id}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : version.version_id)}
                    className="flex w-full cursor-pointer items-center gap-4 px-4 py-3.5 text-left hover:bg-paper sm:px-5"
                  >
                    <span className="grid min-w-0 flex-1 gap-x-6 gap-y-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-ink">
                          {same ? t("Same schedule uploaded again", "Jadwal yang sama diunggah lagi") : t(...TRIGGERS[version.trigger])}
                        </span>
                        <span className="block truncate text-xs text-ink-2">
                          {new Date(version.created_at).toLocaleString(t("en-GB", "id-ID"), {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                          {version.project_name && ` · ${version.project_name}`}
                        </span>
                      </span>
                      <span className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-ink-2 sm:justify-end">
                        <span>
                          {t("Chance of delay", "Peluang terlambat")}{" "}
                          <span className="font-mono-numbers font-medium text-ink">
                            <Change now={version.overall_delay_probability} before={previous?.overall_delay_probability} unit="%" />
                          </span>
                        </span>
                        <span>
                          {t("Expected slip", "Perkiraan mundur")}{" "}
                          <span className="font-mono-numbers font-medium text-ink">
                            <Change
                              now={version.p50_slippage_days}
                              before={previous?.p50_slippage_days}
                              unit={t(" days", " hari")}
                            />
                          </span>
                        </span>
                        <span>
                          {t("High-risk tasks", "Tugas berisiko tinggi")}{" "}
                          <span className="font-mono-numbers font-medium text-ink">
                            {version.high_risk_count}/{version.task_count}
                          </span>
                        </span>
                      </span>
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-ink-3 transition-transform ${open ? "rotate-180" : ""}`}
                      strokeWidth={1.6}
                      aria-hidden="true"
                    />
                  </button>
                  {open && (
                    <div className="border-t border-rule-soft bg-paper px-4 py-4 sm:px-5">
                      <VersionDetail versionId={version.version_id} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {versions.length === limit && limit < MAX_ROWS && (
            <Button variant="secondary" onClick={() => setLimit(MAX_ROWS)}>
              {t("Show older entries", "Tampilkan catatan lama")}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
