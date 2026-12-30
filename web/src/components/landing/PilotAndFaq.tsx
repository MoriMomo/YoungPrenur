"use client";

import React, { useId, useState } from "react";
import Link from "next/link";
import { useT } from "@/lib/i18n";
import { Cube } from "@/components/ui/Cube";
import { Scene3D, useScene } from "@/components/three/Scene3D";

type Pair = [string, string];

const PILOT: { when: Pair; title: Pair; body: Pair }[] = [
  {
    when: ["Day 1", "Hari 1"],
    title: ["Upload an export", "Unggah ekspor"],
    body: [
      "A CSV or Excel export from SAP PS, MS Project or Primavera P6. No integration and no IT ticket.",
      "Ekspor CSV atau Excel dari SAP PS, MS Project, atau Primavera P6. Tanpa integrasi dan tanpa tiket IT.",
    ],
  },
  {
    when: ["Week 1", "Minggu 1"],
    title: ["Baseline audit", "Audit baseline"],
    body: [
      "Every task is scored. You review the hold and watch list and the critical path with your planning lead.",
      "Setiap tugas dinilai. Anda meninjau daftar tahan dan pantau serta jalur kritis bersama kepala perencanaan.",
    ],
  },
  {
    when: ["Weeks 2–3", "Minggu 2–3"],
    title: ["Weekly re-inspection", "Inspeksi ulang mingguan"],
    body: [
      "Upload the updated export each week. Supervisors authorize or override recommended actions; plant SOPs go into the knowledge base.",
      "Unggah ekspor terbaru setiap minggu. Supervisor menyetujui atau membatalkan tindakan yang disarankan; SOP pabrik dimasukkan ke basis pengetahuan.",
    ],
  },
  {
    when: ["Week 4", "Minggu 4"],
    title: ["Sign-off review", "Tinjauan pengesahan"],
    body: [
      "Compare the tasks MDIP flagged with the ones that actually slipped, export the audit log, and choose to stay on Starter or move to Pro.",
      "Bandingkan tugas yang ditandai MDIP dengan yang benar-benar mundur, ekspor log audit, lalu pilih tetap di Starter atau naik ke Pro.",
    ],
  },
];

const FAQ: { q: Pair; a: Pair }[] = [
  {
    q: ["Can MDIP run on-premises or in our own VPC?", "Bisakah MDIP berjalan on-premises atau di VPC kami sendiri?"],
    a: [
      "Yes, with the on-premise / private VPC licensing add-on. In on-premises mode the MDIP server reads documents and answers Copilot questions itself, without sending them to an outside AI service.",
      "Bisa, dengan layanan tambahan lisensi on-premise / VPC privat. Dalam mode on-premises, server MDIP membaca dokumen dan menjawab pertanyaan Copilot sendiri, tanpa mengirimnya ke layanan AI luar.",
    ],
  },
  {
    q: ["Is our schedule data used to train public models?", "Apakah data jadwal kami dipakai untuk melatih model publik?"],
    a: [
      "MDIP does not train any model on your schedules or SOPs; its delay-risk model was trained on public project data. In cloud mode, PDF and Word schedules may be read by DeepSeek or Google Gemini and Copilot questions answered by DeepSeek or Gemini; on-premises mode keeps both on the MDIP server.",
      "MDIP tidak melatih model apa pun dengan jadwal atau SOP Anda; model risiko keterlambatannya dilatih dengan data proyek publik. Dalam mode cloud, jadwal PDF dan Word dapat dibaca DeepSeek atau Google Gemini dan pertanyaan Copilot dijawab DeepSeek atau Gemini; mode on-premises menjaga keduanya di server MDIP.",
    ],
  },
  {
    q: ["How do SAP PS and Primavera P6 schedules get in?", "Bagaimana jadwal SAP PS dan Primavera P6 masuk?"],
    a: [
      "As file exports: CSV or Excel for the inspector, plus PDF and Word in the scheduler. Each upload is checked by its actual content, not its file name, and capped at 4 MB. Direct sync with SAP PS, P6, MS Project or your ERP is a one-time ERP connector implementation.",
      "Sebagai file ekspor: CSV atau Excel untuk inspektur, ditambah PDF dan Word di penjadwal. Setiap unggahan diperiksa dari isi sebenarnya, bukan nama filenya, dengan batas 4 MB. Sinkronisasi langsung dengan SAP PS, P6, MS Project, atau ERP Anda tersedia lewat implementasi konektor ERP satu kali.",
    ],
  },
  {
    q: ["How much IT effort does a pilot need?", "Seberapa besar usaha IT untuk pilot?"],
    a: [
      "None beyond creating accounts. Users sign in with Google or email, and planners upload the exports they already produce. There is nothing to install for the cloud pilot.",
      "Tidak ada selain membuat akun. Pengguna masuk dengan Google atau email, dan perencana mengunggah ekspor yang sudah biasa mereka buat. Tidak ada yang perlu dipasang untuk pilot cloud.",
    ],
  },
  {
    q: ["Who is accountable for the recommendations?", "Siapa yang bertanggung jawab atas rekomendasi?"],
    a: [
      "A named supervisor. MDIP recommends; a person authorizes or overrides every action, and each decision is written to the audit log with who made it and when.",
      "Supervisor bernama. MDIP memberi rekomendasi; seseorang menyetujui atau membatalkan setiap tindakan, dan tiap keputusan dicatat di log audit beserta siapa yang membuatnya dan kapan.",
    ],
  },
];

