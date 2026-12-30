import type { VerdictTone } from "@/components/ui/Verdict";

/** One schedule task as a scene draws it. Text arrives already translated. */
export type SceneTask = {
  code: string;
  name: string;
  tone: VerdictTone;
  /** Which of the six work cells stands for this task; see `cellFor`. */
  cell: number;
  station: string;
  /** Verdict with its risk, such as "Hold 80%". */
  verdict: string;
  start: number;
  plan: number;
  forecast: number;
};

export type SceneName =
  | "line" | "upload" | "steps" | "gantt" | "method" | "roles" | "pilot" | "tier"
  | "addon" | "medal" | "gate" | "sop" | "cpm" | "kpi" | "ledger";

export type SceneParams = {
  tasks?: SceneTask[];
  /** Unit in front of day numbers: "d" or "h". */
  day?: string;
  /** Days the timeline shows at least, so bars have room to move later. */
  horizon?: number;
  days?: string;
  /** The drums are separate items, so no path joins them. */
  apart?: boolean;
  /** Four floor labels for each role. */
  figures?: string[][];
  labels?: string[];
  tones?: VerdictTone[];
  n?: number;
  value?: number;
  light?: boolean;
  /** The camera tracks page scroll. */
  travel?: boolean;
};

const CELL_WORDS = [
  /receiv|ingot|terima|material|intake|dok|procure|raw/i,
  /cnc|mill|machin|mesin|bubut|turn|drill/i,
  /furnace|heat|tungku|panas|treat|weld|paint|coat/i,
  /stamp|press|die|fat|forming|assembl|rakit/i,
  /cmm|quality|inspect|mutu|qa|qc|test/i,
  /ship|pack|logist|kirim|kemas|dispatch|deliver/i,
];

/** Work cell that best matches a task's station and name; the position in the line decides when no word does. */
export function cellFor(text: string, index: number) {
  const hit = CELL_WORDS.findIndex((w) => w.test(text));
  return hit >= 0 ? hit : index % CELL_WORDS.length;
}
