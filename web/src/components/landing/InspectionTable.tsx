"use client";

import React, { Fragment, useEffect, useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { Cube } from "@/components/ui/Cube";
import { RiskBar } from "@/components/ui/RiskBar";
import { Verdict } from "@/components/ui/Verdict";
import { Scene3D } from "@/components/three/Scene3D";
import { KNOWLEDGE_DOCS } from "@/lib/mock-data";
import { InspectionDetail } from "./InspectionDetail";
import { Decision, InspectionRow, reasonText, verdictFor } from "./inspection";

gsap.registerPlugin(useGSAP);

/** Slides out from under its row, so the rows below visibly make room for it. */
function Drawer({ id, children }: { id: string; children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.from(root.current, { height: 0, opacity: 0, duration: 0.35, ease: "power2.out", clearProps: "height,opacity" });
  });
  return (
    <div ref={root} id={id} className="overflow-hidden">
      {children}
    </div>
  );
}

/** Sample clause for a row. The text comes from the sample knowledge base; record content is not translated. */
const sampleSop = (row: InspectionRow) =>
  row.sop && {
    ...row.sop,
    text: KNOWLEDGE_DOCS.find((doc) => doc.code === row.sop?.code)?.sections.find((s) => s.clause === row.sop?.clause)?.content,
  };

function DecisionPreview({ decision, onDecide }: { decision?: Decision; onDecide: (decision: Decision) => void }) {
  const t = useT();
  return (
    <>
      {decision ? (
        <p role="status" className={`mt-6 animate-open text-xl font-bold ${decision === "authorized" ? "text-pass" : "text-ink-2"}`}>
          {decision === "authorized" ? t("Authorized", "Disetujui") : t("Overridden", "Dibatalkan")}
        </p>
      ) : (
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-4">
          <Button onClick={() => onDecide("authorized")}>{t("Authorize", "Setujui")}</Button>
          <Button variant="secondary" onClick={() => onDecide("overridden")}>
            {t("Override", "Batalkan")}
          </Button>
          <Link href="/dashboard/copilot" className="textlink">
            {t("Ask Copilot", "Tanya Copilot")}
          </Link>
        </div>
      )}
      <p className="mt-5 text-sm text-ink-2">
        {t(
          "A preview on this page. In the dashboard, each decision is saved to the audit log with your name and role.",
          "Pratinjau di halaman ini. Di dasbor, setiap keputusan disimpan di log audit beserta nama dan peran Anda."
        )}
      </p>
    </>
  );
}

export type Summary = { prob: number; slip: number; p80?: number };

