"use client";

import React from "react";
import { MaterialDeliveryItem } from "@/types";
import { Verdict, VerdictTone } from "@/components/ui/Verdict";
import { useT } from "@/lib/i18n";
import { RecordName } from "../IRoomTable";
import { station, StreamProps, StreamView } from "../StreamView";

const TONE: Record<MaterialDeliveryItem["status"], VerdictTone> = { Critical: "hold", "At Risk": "warn", Normal: "pass" };

/** Each drum is a material lot: the taller it stands, the more hours of stock are left. */
export function MaterialTab({ rows, search, onAsk }: StreamProps<MaterialDeliveryItem>) {
  const t = useT();
  const hours = (m: MaterialDeliveryItem) => t(`${m.stockCoverHours} hours left`, `sisa ${m.stockCoverHours} jam`);
  return (
    <StreamView
      rows={rows}
      matches={(m) => `${m.partNumber} ${m.supplier}`.toLowerCase().includes(search)}
      tone={(m) => TONE[m.status]}
      scene={(shown) => ({
        name: "cpm",
        params: { tasks: shown.map((m) => station(m.partNumber, TONE[m.status], "", 0, m.stockCoverHours)), days: t("hours", "jam"), apart: true },
      })}
      columns={[
        { label: t("Part", "Part"), cell: (m) => <RecordName title={m.partNumber} sub={m.description} /> },
        { label: t("Supplier", "Pemasok"), cell: (m) => m.supplier },
        { label: t("Arrives", "Tiba"), cell: (m) => m.eta },
        { label: t("Stock", "Stok"), cell: (m) => <span className={m.status === "Critical" ? "font-bold text-hold" : ""}>{hours(m)}</span> },
        { label: t("Shortage risk", "Risiko kehabisan"), cell: (m) => <Verdict tone={TONE[m.status]}>{`${t(m.status)} ${Math.round(m.riskScore * 100)}%`}</Verdict> },
        { label: "PO", cell: (m) => m.openPo },
      ]}
      lead={(m) => ({
        name: `${m.partNumber}, ${m.supplier}`,
        text: t(
          `${m.stockCoverHours} hours of stock are left, and this supplier takes ${m.supplierLeadDays} days to deliver.`,
          `Stok tersisa ${m.stockCoverHours} jam, sedangkan pemasok ini butuh ${m.supplierLeadDays} hari untuk mengirim.`
        ),
        note: t(`Open order ${m.openPo}, expected ${m.eta}`, `PO terbuka ${m.openPo}, perkiraan tiba ${m.eta}`),
      })}
      action={t("Mitigate", "Mitigasi")}
      onAction={(m) => onAsk(m.partNumber, `Stock cover ${m.stockCoverHours}h vs Lead time ${m.supplierLeadDays}d, PO ${m.openPo}`)}
    />
  );
}
