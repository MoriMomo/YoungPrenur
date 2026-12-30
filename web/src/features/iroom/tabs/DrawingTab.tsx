"use client";

import React, { useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { DrawingApprovalItem } from "@/types";
import { Button } from "@/components/ui/Button";
import { Verdict, VerdictTone } from "@/components/ui/Verdict";
import { useT } from "@/lib/i18n";
import { IRoomTable, RecordName } from "../IRoomTable";
import { PriorityPanel, StreamProps } from "../StreamView";

gsap.registerPlugin(useGSAP);

const TONE: Record<DrawingApprovalItem["status"], VerdictTone> = { Approved: "pass", "Pending Review": "warn", "Revision Needed": "hold" };

type Revision = "Rev 2.0" | "Rev 3.1";
/** Section B-B of the sample part in each revision: the flange and hub are thicker once compensated. */
const SECTION: Record<Revision, string> = {
  "Rev 2.0": "M 0 -105 L 20 -105 L 20 -40 L 90 -40 L 90 40 L 20 40 L 20 105 L 0 105 Z",
  "Rev 3.1": "M 0 -105 L 26 -105 L 26 -40 L 95 -40 L 95 40 L 26 40 L 26 105 L 0 105 Z",
};

/** Sample part in two views. Changing the revision reshapes the section, so the difference is visible. */
function PartDrawing({ revision, tolerance, label }: { revision: Revision; tolerance: boolean; label: string }) {
  const section = useRef<SVGPathElement>(null);
  const [first] = useState(SECTION[revision]);
  useGSAP(
    () => {
      const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 0.45;
      gsap.to(section.current, { attr: { d: SECTION[revision] }, duration, ease: "power2.inOut", overwrite: true });
    },
    { dependencies: [revision] }
  );
  const tone = revision === "Rev 3.1" ? "var(--color-pass)" : "var(--color-hold)";
  const axis = { stroke: "var(--color-stamp)", strokeWidth: 0.8, strokeDasharray: "8 3 2 3", opacity: 0.6 };
  return (
    <svg viewBox="0 0 440 262" role="img" aria-label={label} className="block h-auto w-full [&_*]:transition-[stroke,opacity] [&_*]:duration-300">
      <g transform="translate(135 125)" fill="none">
        <path d="M-122 0H122M0-122V122" {...axis} />
        <circle r="105" fill="#fff" stroke="var(--color-stamp-deep)" strokeWidth="2.5" />
        <circle r="82" stroke="var(--color-stamp)" strokeDasharray="4 4" opacity="0.7" />
        {[0, 60, 120, 180, 240, 300].map((deg) => (
          <circle key={deg} r="6.5" transform={`rotate(${deg}) translate(82 0)`} fill="var(--color-sheet-sunk)" stroke="var(--color-stamp)" strokeWidth="1.5" />
        ))}
        <circle r="40" fill="var(--color-sheet-sunk)" stroke={tone} strokeWidth="3" />
        <rect x="-52" y="-52" width="104" height="104" rx="6" stroke={tone} strokeWidth="2" strokeDasharray="5 3" opacity={tolerance ? 1 : 0} />
      </g>
      <g transform="translate(310 125)" fill="none">
        <path d="M-24 0H118" {...axis} />
        <path ref={section} d={first} fill="#fff" stroke="var(--color-stamp-deep)" strokeWidth="2.5" />
        <path d="M-6-40H112M-6 40H112" stroke={tone} strokeWidth="2" strokeDasharray="5 3" opacity={tolerance ? 1 : 0} />
      </g>
    </svg>
  );
}

export function DrawingTab({
  rows,
  search,
  onAsk,
  onApprove,
}: StreamProps<DrawingApprovalItem> & { onApprove: (drawing: DrawingApprovalItem) => void }) {
  const t = useT();
  const [picked, setPicked] = useState<string | null>(null);
  const [revision, setRevision] = useState<Revision>("Rev 3.1");
  const [tolerance, setTolerance] = useState(true);

  const drawing = rows.find((d) => d.id === picked) ?? rows.find((d) => d.status === "Pending Review") ?? rows[0];
  const compensated = revision === "Rev 3.1";
  const visible = rows.filter((d) => `${d.dwgNumber} ${d.title}`.toLowerCase().includes(search));
  const readings = compensated
    ? [
        [t("Bore, nominal", "Lubang, nominal"), "Ø 84.000 H7 (+0.035 / 0.000)"],
        [t("Bore, measured", "Lubang, terukur"), t("Ø 84.015 mm, offset applied", "Ø 84,015 mm, offset diterapkan")],
        [t("Result", "Hasil"), t("Ready for CNC Cell A", "Siap untuk CNC Cell A")],
      ]
    : [
        [t("Bore, nominal", "Lubang, nominal"), "Ø 84.000 H7 (+0.035 / 0.000)"],
        [t("Bore, measured", "Lubang, terukur"), t("Ø 83.960 mm, spindle drift", "Ø 83,960 mm, spindle bergeser")],
        [t("Cause", "Penyebab"), t("Cell A runs 1.8 °C warm", "Cell A lebih panas 1,8 °C")],
      ];

  return (
    <>
      <section className="mt-7 grid items-center gap-x-12 gap-y-7 rounded-xl bg-sheet-sunk px-5 py-7 sm:px-9 xl:grid-cols-[1.25fr_1fr]">
        <PartDrawing
          revision={revision}
          tolerance={tolerance}
          label={t(`Sample part in ${revision}: front view and section`, `Part contoh ${revision}: tampak depan dan potongan`)}
        />
        <div>
          <h2 className="text-xl font-bold">{t("Tolerance check, sample part", "Pemeriksaan toleransi, part contoh")}</h2>
          <div role="group" aria-label={t("Revision", "Revisi")} className="mt-4 flex flex-wrap gap-3">
            {(["Rev 2.0", "Rev 3.1"] as const).map((r) => (
              <button key={r} type="button" aria-pressed={revision === r} onClick={() => setRevision(r)} className="chip !py-1.5 text-sm">
                {r === "Rev 2.0" ? t("Rev 2.0, as built", "Rev 2.0, awal") : t("Rev 3.1, compensated", "Rev 3.1, dikompensasi")}
              </button>
            ))}
          </div>
          <label className="mt-4 flex cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" checked={tolerance} onChange={(e) => setTolerance(e.target.checked)} className="h-5 w-5 accent-stamp" />
            {t("Show tolerance limits and readings", "Tampilkan batas toleransi dan hasil ukur")}
          </label>
          {tolerance && (
            <div key={revision} className="mt-5 animate-open">
              <Verdict tone={compensated ? "pass" : "hold"} className="text-lg">
                {compensated ? t("Within tolerance", "Dalam toleransi") : t("0.040 mm too small", "Kurang 0,040 mm")}
              </Verdict>
              <dl className="tabular mt-3 text-sm">
                {readings.map(([label, value]) => (
                  <div key={label} className="flex flex-wrap justify-between gap-x-6 border-t border-rule-strong py-2.5">
                    <dt className="text-ink-2">{label}</dt>
                    <dd className="font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </section>

      {visible.length > 0 ? (
        <IRoomTable
          rows={visible}
          picked={drawing.id}
          onPick={setPicked}
          columns={[
            { label: t("Drawing", "Gambar"), cell: (d) => <RecordName title={d.dwgNumber} sub={d.title} /> },
            { label: t("Revision", "Revisi"), cell: (d) => d.revision },
            { label: t("Engineer", "Engineer"), cell: (d) => <>{d.engineer}<span className="block text-xs text-ink-2">{d.department}</span></> },
            { label: t("Submitted", "Diajukan"), cell: (d) => d.submittedDate },
            {
              label: "Status",
              cell: (d) => (
                <>
                  <Verdict tone={TONE[d.status]}>{t(d.status)}</Verdict>
                  {d.criticalDwg && <span className="block text-xs text-ink-2">{t("Critical drawing", "Gambar kritis")}</span>}
                </>
              ),
            },
          ]}
        />
      ) : (
        <p role="status" className="mt-8">
          {t("No record matches this search.", "Tidak ada catatan yang cocok dengan pencarian ini.")}
        </p>
      )}

      <PriorityPanel
        title={drawing.status === "Approved" ? t("Approved for machining", "Disetujui untuk permesinan") : t("Waiting for your approval", "Menunggu persetujuan Anda")}
        name={`${drawing.dwgNumber}, ${drawing.revision}`}
        note={`${drawing.engineer}, ${drawing.department}`}
        actions={
          <>
            {drawing.status !== "Approved" && (
              <Button variant="light" onClick={() => onApprove(drawing)}>
                {t("Approve gate 3", "Setujui gerbang 3")}
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => onAsk(drawing.dwgNumber, `${drawing.title}, revision ${drawing.revision}, current status ${drawing.status}`)}
            >
              {t("Check with Copilot", "Periksa dengan Copilot")}
            </Button>
          </>
        }
      >
        {drawing.title}
      </PriorityPanel>
    </>
  );
}
