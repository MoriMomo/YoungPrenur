"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { useT } from "@/lib/i18n";
import { inspectScheduleFile, ScheduleUploadError } from "@/lib/api";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Button, LinkButton } from "@/components/ui/Button";
import { FileDrop } from "@/components/ui/FileDrop";
import { Verdict } from "@/components/ui/Verdict";
import { Scene3D, useScene } from "@/components/three/Scene3D";
import { Decision, InspectionRow, rowFromTask, rowsForScene, SAMPLE_ROWS, toSceneTask, verdictFor } from "@/components/landing/inspection";
import { InspectionTable, Summary } from "@/components/landing/InspectionTable";
import { CockpitPreview } from "@/components/landing/CockpitPreview";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { Method } from "@/components/landing/Method";
import { Roles } from "@/components/landing/Roles";
import { PilotAndFaq } from "@/components/landing/PilotAndFaq";
import { Plans } from "@/components/landing/Plans";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/** The drop target under the floating emblem, which rises to take a file. */
function UploadBody({ open, dragging, busy, notice }: { open: () => void; dragging: boolean; busy: boolean; notice: string | null }) {
  const t = useT();
  const emblem = useScene();
  useEffect(() => emblem.hot(dragging || busy), [emblem, dragging, busy]);
  return (
    <div className="text-center" onPointerEnter={() => emblem.hot(true)} onPointerLeave={() => emblem.hot(busy)}>
      <Scene3D name="upload" control={emblem} onPick={() => !busy && open()} className="h-[230px] sm:h-[270px]" />
      <h2 className="mt-1.5 text-xl font-semibold">{t("Or check your own schedule", "Atau periksa jadwal Anda sendiri")}</h2>
      <p className="mx-auto mb-5 mt-2.5 max-w-[44ch] text-sm text-ink-2">
        {t(
          "Drop a CSV, Excel, Primavera P6 (.xer) or MS Project (.xml) file here, or choose one to check each task's delay risk and the tasks that set the finish date.",
          "Letakkan file CSV, Excel, Primavera P6 (.xer), atau MS Project (.xml) di sini, atau pilih satu untuk memeriksa risiko terlambat tiap tugas dan tugas yang menentukan tanggal selesai."
        )}
      </p>
      <Button onClick={open} disabled={busy}>
        {busy ? t("Inspecting…", "Memeriksa…") : t("Choose schedule file", "Pilih file jadwal")}
      </Button>
      <p className="mt-4 flex justify-center gap-4 text-sm text-ink-2">
        <span>CSV</span>
        <span>XLSX</span>
        <span>XER</span>
        <span>XML</span>
      </p>
      {notice && (
        <p role="alert" className="mt-4 rounded-md bg-hold-wash px-4 py-3 text-left text-sm font-medium text-hold">
          {notice}
        </p>
      )}
    </div>
  );
}

