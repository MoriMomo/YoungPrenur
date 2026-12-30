"use client";

import React, { useEffect, useState } from "react";
import { Scene3D, useScene } from "@/components/three/Scene3D";
import type { SceneName, SceneParams, SceneTask } from "@/components/three/types";
import { Button } from "@/components/ui/Button";
import type { VerdictTone } from "@/components/ui/Verdict";
import { useT } from "@/lib/i18n";
import { Column, IRoomTable } from "./IRoomTable";

/** Props every stream tab receives from the workspace. */
export interface StreamProps<T> {
  rows: T[];
  /** Lower-case search text. */
  search: string;
  onAsk: (entityName: string, detail: string) => void;
}

/** A record as a station or drum in a 3D scene. */
export const station = (name: string, tone: VerdictTone, verdict: string, cell = 0, amount = 0): SceneTask => ({
  code: name,
  name,
  tone,
  cell,
  station: name,
  verdict,
  start: 0,
  plan: amount,
  forecast: amount,
});

/** The one record that needs a person now, on the product's blue. */
export function PriorityPanel({
  title,
  name,
  note,
  children,
  actions,
}: {
  title: string;
  name: string;
  note?: string;
  children: React.ReactNode;
  actions: React.ReactNode;
}) {
  return (
    <section className="on-royal mt-10 grid items-center gap-x-10 gap-y-7 rounded-2xl bg-stamp px-6 py-8 text-white shadow-[0_10px_0_var(--color-stamp-deep)] sm:px-11 sm:py-9 lg:grid-cols-[1.7fr_auto]">
      <div>
        <h2 className="section-title">{title}</h2>
        <h3 className="mt-1 text-lg font-semibold">{name}</h3>
        <p className="mt-3 max-w-[56ch] text-lg font-medium leading-normal">{children}</p>
        {note && <p className="mt-3 text-sm">{note}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-4">{actions}</div>
    </section>
  );
}

const RANK: Record<VerdictTone, number> = { hold: 0, warn: 1, info: 2, neutral: 2, pass: 2 };

/** One stream of plant records: a 3D scene, its table, and the record to act on first. */
export function StreamView<T extends { id: string }>({
  rows,
  matches,
  tone,
  scene,
  sceneClass = "h-[300px]",
  columns,
  lead,
  action,
  onAction,
}: {
  rows: T[];
  matches: (row: T) => boolean;
  tone: (row: T) => VerdictTone;
  /** Draws up to six records, most urgent first. */
  scene: (rows: T[]) => { name: SceneName; params: SceneParams };
  sceneClass?: string;
  columns: Column<T>[];
  lead: (row: T) => { name: string; text: string; note: string };
  action: string;
  onAction: (row: T) => void;
}) {
  const t = useT();
  const board = useScene();
  const [picked, setPicked] = useState<string | null>(null);

  const ranked = [...rows].sort((a, b) => RANK[tone(a)] - RANK[tone(b)]);
  const shown = ranked.slice(0, 6);
  const at = shown.findIndex((r) => r.id === picked);
  useEffect(() => {
    board.select(...(at >= 0 ? [at] : []));
  }, [board, at]);

  const row = rows.find((r) => r.id === picked) ?? ranked[0];
  const visible = rows.filter(matches);
  const { name, text, note } = lead(row);
  const ask = {
    label: t("Action", "Tindakan"),
    cell: (r: T) => (
      <button type="button" onClick={() => onAction(r)} className="textlink whitespace-nowrap">
        {action}
      </button>
    ),
  };

  return (
    <>
      <Scene3D
        {...scene(shown)}
        control={board}
        introKey={rows.length}
        onPick={(i) => setPicked(shown[Number(i)].id)}
        className={`mt-7 overflow-hidden rounded-xl bg-sheet-sunk ${sceneClass}`}
      />
      {visible.length > 0 ? (
        <IRoomTable columns={[...columns, ask]} rows={visible} picked={row.id} onPick={setPicked} />
      ) : (
        <p role="status" className="mt-8">
          {t("No record matches this search.", "Tidak ada catatan yang cocok dengan pencarian ini.")}
        </p>
      )}
      <PriorityPanel
        title={RANK[tone(row)] < 2 ? t("Act on this first", "Tangani ini lebih dulu") : t("Nothing urgent here", "Tidak ada yang mendesak")}
        name={name}
        note={note}
        actions={
          <Button variant="light" onClick={() => onAction(row)}>
            {t("Ask Copilot what to do", "Tanya Copilot harus apa")}
          </Button>
        }
      >
        {text}
      </PriorityPanel>
    </>
  );
}
