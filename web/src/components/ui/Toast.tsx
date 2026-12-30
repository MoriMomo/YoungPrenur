"use client";

import React, { useEffect, useState } from "react";

interface ToastProps {
  message: string | null;
  tone?: "success" | "error";
  onClear: () => void;
}

export const Toast: React.FC<ToastProps> = ({ message, tone = "success", onClear }) => {
  // The last message stays in place while it slides back out.
  const [last, setLast] = useState({ message, tone });
  if (message && (message !== last.message || tone !== last.tone)) setLast({ message, tone });

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onClear, tone === "error" ? 4200 : 2800);
    return () => clearTimeout(timer);
  }, [message, tone, onClear]);

  return (
    <div
      role={last.tone === "error" ? "alert" : "status"}
      data-show={Boolean(message)}
      className={`pointer-events-none fixed inset-x-4 bottom-6 z-[60] mx-auto w-fit max-w-[620px] rounded-lg px-6 py-3.5 text-sm text-white shadow-[0_6px_0_rgb(12_22_55/0.3)] transition-[translate,visibility] duration-300 ease-settle data-[show=false]:invisible data-[show=false]:translate-y-[180%] ${
        last.tone === "error" ? "bg-hold" : "bg-ink"
      }`}
    >
      {last.message}
    </div>
  );
};
