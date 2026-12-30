"use client";

import React from "react";
import { OperationTrackerItem } from "@/types";
import { cellFor } from "@/components/three/types";
import { Verdict, VerdictTone } from "@/components/ui/Verdict";
import { useT } from "@/lib/i18n";
import { RecordName } from "../IRoomTable";
import { station, StreamProps, StreamView } from "../StreamView";

const toneOf = (o: OperationTrackerItem): VerdictTone => (o.vibrationSensor === "NORMAL" ? "pass" : "hold");

export function OperationsTab({ rows, search, onAsk }: StreamProps<OperationTrackerItem>) {
  const t = useT();
  const vibration = {
    NORMAL: t("Normal vibration", "Getaran normal"),
    ELEVATED: t("High vibration", "Getaran tinggi"),
    CRITICAL: t("Critical vibration", "Getaran kritis"),
  };
  return (
    <StreamView
      rows={rows}
      matches={(o) => `${o.workCenter} ${o.machineId}`.toLowerCase().includes(search)}
      tone={toneOf}
      scene={(shown) => ({
        name: "line",
        params: { tasks: shown.map((o, i) => station(o.machineId, toneOf(o), `OEE ${o.oeePercent}%`, cellFor(`${o.workCenter} ${o.machineId}`, i))) },
      })}
      sceneClass={`${rows.length > 3 ? "h-[440px]" : "h-[330px]"} sm:h-[330px]`}
      columns={[
        { label: t("Work center", "Stasiun kerja"), cell: (o) => <RecordName title={o.workCenter} sub={o.machineId} /> },
        { label: t("Operator", "Operator"), cell: (o) => <>{o.operator}<span className="block text-xs text-ink-2">{o.shift}</span></> },
        { label: "OEE", cell: (o) => `${o.oeePercent}%` },
        { label: t("Spindle load", "Beban spindle"), cell: (o) => `${o.spindleUtilization}%` },
        { label: t("Vibration", "Getaran"), cell: (o) => <Verdict tone={toneOf(o)}>{vibration[o.vibrationSensor]}</Verdict> },
        { label: t("Job", "Pekerjaan"), cell: (o) => o.activeJob },
      ]}
      lead={(o) => ({
        name: `${o.machineId}, ${o.workCenter}`,
        text: t(
          `${vibration[o.vibrationSensor]}, OEE ${o.oeePercent}% and spindle load ${o.spindleUtilization}%.`,
          `${vibration[o.vibrationSensor]}, OEE ${o.oeePercent}% dan beban spindle ${o.spindleUtilization}%.`
        ),
        note: t(`Running ${o.activeJob}`, `Mengerjakan ${o.activeJob}`),
      })}
      action={t("Find the cause", "Cari penyebabnya")}
      onAction={(o) => onAsk(o.machineId, `Work center ${o.workCenter}, OEE ${o.oeePercent}%, Vibration ${o.vibrationSensor}`)}
    />
  );
}
