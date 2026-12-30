"use client";

import React from "react";
import { useDashboard } from "@/features/workspace/dashboard-context";
import { PageHeader } from "@/components/ui/PageHeader";
import { Scene3D } from "@/components/three/Scene3D";
import { CopilotThread } from "@/features/copilot/CopilotThread";
import { useT } from "@/lib/i18n";

export default function CopilotPage() {
  const t = useT();
  const {
    selectedRole,
    isApiLive,
    copilotStatus,
    chatMessages,
    isChatLoading,
    sendChatQuery,
    clearChat,
    actions,
    setReviewingAction,
  } = useDashboard();

  const nextPendingAction = actions.find((a) => !a.flagged);

  return (
    <>
      <div className="mb-7 flex items-center gap-[18px]">
        <Scene3D name="medal" className="h-[96px] w-[96px] shrink-0" />
        <PageHeader
          title="Copilot"
          description={t(
            "Answers only from the indexed SOP documents and plant streams, with a citation for every clause it relies on",
            "Menjawab hanya dari dokumen SOP terindeks dan aliran pabrik, dengan kutipan untuk setiap klausul yang menjadi dasarnya"
          )}
        />
      </div>
      <CopilotThread
        activeRole={selectedRole}
        messages={chatMessages}
        isLoading={isChatLoading}
        isApiLive={isApiLive}
        copilotStatus={copilotStatus}
        onSendQuery={sendChatQuery}
        onClearChat={clearChat}
        onReviewPendingAction={nextPendingAction ? () => setReviewingAction(nextPendingAction) : undefined}
      />
    </>
  );
}
