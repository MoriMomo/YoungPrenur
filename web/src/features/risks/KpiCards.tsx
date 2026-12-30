import React from "react";
import { Scene3D } from "@/components/three/Scene3D";
import type { SceneParams } from "@/components/three/types";
import { CountUp } from "@/components/ui/CountUp";

export interface Kpi {
  label: string;
  value: number;
  format: (n: number) => string;
  note: string;
  scene: SceneParams;
  /** Colour class for a figure that needs attention. */
  tone?: string;
}

/** The overview's four figures, each under a small 3D model of what it counts. The first one leads. */
export function KpiCards({ kpis }: { kpis: Kpi[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-[26px] gap-y-8 xl:grid-cols-[1.35fr_1fr_1fr_1fr]">
      {kpis.map((kpi, i) => (
        <div key={i} className="flex min-w-0 flex-col border-b-4 border-rule pb-3.5">
          <Scene3D name="kpi" params={kpi.scene} className="h-24 sm:h-[130px]" />
          <dt className="order-2 text-base font-semibold leading-snug">{kpi.label}</dt>
          <dd className={`order-1 text-[34px] font-bold leading-tight ${i === 0 ? "sm:text-[56px]" : "sm:text-[42px] sm:leading-[1.65]"} ${kpi.tone ?? ""}`}>
            <CountUp value={kpi.value} format={kpi.format} />
          </dd>
          <dd className="order-3 mt-0.5 text-xs text-ink-2">{kpi.note}</dd>
        </div>
      ))}
    </dl>
  );
}
