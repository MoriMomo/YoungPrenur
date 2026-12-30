"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useDashboard } from "@/features/workspace/dashboard-context";
import { KnowledgeDoc } from "@/types";
import { Scene3D, useScene } from "@/components/three/Scene3D";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { SopUpload } from "@/features/knowledge/SopUpload";
import { useT } from "@/lib/i18n";

function findMatchingDoc(docs: KnowledgeDoc[], docCode: string | null): KnowledgeDoc | null {
  if (!docCode) return null;
  const upper = docCode.toUpperCase();
  return (
    docs.find(
      (d) => d.code.toUpperCase() === upper || upper.includes(d.code.toUpperCase())
    ) || null
  );
}

/** Binders the 3D shelf holds; more SOPs continue on the next shelf. */
const SHELF = 6;

function KnowledgeContent({ initialDocCode }: { initialDocCode: string | null }) {
  const { knowledgeDocs, addKnowledgeDoc, loadSampleSops, clearKnowledgeDocs, askCopilotWithPrompt, showToast } = useDashboard();
  const t = useT();
  const shelf = useScene();
  const [picked, setPicked] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [docCode, setDocCode] = useState("");
  const [docTitle, setDocTitle] = useState("");
  const [docClause, setDocClause] = useState("");
  const [docKeywords, setDocKeywords] = useState("");
  const [docExcerpt, setDocExcerpt] = useState("");

  const doc = knowledgeDocs.find((d) => d.code === picked) ?? findMatchingDoc(knowledgeDocs, initialDocCode) ?? knowledgeDocs[0];
  const at = Math.max(0, knowledgeDocs.indexOf(doc));
  const first = at - (at % SHELF);
  useEffect(() => shelf.select(at - first), [shelf, at, first]);

  const handleAskCopilot = (target: KnowledgeDoc) =>
    void askCopilotWithPrompt(
      t(
        `Summarize ${target.code} (${target.title}) and its required compliance checks`,
        `Ringkas ${target.code} (${target.title}) dan pemeriksaan kepatuhan yang diwajibkannya. Jawab dalam bahasa Indonesia.`
      )
    );

  const handleAddSop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docCode.trim() || !docTitle.trim() || !docExcerpt.trim()) return;
    const keywords = docKeywords
      .split(",")
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);
    const clause = docClause.trim() || "Clause 1.0: Standard Control";
    const code = docCode.trim().toUpperCase();
    const { syncedToBackend } = await addKnowledgeDoc({
      doc_code: code,
      title: docTitle.trim(),
      clause,
      keywords,
      excerpt: docExcerpt.trim(),
    });
    setDocCode("");
    setDocTitle("");
    setDocClause("");
    setDocKeywords("");
    setDocExcerpt("");
    setShowAddForm(false);
    setPicked(code);
    showToast(
      syncedToBackend
        ? t(`${code} saved. Copilot can cite it now.`, `${code} disimpan. Copilot kini bisa mengutipnya.`)
        : t(`${code} added on this device only. The MDIP service is offline.`, `${code} hanya ditambahkan di perangkat ini. Layanan MDIP sedang offline.`)
    );
  };

  const fields = [
    { label: t("SOP code", "Kode SOP"), example: "SOP-QA-15", value: docCode, set: setDocCode, required: true },
    { label: t("Title", "Judul"), example: t("Ultrasonic inspection", "Inspeksi ultrasonik"), value: docTitle, set: setDocTitle, required: true },
    { label: t("Clause", "Klausul"), example: t("Clause 2.1: Rejection", "Klausul 2.1: Penolakan"), value: docClause, set: setDocClause, required: false },
    { label: t("Keywords, separated by commas", "Kata kunci, pisahkan dengan koma"), example: t("ultrasonic, porosity, casting", "ultrasonik, porositas, cor"), value: docKeywords, set: setDocKeywords, required: false },
  ];

  return (
    <>
      <PageHeader
        title={t("SOP knowledge", "Pengetahuan SOP")}
        description={t(
          "The procedures Copilot quotes, clause by clause. Supervisors check them here before they sign off.",
          "Prosedur yang dikutip Copilot, klausul demi klausul. Supervisor memeriksanya di sini sebelum mengesahkan."
        )}
        actions={
          <>
            {knowledgeDocs.length > 0 && (
              <Button variant="secondary" onClick={() => void clearKnowledgeDocs()}>
                {t("Clear all SOPs", "Kosongkan semua SOP")}
              </Button>
            )}
            <Button variant={showAddForm ? "secondary" : "primary"} aria-expanded={showAddForm} onClick={() => setShowAddForm((prev) => !prev)}>
              {showAddForm ? t("Cancel", "Batal") : t("Type in a clause", "Ketik klausul")}
            </Button>
          </>
        }
      />

      {showAddForm && (
        <form onSubmit={handleAddSop} className="mt-7 animate-open rounded-xl bg-sheet-sunk p-6 sm:p-8">
          <h2 className="text-xl font-bold">{t("Add one SOP clause", "Tambah satu klausul SOP")}</h2>
          <div className="mt-4 grid gap-x-5 gap-y-4 md:grid-cols-2">
            {fields.map((f) => (
              <label key={f.label} className="text-sm font-semibold">
                {f.label}
                <input type="text" required={f.required} value={f.value} onChange={(e) => f.set(e.target.value)} placeholder={f.example} className="field mt-1.5 font-normal" />
              </label>
            ))}
            <label className="text-sm font-semibold md:col-span-2">
              {t("Text of the clause, as Copilot should quote it", "Isi klausul, persis seperti yang akan dikutip Copilot")}
              <textarea required rows={3} value={docExcerpt} onChange={(e) => setDocExcerpt(e.target.value)} className="field mt-1.5 font-normal" />
            </label>
          </div>
          <Button type="submit" className="mt-5">
            {t("Save clause", "Simpan klausul")}
          </Button>
        </form>
      )}

      <div className="mt-7 grid items-center gap-x-10 gap-y-7 lg:grid-cols-2">
        <Scene3D
          name="sop"
          params={{ n: Math.min(SHELF, knowledgeDocs.length - first) }}
          control={shelf}
          introKey={knowledgeDocs.length}
          onPick={(i) => setPicked(knowledgeDocs[first + Number(i)].code)}
          className="h-[300px] overflow-hidden rounded-xl bg-sheet-sunk sm:h-[430px]"
        />
        {doc ? (
          <article key={doc.code} className="animate-open">
            <h2 className="section-title text-stamp-deep">{doc.code}</h2>
            <p className="mt-1 text-lg font-semibold">{doc.title}</p>
            <p className="mt-1 text-sm text-ink-2">
              {t(`${t(doc.category)}, ${doc.sections.length} ${doc.sections.length === 1 ? "clause" : "clauses"}`, `${t(doc.category)}, ${doc.sections.length} klausul`)}
            </p>
            <div className="mt-5 max-h-[340px] space-y-6 overflow-y-auto pr-3" tabIndex={0} role="group" aria-label={t(`Clauses of ${doc.code}`, `Klausul ${doc.code}`)}>
              {doc.sections.map((sec, i) => (
                <figure key={i}>
                  <figcaption className="font-semibold">{sec.clause}</figcaption>
                  <blockquote className="mt-2.5 border-l-4 border-stamp pl-5 text-lg leading-relaxed">{sec.content}</blockquote>
                </figure>
              ))}
            </div>
            <button type="button" onClick={() => handleAskCopilot(doc)} className="textlink mt-6">
              {t("Ask Copilot to summarize it", "Minta Copilot meringkasnya")}
            </button>
          </article>
        ) : (
          <div>
            <h2 className="section-title">{t("The shelf is empty", "Raknya masih kosong")}</h2>
            <p className="mt-2.5 max-w-[46ch] text-ink-2">
              {t(
                "Copilot only quotes procedures kept here. Upload your plant's SOPs below, or load samples to try it.",
                "Copilot hanya mengutip prosedur yang ada di sini. Unggah SOP pabrik Anda di bawah, atau muat contoh untuk mencobanya."
              )}
            </p>
            <Button variant="secondary" className="mt-6" onClick={() => void loadSampleSops()}>
              {t("Load sample SOPs", "Muat SOP contoh")}
            </Button>
          </div>
        )}
      </div>

      {knowledgeDocs.length > 0 && (
        <div role="group" aria-label={t("Select an SOP", "Pilih SOP")} className="mt-6 flex flex-wrap gap-3.5">
          {knowledgeDocs.map((d) => (
            <button key={d.id} type="button" aria-pressed={d === doc} onClick={() => setPicked(d.code)} className="chip tabular text-sm">
              {d.code}
            </button>
          ))}
        </div>
      )}

      <SopUpload />
    </>
  );
}

function KnowledgePageWithParams() {
  const searchParams = useSearchParams();
  const docParam = searchParams.get("doc");
  return <KnowledgeContent key={docParam || "all"} initialDocCode={docParam} />;
}

export default function KnowledgePage() {
  return (
    <Suspense fallback={null}>
      <KnowledgePageWithParams />
    </Suspense>
  );
}