export function InspectionTable({
  rows,
  subject,
  isSample,
  summary,
  revision,
  open,
  decisions,
  onToggle,
  onDecide,
}: {
  rows: InspectionRow[];
  subject: string;
  isSample: boolean;
  summary: Summary | null;
  revision: number;
  open: string | null;
  decisions: Record<string, Decision>;
  onToggle: (code: string) => void;
  onDecide: (code: string, decision: Decision) => void;
}) {
  const t = useT();
  const table = useRef<HTMLTableElement>(null);
  const hold = rows.filter((r) => verdictFor(r).tone === "hold").length;

  // Risk bars fill when the table is first seen and again for each new schedule. They are full by default,
  // so nothing is lost if the observer never fires.
  const { contextSafe } = useGSAP({ scope: table });
  const fill = contextSafe(() => {
    gsap.fromTo("[data-risk-fill]", { scaleX: 0 }, { scaleX: 1, duration: 0.7, stagger: 0.05, ease: "power3.out", overwrite: true, clearProps: "transform" });
  });
  const fillRef = useRef(fill);
  useEffect(() => {
    fillRef.current = fill;
  });
  useEffect(() => {
    if (!table.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      fillRef.current();
    }, { rootMargin: "0px 0px -20% 0px" });
    io.observe(table.current);
    return () => io.disconnect();
  }, [revision]);

  const verdictOf = (r: InspectionRow) => {
    const d = decisions[r.code];
    const v = verdictFor(r);
    if (!d) return { tone: v.tone, label: t(v.label) };
    return d === "authorized"
      ? { tone: "pass" as const, label: t("Authorized", "Disetujui") }
      : { tone: "neutral" as const, label: t("Overridden", "Dibatalkan") };
  };

  return (
    <section aria-labelledby="inspection-title" className="wrap pb-24 pt-14">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <div>
          <h2 id="inspection-title" className="title-2">
            {t("Inspection results", "Hasil inspeksi")}
          </h2>
          <p className="lead">
            {t("Item inspected:", "Objek inspeksi:")} <span className="font-semibold text-ink">{t(subject)}</span>
            {isSample && <> {t("(illustrative sample data)", "(data contoh ilustratif)")}</>}
          </p>
          <p className="mt-3 max-w-[70ch] text-base">
            <Verdict tone="hold">{t("Hold")}</Verdict> {t("needs a decision now,", "perlu keputusan sekarang,")}{" "}
            <Verdict tone="warn">{t("Watch")}</Verdict> {t("needs an eye on it,", "perlu diawasi,")}{" "}
            <Verdict tone="pass">{t("Pass")}</Verdict> {t("is on track,", "aman,")}{" "}
            <Verdict>{t("Complete")}</Verdict> {t("is already done. Select a task to see why.", "sudah dikerjakan. Klik tugas untuk melihat alasannya.")}
          </p>
        </div>
        <div className="flex items-center gap-3.5">
          <Scene3D name="medal" className="h-[130px] w-[130px] shrink-0" />
          <p className="text-sm text-ink-2">
            {t("Validated on real data", "Divalidasi data nyata")}
            <b className="block text-3xl font-bold text-stamp-deep">{t("AUC 0.79", "AUC 0,79")}</b>
            {t("51 held-out projects", "51 proyek uji")}
          </p>
        </div>
      </div>

      <table ref={table} className="insp mt-10">
        <thead>
          <tr>
            <th scope="col">WBS</th>
            <th scope="col">{t("Task", "Tugas")}</th>
            <th scope="col">{t("Planned (d)", "Rencana (h)")}</th>
            <th scope="col">{t("Forecast (d)", "Prakiraan (h)")}</th>
            <th scope="col">{t("Spare (d)", "Cadangan (h)")}</th>
            <th scope="col">{t("Delay risk", "Risiko terlambat")}</th>
            <th scope="col">{t("Main reason", "Alasan utama")}</th>
            <th scope="col">{t("Verdict", "Putusan")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const isOpen = open === r.code;
            const v = verdictOf(r);
            const pct = r.risk === null ? null : Math.round(r.risk * 100);
            return (
              <Fragment key={r.code}>
                <tr id={`row-${r.code}`} className="insp-row" data-open={isOpen}>
                  <td className="tabular text-lg font-bold text-stamp-deep">{r.code.replace(/^WBS-/i, "")}</td>
                  <td className="min-[1101px]:w-[24%]">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={`detail-${r.code}`}
                      onClick={() => onToggle(r.code)}
                      className="cursor-pointer text-left text-lg font-semibold leading-snug after:absolute after:inset-0"
                    >
                      {t(r.task)}
                    </button>
                  </td>
                  <td className="insp-num" data-label={t("Planned (d)", "Rencana (h)")}>{r.planned}</td>
                  <td className={`insp-num ${r.forecast > r.planned ? "text-hold" : ""}`} data-label={t("Forecast (d)", "Prakiraan (h)")}>
                    {r.forecast}
                    {r.forecast > r.planned && <span className="sr-only">{t(" (over plan)", " (melebihi rencana)")}</span>}
                  </td>
                  <td className="insp-num" data-label={t("Spare (d)", "Cadangan (h)")}>{r.float ?? "n/a"}</td>
                  <td className="min-[1101px]:w-[17%]">
                    {pct === null ? (
                      <span className="text-sm text-ink-2">{r.done ? t("Finished", "Selesai") : t("Not scored", "Belum dinilai")}</span>
                    ) : (
                      <span className="flex items-center gap-3">
                        <RiskBar pct={pct} tone={verdictFor(r).tone} className="flex-1" />
                        <b className="tabular text-lg font-semibold">{pct}%</b>
                      </span>
                    )}
                  </td>
                  <td className="text-base text-ink-2 min-[1101px]:w-[18%]">
                    {r.drivers?.[0] ? reasonText(r.drivers[0], t) : r.done ? "" : t("None reported", "Tidak ada")}
                  </td>
                  <td className="text-lg">
                    <span className="flex items-center justify-between gap-3">
                      <Verdict tone={v.tone}>{v.label}</Verdict>
                      <Cube />
                    </span>
                  </td>
                </tr>
                {isOpen && (
                  <tr className="insp-detail border-b border-rule bg-paper">
                    <td colSpan={8} className="p-0">
                      <Drawer id={`detail-${r.code}`}>
                        <InspectionDetail row={r} sop={sampleSop(r)} className="px-2.5 pb-11 pt-8 min-[1101px]:pl-16">
                          {["hold", "warn"].includes(verdictFor(r).tone) ? (
                            <DecisionPreview decision={decisions[r.code]} onDecide={(d) => onDecide(r.code, d)} />
                          ) : undefined}
                        </InspectionDetail>
                      </Drawer>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>

      <div className="mt-10 grid items-end gap-x-14 gap-y-8 md:grid-cols-[1.6fr_1fr]">
        <div>
          <h3 className="text-xl font-semibold">{t("Remarks", "Catatan")}</h3>
          <p className="mt-2 text-base">
            {summary
              ? t(
                  `${summary.prob.toFixed(1)}% chance the project misses its due date. Typically +${summary.slip.toFixed(1)} days late${summary.p80 !== undefined ? `, and 8 in 10 simulations within +${summary.p80.toFixed(1)} days (P80)` : ""}. `,
                  `${summary.prob.toFixed(1).replace(".", ",")}% peluang proyek melewati tenggat. Biasanya terlambat +${summary.slip.toFixed(1).replace(".", ",")} hari${summary.p80 !== undefined ? `, dan 8 dari 10 simulasi dalam +${summary.p80.toFixed(1).replace(".", ",")} hari (P80)` : ""}. `
                )
              : t(`${hold} of ${rows.length} tasks are on hold. `, `${hold} dari ${rows.length} tugas ditahan. `)}
            {t(
              "Delay risk is the chance a task finishes later than its spare time allows. Verdicts are suggestions: every action they trigger is authorized or overridden by a named supervisor and recorded.",
              "Risiko terlambat adalah peluang tugas selesai melewati cadangan waktunya. Putusan adalah saran: setiap tindakan yang dipicunya disetujui atau dibatalkan oleh supervisor bernama dan dicatat."
            )}
          </p>
        </div>
        <p className="border-t-2 border-ink pt-3 text-sm text-ink-2">
          {t("Authorized by the responsible supervisor (name, role, date)", "Disahkan oleh supervisor penanggung jawab (nama, peran, tanggal)")}
        </p>
      </div>
    </section>
  );
}
