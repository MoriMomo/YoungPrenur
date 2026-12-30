import React from "react";
import { DecisionAction, KnowledgeDoc } from "@/types";
import { InspectionDetail, SopQuote } from "@/components/landing/InspectionDetail";
import { InspectionRow, reasonText } from "@/components/landing/inspection";
import { useT } from "@/lib/i18n";

/** Same id the backend gives the decision for a task. */
export const actionIdFor = (code: string) => `act-${code.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

/** The clause of the cited SOP that shares the most words with the task. */
function quoteFor(row: InspectionRow, action: DecisionAction | undefined, docs: KnowledgeDoc[]): SopQuote | undefined {
  const doc = docs.find((d) => d.code === action?.sourceDoc);
  if (!doc) return undefined;
  const words = new Set(`${row.task} ${row.workCenter ?? ""}`.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []);
  const shared = (text: string) => [...words].filter((w) => text.toLowerCase().includes(w)).length;
  const [best] = [...doc.sections].sort((a, b) => shared(b.content) - shared(a.content));
  return { code: doc.code, clause: best?.clause, text: best?.content };
}

/** A task's situation in one plain sentence or two. */
export function reasonFor(row: InspectionRow, t: ReturnType<typeof useT>): string {
  if (row.done) return t("Finished.", "Selesai.");
  const risk = row.risk === null ? "" : t(`${Math.round(row.risk * 100)}% risk of delay. `, `Risiko terlambat ${Math.round(row.risk * 100)}%. `);
  if (row.forecast > row.planned) return risk + t(`Needs ${row.forecast} days instead of ${row.planned}.`, `Butuh ${row.forecast} hari, bukan ${row.planned}.`);
  const reason = row.drivers?.[0];
  return reason ? `${risk}${reasonText(reason, t)}.` : risk;
}

/** The reasons and the next step for one task, with where and by whom in a single line. */
export function TaskWhy({ row, action, docs }: { row: InspectionRow; action?: DecisionAction; docs: KnowledgeDoc[] }) {
  const t = useT();
  const place = row.workCenter ? t(` at ${row.workCenter}`, ` di ${t(row.workCenter)}`) : "";
  return (
    <InspectionDetail row={row} sop={quoteFor(row, action, docs)} brief>
      <p className="mt-5 text-sm text-ink-2">
        {t(`${row.code} starts on day ${row.start}${place}.`, `${row.code} mulai pada hari ${row.start}${place}.`)}
        {action && ` ${t(`Owner: ${action.owner}`, `Pemilik: ${t(action.owner)}`)}`}
      </p>
    </InspectionDetail>
  );
}
