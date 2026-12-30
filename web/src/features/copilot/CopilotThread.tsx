"use client";

import React, { useState, useRef, useEffect } from "react";
import { ChatMessage, CopilotStatus, ManufacturingRole } from "@/types";
import { CitationBadge } from "./CitationBadge";
import { X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Cube } from "@/components/ui/Cube";
import { useT } from "@/lib/i18n";

// Indonesian prompts make Copilot answer in Indonesian.
const STARTER_PROMPTS: [string, string][] = [
  ["What needs attention first today?", "Apa yang paling perlu diperhatikan hari ini?"],
  ["Summarize current schedule risks and bottlenecks", "Ringkas risiko dan hambatan jadwal saat ini"],
  ["Summarize my uploaded SOP clauses and checks", "Ringkas klausul SOP yang saya unggah dan pemeriksaannya"],
  ["Which critical-path tasks have the highest slip risk?", "Tugas jalur kritis mana yang risiko mundurnya tertinggi?"],
];

interface CopilotThreadProps {
  activeRole: ManufacturingRole;
  messages: ChatMessage[];
  isLoading: boolean;
  isApiLive: boolean;
  copilotStatus: CopilotStatus;
  onSendQuery: (query: string) => Promise<void>;
  onClearChat: () => void;
  onReviewPendingAction?: () => void;
  compact?: boolean;
  headerTitle?: string;
  onClose?: () => void;
}

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedReply({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i++;
      continue;
    }

    const ordered = /^\d+\.\s+/.test(trimmed);
    const listRegex = ordered ? /^\d+\.\s+/ : /^[-*]\s+/;
    if (listRegex.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && listRegex.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(listRegex, ""));
        i++;
      }
      const Tag = ordered ? "ol" : "ul";
      blocks.push(
        <Tag
          key={`list-${i}`}
          className={`${ordered ? "list-decimal" : "list-disc"} space-y-1.5 pl-6`}
        >
          {items.map((item, j) => (
            <li key={j}>{renderInlineBold(item)}</li>
          ))}
        </Tag>
      );
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push(
      <p key={`p-${i}`}>{renderInlineBold(paraLines.join(" "))}</p>
    );
  }

  return <div className="space-y-2.5">{blocks}</div>;
}