export default function LandingPage() {
  const t = useT();
  const [rows, setRows] = useState<InspectionRow[]>(SAMPLE_ROWS);
  const [subject, setSubject] = useState("Sample project: precision stamping die set");
  const [isSample, setIsSample] = useState(true);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  /** Counts inspected schedules: a new one replays the entrances and brings its results into view. */
  const [revision, setRevision] = useState(0);

  const line = useScene();
  const stage = useRef<HTMLElement>(null);
  const stations = rowsForScene(rows, 6);
  const at = stations.findIndex((r) => r.code === open);
  const station = stations[at];

  useEffect(() => {
    line.select(...(at >= 0 ? [at] : []));
  }, [line, at]);

  useEffect(() => {
    if (revision) document.getElementById("inspection-title")?.scrollIntoView();
  }, [revision]);

  // Scrolling past the line walks the camera around it.
  useGSAP(
    () => {
      gsap.matchMedia().add("(prefers-reduced-motion: no-preference) and (min-width: 720px)", () => {
        const camera = { p: 0 };
        gsap.to(camera, {
          p: 1,
          ease: "none",
          onUpdate: () => line.progress(camera.p),
          scrollTrigger: { trigger: stage.current, start: "top 70%", end: "bottom top", scrub: 0.5 },
        });
      });
    },
    { scope: stage }
  );

  const showRow = (code: string) => {
    setOpen(code);
    document.getElementById(`row-${code}`)?.scrollIntoView({ block: "center" });
  };

  const inspect = async (blob: Blob, name: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const result = await inspectScheduleFile(blob, name);
      if (!result) {
        setNotice(
          t(
            "The inspection service is not reachable from this site, so the sample results stay in place.",
            "Layanan inspeksi tidak dapat dijangkau dari situs ini, jadi hasil contoh tetap ditampilkan."
          )
        );
        return;
      }
      const inspected = result.tasks.map(rowFromTask);
      setRows(inspected);
      setSubject(name.replace(/\.(csv|xlsx|xlsm|xls|xer|xml)$/i, ""));
      setIsSample(false);
      setDecisions({});
      // Open the riskiest task, so the first thing on screen is why something may run late.
      const [riskiest] = rowsForScene(inspected, 1);
      setOpen(riskiest?.risk ? riskiest.code : null);
      setSummary(
        typeof result.overall_delay_probability === "number"
          ? { prob: result.overall_delay_probability, slip: result.estimated_project_slippage_days ?? 0, p80: result.p80_slippage_days }
          : null
      );
      setRevision((n) => n + 1);
    } catch (err) {
      setNotice(err instanceof ScheduleUploadError ? err.message : t(`Could not inspect ${name}.`, `Tidak dapat memeriksa ${name}.`));
    } finally {
      setBusy(false);
    }
  };

  const trySample = async () => {
    const res = await fetch("/sample_master_schedule_wbs.csv");
    if (!res.ok) {
      setNotice(t("The sample schedule could not be loaded.", "Jadwal contoh tidak dapat dimuat."));
      return;
    }
    await inspect(await res.blob(), "sample_master_schedule_wbs.csv");
  };

  return (
    <>
      <Navbar />
      <main>
        <section className="wrap grid items-center gap-x-14 gap-y-12 pb-10 pt-6 lg:grid-cols-[minmax(0,7.4fr)_minmax(0,4.6fr)]">
          <div>
            <p className="mb-4 text-lg font-semibold text-stamp">{t("Early warning for factory schedules", "Peringatan dini untuk jadwal pabrik")}</p>
            <h1 className="title-1">{t("See which tasks will run late, before it happens", "Ketahui tugas mana yang akan terlambat, sebelum terjadi")}</h1>
            <p className="lead">
              {t(
                "Factories plan their work in Excel, MS Project or Primavera. MDIP reads that schedule, flags the tasks likely to run late, explains why and suggests what to do. A supervisor makes the final call.",
                "Pabrik menyusun jadwal kerja di Excel, MS Project, atau Primavera. MDIP membaca jadwal itu, menandai tugas yang kemungkinan terlambat, menjelaskan alasannya, dan menyarankan langkahnya. Keputusan akhir tetap di tangan supervisor."
              )}
            </p>
            <div className="mt-8 flex flex-wrap gap-5">
              <Button size="lg" onClick={() => void trySample()} disabled={busy}>
                {t("Try it with a sample schedule", "Coba dengan jadwal contoh")}
              </Button>
              <LinkButton href="/login?mode=register" variant="secondary" size="lg">
                {t("Start 30-day pilot", "Mulai pilot 30 hari")}
              </LinkButton>
            </div>
          </div>
          <FileDrop
            accept=".csv,.xlsx,.xls,.xer,.xml"
            maxBytes={2 * 1024 * 1024}
            disabled={busy}
            onFile={(file) => void inspect(file, file.name)}
            onReject={setNotice}
            className="rounded-2xl"
          >
            {(pickFile, dragging) => <UploadBody open={pickFile} dragging={dragging} busy={busy} notice={notice} />}
          </FileDrop>
        </section>

        <section ref={stage} aria-label={t("Production line", "Lini produksi")} className="scene-band bg-sheet-sunk pb-7 pt-5">
          <Scene3D
            name="line"
            control={line}
            introKey={revision}
            params={{ tasks: stations.map((r, i) => toSceneTask(r, i, t)), travel: true }}
            onPick={(i) => setOpen(stations[Number(i)].code)}
            className={`${stations.length > 4 ? "h-[700px]" : "h-[300px]"} min-[720px]:h-[clamp(430px,34vw,540px)]`}
          />
          <p aria-live="polite" className="wrap flex min-h-9 flex-wrap items-baseline justify-center gap-x-3 gap-y-1 text-center">
            {station ? (
              <>
                <span>
                  <b className="font-bold">{t(station.workCenter ?? station.code)}</b> {t(station.task)}
                  {station.risk !== null && `, ${t("delay risk", "risiko terlambat")} ${Math.round(station.risk * 100)}%`}
                </span>
                <Verdict tone={verdictFor(station).tone}>{t(verdictFor(station).label)}</Verdict>
                <button type="button" className="textlink" onClick={() => showRow(station.code)}>
                  {t("See why", "Lihat alasannya")}
                </button>
              </>
            ) : (
              <>
                {isSample && <b className="font-semibold">{t("Sample project.", "Proyek contoh.")}</b>}
                {t("Select a station on the line to see its task.", "Pilih stasiun di lini untuk melihat tugasnya.")}
              </>
            )}
          </p>
        </section>

        <HowItWorks />
        <InspectionTable
          rows={rows}
          subject={subject}
          isSample={isSample}
          summary={summary}
          revision={revision}
          open={open}
          decisions={decisions}
          onToggle={(code) => setOpen(open === code ? null : code)}
          onDecide={(code, decision) => setDecisions((d) => ({ ...d, [code]: decision }))}
        />
        <CockpitPreview rows={rows} selected={open} revision={revision} onSelect={showRow} />
        <Method />
        <Roles />
        <PilotAndFaq />
        <Plans />

        <section className="on-royal bg-stamp-deep py-16 text-white lg:py-20">
          <div className="wrap grid items-center gap-10 lg:grid-cols-2">
            <div>
              <h2 className="title-2">{t("MDIP Certificate of Schedule Inspection", "Sertifikat Inspeksi Jadwal MDIP")}</h2>
              <p className="mt-4">{t("Upload one schedule today and see which tasks need a decision.", "Unggah satu jadwal hari ini dan lihat tugas mana yang perlu keputusan.")}</p>
              <div className="mt-8 flex flex-wrap gap-5">
                <LinkButton href="/login?mode=register" variant="light" size="lg">
                  {t("Start 30-day pilot", "Mulai pilot 30 hari")}
                </LinkButton>
                <LinkButton href="/dashboard" variant="outline" size="lg">
                  {t("Sign in to the dashboard", "Masuk ke dasbor")}
                </LinkButton>
              </div>
            </div>
            <Scene3D
              name="line"
              params={{ tasks: rowsForScene(rows, 4).map((r, i) => ({ ...toSceneTask(r, i, t), verdict: "" })) }}
              onPick={(i) => showRow(rowsForScene(rows, 4)[Number(i)].code)}
              className="h-[200px] max-sm:[&_.lbl]:hidden sm:h-[320px]"
            />
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