// Each phase starts a little higher, like the stairs above it.
const RISE = ["lg:mt-[54px]", "lg:mt-9", "lg:mt-[18px]", ""];

function Question({ q, a }: { q: Pair; a: Pair }) {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div data-open={open} className="border-b border-rule">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="flex w-full cursor-pointer items-center justify-between gap-6 px-1 py-6 text-left text-lg font-semibold leading-snug transition-colors hover:text-stamp"
        >
          {t(...q)}
          <Cube className="mr-2 [--s:17px]" />
        </button>
      </h3>
      <div id={id} className="fold">
        <div>
          <p className="max-w-[66ch] px-1 pb-7 text-ink-2">{t(...a)}</p>
        </div>
      </div>
    </div>
  );
}

/** What a 30-day pilot looks like, and the questions procurement asks before signing one. */
export function PilotAndFaq() {
  const t = useT();
  const stairs = useScene();
  const [phase, setPhase] = useState<number | null>(null);
  return (
    <>
      <section id="pilot" aria-labelledby="pilot-title" className="wrap pb-20 pt-20 lg:pt-28">
        <h2 id="pilot-title" className="title-2">
          {t("What happens in a 30-day pilot", "Apa yang terjadi dalam pilot 30 hari")}
        </h2>
        <p className="lead">
          {t(
            "One active schedule, your own planners, and a decision at the end based on what actually slipped.",
            "Satu jadwal aktif, perencana Anda sendiri, dan keputusan di akhir berdasarkan apa yang benar-benar mundur."
          )}
        </p>
        <Scene3D name="pilot" control={stairs} onPick={(i) => { setPhase(Number(i)); stairs.select(i); }} className="mt-5 h-[190px] sm:h-[340px]" />
        <ol className="grid gap-x-7 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">
          {PILOT.map((step, i) => (
            <li key={step.when[0]} className={`rail ${RISE[i]}`}>
              <p className="text-2xl font-bold text-stamp">{t(...step.when)}</p>
              <h3 className="mt-1 text-lg font-semibold leading-snug">
                <button
                  type="button"
                  aria-pressed={phase === i}
                  onClick={() => {
                    setPhase(i);
                    stairs.select(i);
                  }}
                >
                  {t(...step.title)}
                </button>
              </h3>
              <p className="mt-2.5 text-sm text-ink-2">{t(...step.body)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="faq-title" className="wrap">
        <div className="grid gap-x-[70px] gap-y-8 border-t-[3px] border-stamp-deep pb-24 pt-16 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:pt-20">
          <div>
            <h2 id="faq-title" className="title-2">
              {t("Procurement questions", "Pertanyaan pengadaan")}
            </h2>
            <p className="lead">
              {t("The short answers. The full detail is on the", "Jawaban singkatnya. Rincian lengkapnya ada di")}{" "}
              <Link href="/security" className="font-medium text-stamp underline">
                {t("security and data page", "halaman keamanan dan data")}
              </Link>
              .
            </p>
          </div>
          <div>
            {FAQ.map((item) => (
              <Question key={item.q[0]} {...item} />
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