/** Copilot transcript and composer, used on /dashboard/copilot and in the drawer (`compact`). */
export const CopilotThread: React.FC<CopilotThreadProps> = ({
  activeRole,
  messages,
  isLoading,
  isApiLive,
  copilotStatus,
  onSendQuery,
  onClearChat,
  onReviewPendingAction,
  compact = false,
  headerTitle,
  onClose,
}) => {
  const t = useT();
  const [inputValue, setInputValue] = useState("");
  const messagesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = messagesRef.current;
    if (list) list.scrollTo({ top: list.scrollHeight, behavior: "smooth" });
  }, [messages, isLoading]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = inputValue.trim();
    if (!query || isLoading) return;
    setInputValue("");
    await onSendQuery(query);
  };

  const isCloudAiActive = isApiLive && copilotStatus.llm_configured;
  const providerName = copilotStatus.provider === "deepseek" ? "DeepSeek" : "Gemini";
  const engine = isCloudAiActive
    ? copilotStatus.model || providerName
    : isApiLive
      ? t("SOP retrieval", "Pencarian SOP")
      : t("Offline SOP index", "Indeks SOP offline");

  const latestCopilotIdx = messages.reduce(
    (acc, m, idx) => (m.sender === "copilot" ? idx : acc),
    -1
  );

  const starters = (
    <div className="flex flex-wrap gap-3.5">
      {STARTER_PROMPTS.map((pair) => t(...pair)).map((prompt) => (
        <button key={prompt} type="button" disabled={isLoading} onClick={() => void onSendQuery(prompt)} className="chip text-sm disabled:cursor-not-allowed disabled:opacity-50">
          {prompt}
        </button>
      ))}
    </div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={`flex items-center justify-between gap-4 border-b-2 border-rule ${compact ? "px-6 py-5" : "pb-4"}`}>
        <div className="min-w-0">
          {headerTitle && <h2 className="text-xl font-bold">{headerTitle}</h2>}
          <p className="text-sm text-ink-2">
            {t(
              `${engine}, ${copilotStatus.indexed_sops} SOPs indexed, answering for ${activeRole}`,
              `${engine}, ${copilotStatus.indexed_sops} SOP terindeks, menjawab untuk ${t(activeRole)}`
            )}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {messages.length > 0 && (
            <button type="button" onClick={onClearChat} disabled={isLoading} className="textlink text-sm disabled:opacity-50">
              {t("New chat", "Obrolan baru")}
            </button>
          )}
          {onClose && (
            <button type="button" onClick={onClose} className="-mr-2 cursor-pointer rounded-md p-2 text-ink-2 hover:bg-sheet-sunk hover:text-ink" aria-label={t("Close Copilot drawer", "Tutup panel Copilot")}>
              <X className="size-6" />
            </button>
          )}
        </div>
      </div>

      <div ref={messagesRef} aria-live="polite" className={`overflow-y-auto ${compact ? "flex-1 px-6 py-6 text-sm" : "max-h-[56vh] py-7 pr-2"}`}>
        {messages.length === 0 ? (
          <>
            <h2 className="section-title">{t("Ask about schedules, streams, or SOP clauses", "Tanyakan jadwal, aliran, atau klausul SOP")}</h2>
            <p className="mt-2 text-ink-2">
              {t("Grounded in indexed SOP documents and live plant records", "Berdasarkan dokumen SOP terindeks dan catatan pabrik terkini")}
            </p>
            {compact && <div className="mt-6">{starters}</div>}
          </>
        ) : (
          <div className="flex flex-col gap-6">
            {messages.map((msg, idx) =>
              msg.sender !== "copilot" ? (
                <div key={msg.id} className="max-w-[min(62ch,88%)] animate-open self-end">
                  <p className="whitespace-pre-line rounded-[20px_20px_4px_20px] bg-stamp px-[22px] py-4 text-white shadow-[0_5px_0_var(--color-stamp-deep)]">{msg.text}</p>
                  <p className="mt-3 text-right text-xs text-ink-3">{msg.timestamp}</p>
                </div>
              ) : (
                <article key={msg.id} className="max-w-[72ch] animate-open space-y-3 border-l-[5px] border-stamp pl-[22px]">
                  <p className="text-xs text-ink-3">
                    MDIP Copilot, {msg.llmEnhanced ? msg.model || "Cloud AI" : msg.offline ? "offline" : t("SOP retrieval", "Pencarian SOP")}, {msg.timestamp}
                  </p>
                  {msg.llmError && (
                    <p className="rounded-md bg-warn-wash px-4 py-3 text-sm text-warn">
                      {t("Answered using SOP retrieval.", "Dijawab dengan pencarian SOP.")} {msg.llmError}
                    </p>
                  )}
                  <FormattedReply text={msg.text} />
                  {msg.citations && msg.citations.length > 0 && (
                    <p className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
                      <span className="text-ink-2">{t("Sources", "Sumber")}</span>
                      {msg.citations.map((cite, i) => (
                        <CitationBadge key={`${cite.doc_code}-${i}`} citation={cite} />
                      ))}
                    </p>
                  )}
                  {idx === latestCopilotIdx && onReviewPendingAction && (
                    <Button variant="secondary" size="sm" onClick={onReviewPendingAction}>
                      {t("Review pending action", "Tinjau tindakan tertunda")}
                    </Button>
                  )}
                </article>
              )
            )}
            {isLoading && (
              <p className="flex items-center gap-4 text-sm text-ink-2">
                <Cube busy className="ml-1" />
                {isCloudAiActive
                  ? t(`Writing an answer from your sources with ${providerName}…`, `Menyusun jawaban dari sumber Anda dengan ${providerName}…`)
                  : t("Searching indexed SOP clauses…", "Mencari klausul SOP terindeks…")}
              </p>
            )}
          </div>
        )}
      </div>

      {!compact && starters}
      <form onSubmit={handleSubmit} className={`flex items-center gap-4 ${compact ? "border-t-2 border-rule px-6 pb-6 pt-5" : "mt-7"}`}>
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          aria-label={t("Your question", "Pertanyaan Anda")}
          placeholder={t("Ask about schedule risk or an SOP", "Tanya risiko jadwal atau SOP")}
          className="field"
        />
        <Button type="submit" disabled={!inputValue.trim() || isLoading}>
          {t("Send", "Kirim")}
        </Button>
      </form>
    </div>
  );
};
