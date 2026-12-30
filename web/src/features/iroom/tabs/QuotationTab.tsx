"use client";

import React from "react";
import { QuotationPoItem } from "@/types";
import { Verdict, VerdictTone } from "@/components/ui/Verdict";
import { useT } from "@/lib/i18n";
import { RecordName } from "../IRoomTable";
import { StreamProps, StreamView } from "../StreamView";

const toneOf = (q: QuotationPoItem): VerdictTone => (q.status === "PO Issued" ? "pass" : "warn");

/** Orders are paper, not machines: the scene is a stack with one slab per order, in the colour of its status. */
export function QuotationTab({ rows, search, onAsk }: StreamProps<QuotationPoItem>) {
  const t = useT();
  return (
    <StreamView
      rows={rows}
      matches={(q) => `${q.poNumber} ${q.vendorName}`.toLowerCase().includes(search)}
      tone={toneOf}
      scene={(shown) => ({ name: "ledger", params: { n: shown.length, tones: shown.map(toneOf) } })}
      sceneClass="h-[230px]"
      columns={[
        { label: "PO", cell: (q) => <RecordName title={q.poNumber} sub={q.quotationRef} /> },
        { label: t("Vendor", "Vendor"), cell: (q) => q.vendorName },
        { label: t("Value", "Nilai"), cell: (q) => <b className="whitespace-nowrap font-semibold">{q.totalValueIdr}</b> },
        { label: t("Payment", "Pembayaran"), cell: (q) => q.paymentTerm },
        { label: "Status", cell: (q) => <Verdict tone={toneOf(q)}>{t(q.status)}</Verdict> },
        { label: t("Priority", "Prioritas"), cell: (q) => (q.expedited ? t("Expedite", "Percepat") : t("Standard", "Standar")) },
      ]}
      lead={(q) => ({
        name: `${q.poNumber}, ${q.vendorName}`,
        text: t(`${q.totalValueIdr}, ${q.paymentTerm}. Status: ${q.status}.`, `${q.totalValueIdr}, ${q.paymentTerm}. Status: ${t(q.status)}.`),
        note: t(`Quotation ${q.quotationRef}`, `Penawaran ${q.quotationRef}`),
      })}
      action={t("Assess PO", "Nilai PO")}
      onAction={(q) => onAsk(q.poNumber, `Vendor ${q.vendorName}, value ${q.totalValueIdr}, term ${q.paymentTerm}`)}
    />
  );
}
