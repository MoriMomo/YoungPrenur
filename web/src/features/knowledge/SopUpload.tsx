"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/Button";
import { FileDrop } from "@/components/ui/FileDrop";
import { extractSopFile, type SopDraft } from "@/lib/api";
import { useDashboard } from "@/features/workspace/dashboard-context";
import { useT } from "@/lib/i18n";

const MAX_BYTES = 4 * 1024 * 1024;

/** Upload an SOP file, review the clauses MDIP read from it, then save them for Copilot to cite. */
export function SopUpload() {
  const { saveSopClauses, showToast } = useDashboard();
  const t = useT();
  const [draft, setDraft] = useState<SopDraft | null>(null);
  const [keywords, setKeywords] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const read = async (file: File) => {
    setError(null);
    setBusy(true);
    try {
      const next = await extractSopFile(file);
      setDraft(next);
      setKeywords(next.keywords.join(", "));
    } catch (e) {
      setError(e instanceof Error ? e.message : t(`Could not read ${file.name}.`, `Tidak dapat membaca ${file.name}.`));
    } finally {
      setBusy(false);
    }
  };

  const update = (patch: Partial<SopDraft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const setSection = (i: number, patch: Partial<SopDraft["sections"][number]>) =>
    update({ sections: draft!.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  const save = async () => {
    if (!draft) return;
    const code = draft.doc_code.trim().toUpperCase();
    const title = draft.title.trim();
    const rows = draft.sections
      .filter((s) => s.clause.trim() && s.content.trim())
      .map((s) => ({
        doc_code: code,
        title,
        clause: s.clause.trim(),
        keywords: keywords.split(",").map((k) => k.trim().toLowerCase()).filter(Boolean).slice(0, 20),
        excerpt: s.content.trim().slice(0, 4000),
      }));
    if (!code || !title || rows.length === 0) {
      setError(t("Give the SOP a code, a title and at least one clause with text.", "Beri SOP sebuah kode, judul, dan minimal satu klausul berisi teks."));
      return;
    }
    setBusy(true);
    try {
      if (!(await saveSopClauses(rows))) throw new Error();
      showToast(t(`Saved ${rows.length} clauses of ${code}; Copilot can cite them now`, `${rows.length} klausul ${code} tersimpan; Copilot kini bisa mengutipnya`));
      setDraft(null);
    } catch {
      setError(t("Could not save the clauses. Check your connection and try again.", "Klausul tidak dapat disimpan. Periksa koneksi Anda lalu coba lagi."));
    } finally {
      setBusy(false);
    }
  };

  const problem = error && (
    <p role="alert" className="mt-4 rounded-md bg-hold-wash px-4 py-3 text-sm font-medium text-hold">
      {error}
    </p>
  );

  if (!draft) {
    return (
      <FileDrop accept=".pdf,.docx,.rtf,.txt,.md" maxBytes={MAX_BYTES} disabled={busy} onFile={read} onReject={setError} className="mt-14 border-y-2 border-rule py-8">
        {(open) => (
          <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-5">
            <div className="min-w-0 flex-1 basis-[320px]">
              <h2 className="section-title">{t("Upload an SOP document", "Unggah dokumen SOP")}</h2>
              <p className="mt-1.5 max-w-[62ch] text-ink-2">
                {t(
                  "Drop a PDF, Word, RTF or text file here, up to 4 MB. You review every clause before anything is saved.",
                  "Letakkan file PDF, Word, RTF, atau teks di sini, maksimal 4 MB. Anda meninjau setiap klausul sebelum apa pun disimpan."
                )}
              </p>
              {problem}
            </div>
            <Button onClick={open} disabled={busy}>
              {busy ? t("Reading the file…", "Membaca file…") : t("Choose SOP file", "Pilih file SOP")}
            </Button>
          </div>
        )}
      </FileDrop>
    );
  }

  const n = draft.sections.length;
  const clauses = t(n === 1 ? "1 clause" : `${n} clauses`, `${n} klausul`);

  return (
    <section aria-labelledby="sop-review-title" className="mt-14 animate-open rounded-xl bg-sheet-sunk p-6 sm:p-8">
      <h2 id="sop-review-title" className="section-title">
        {t("Check what was read", "Periksa hasil bacaan")}
      </h2>
      <p className="mt-1.5 max-w-[70ch] text-ink-2">
        {clauses} {t("from", "dari")} <b className="font-semibold text-ink">{draft.filename}</b>.{" "}
        {t("Fix anything that was read wrong, then save.", "Perbaiki yang salah terbaca, lalu simpan.")}
      </p>
      <div className="mt-6 grid gap-x-5 gap-y-4 sm:grid-cols-3">
        <label className="text-sm font-semibold">
          {t("SOP code", "Kode SOP")}
          <input className="field mt-1.5 font-normal" value={draft.doc_code} onChange={(e) => update({ doc_code: e.target.value })} />
        </label>
        <label className="text-sm font-semibold sm:col-span-2">
          {t("Title", "Judul")}
          <input className="field mt-1.5 font-normal" value={draft.title} onChange={(e) => update({ title: e.target.value })} />
        </label>
        <label className="text-sm font-semibold sm:col-span-3">
          {t("Keywords, separated by commas", "Kata kunci, pisahkan dengan koma")}
          <input className="field mt-1.5 font-normal" value={keywords} onChange={(e) => setKeywords(e.target.value)} />
        </label>
      </div>
      <ol className="mt-7 max-h-[34rem] space-y-6 overflow-y-auto pr-3">
        {draft.sections.map((s, i) => (
          <li key={i} className="border-t-2 border-rule-strong pt-4">
            <div className="flex items-center gap-4">
              <input aria-label={t(`Clause ${i + 1} name`, `Nama klausul ${i + 1}`)} className="field font-semibold" value={s.clause} onChange={(e) => setSection(i, { clause: e.target.value })} />
              <button
                type="button"
                aria-label={t(`Remove ${s.clause}`, `Hapus ${s.clause}`)}
                onClick={() => update({ sections: draft.sections.filter((_, j) => j !== i) })}
                className="textlink shrink-0 text-sm"
              >
                {t("Remove", "Hapus")}
              </button>
            </div>
            <textarea aria-label={t(`Clause ${i + 1} text`, `Teks klausul ${i + 1}`)} rows={3} className="field mt-2.5" value={s.content} onChange={(e) => setSection(i, { content: e.target.value })} />
          </li>
        ))}
      </ol>
      {problem}
      <div className="mt-6 flex flex-wrap gap-4">
        <Button onClick={save} disabled={busy}>
          {busy ? t("Saving…", "Menyimpan…") : `${t("Save", "Simpan")} ${clauses}`}
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            setDraft(null);
            setError(null);
          }}
          disabled={busy}
        >
          {t("Discard", "Buang")}
        </Button>
      </div>
    </section>
  );
}
