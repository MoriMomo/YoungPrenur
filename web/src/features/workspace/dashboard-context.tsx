"use client";

/**
 * Shared state of the signed-in dashboard: what the layout provides and every dashboard page reads
 * with useDashboard(). The layout (app/dashboard/layout.tsx) owns the state and behaviour.
 */

import React, { createContext, useContext } from "react";
import {
  AuditLogEntry,
  ChatMessage,
  CopilotStatus,
  DecisionAction,
  DelayRiskPrediction,
  KnowledgeDoc,
  ManufacturingRole,
} from "@/types";

export interface SopPayload {
  doc_code: string;
  title: string;
  clause: string;
  keywords: string[];
  excerpt: string;
}

interface DashboardContextType {
  userId: string | null;
  userName: string | null;
  selectedRole: ManufacturingRole;
  isApiLive: boolean;
  copilotStatus: CopilotStatus;
  showToast: (msg: string, tone?: "success" | "error") => void;
  askCopilotWithPrompt: (query: string) => Promise<void>;
  actions: DecisionAction[];
  setActions: React.Dispatch<React.SetStateAction<DecisionAction[]>>;
  auditLog: AuditLogEntry[];
  setReviewingAction: (act: DecisionAction | null) => void;
  knowledgeDocs: KnowledgeDoc[];
  addKnowledgeDoc: (payload: SopPayload) => Promise<{ syncedToBackend: boolean }>;
  saveSopClauses: (rows: SopPayload[]) => Promise<boolean>;
  loadSampleSops: () => Promise<void>;
  clearKnowledgeDocs: () => Promise<void>;
  chatMessages: ChatMessage[];
  isChatLoading: boolean;
  sendChatQuery: (query: string) => Promise<void>;
  clearChat: () => void;
}

const CUSTOM_SOPS_STORAGE_KEY = "mdip_custom_sops_v1";
const USER_SCHEDULE_STORAGE_KEY = "mdip_user_schedule_v1";

function userScopedKey(base: string, userId?: string | null): string | null {
  return userId ? `${base}:${userId}` : null;
}

export function readStoredCustomSops(userId?: string | null): KnowledgeDoc[] {
  const key = userScopedKey(CUSTOM_SOPS_STORAGE_KEY, userId);
  if (typeof window === "undefined" || !key) return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (d): d is KnowledgeDoc =>
        Boolean(d) &&
        typeof d === "object" &&
        typeof d.id === "string" &&
        typeof d.code === "string" &&
        typeof d.title === "string" &&
        Array.isArray(d.sections)
    );
  } catch {
    return [];
  }
}

export function writeStoredCustomSops(docs: KnowledgeDoc[], userId?: string | null): void {
  const key = userScopedKey(CUSTOM_SOPS_STORAGE_KEY, userId);
  if (typeof window === "undefined" || !key) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(docs));
  } catch {
    // Storage quota/privacy mode ignored
  }
}

export function readStoredUserSchedule(userId?: string | null): DelayRiskPrediction | null {
  const key = userScopedKey(USER_SCHEDULE_STORAGE_KEY, userId);
  if (typeof window === "undefined" || !key) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof parsed.project_name !== "string" ||
      !Array.isArray(parsed.tasks) ||
      parsed.tasks.length === 0
    ) {
      return null;
    }
    return parsed as DelayRiskPrediction;
  } catch {
    return null;
  }
}

export function writeStoredUserSchedule(pred: DelayRiskPrediction | null, userId?: string | null): void {
  const key = userScopedKey(USER_SCHEDULE_STORAGE_KEY, userId);
  if (typeof window === "undefined" || !key) return;
  try {
    if (pred) window.localStorage.setItem(key, JSON.stringify(pred));
    else window.localStorage.removeItem(key);
  } catch {
    // Storage quota/privacy mode ignored
  }
}

export function mergeKnowledgeDocs(primary: KnowledgeDoc[], secondary: KnowledgeDoc[]): KnowledgeDoc[] {
  const seen = new Set<string>();
  const out: KnowledgeDoc[] = [];
  for (const doc of [...primary, ...secondary]) {
    const key = doc.code.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(doc);
  }
  return out;
}

export const DashboardContext = createContext<DashboardContextType | null>(null);

export function useDashboard() {
  const context = useContext(DashboardContext);
  if (!context) {
    throw new Error("useDashboard must be used inside the dashboard layout");
  }
  return context;
}

export const DEFAULT_COPILOT_STATUS: CopilotStatus = {
  llm_configured: false,
  provider: "retrieval",
  model: null,
  indexed_sops: 0,
};
