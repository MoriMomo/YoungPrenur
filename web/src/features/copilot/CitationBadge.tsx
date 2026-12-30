"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CitationItem } from "@/types";
import { useT } from "@/lib/i18n";

/** Link to the SOP clause behind an answer; hover or focus shows the quoted text. */
export const CitationBadge: React.FC<{ citation: CitationItem }> = ({ citation }) => {
  const t = useT();
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-block max-w-full" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <Link
        href={`/dashboard/knowledge?doc=${encodeURIComponent(citation.doc_code)}`}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="textlink break-words"
        aria-label={t(`Open ${citation.doc_code} ${citation.clause ?? ""} in the knowledge base`, `Buka ${citation.doc_code} ${citation.clause ?? ""} di basis pengetahuan`)}
      >
        {citation.doc_code} {citation.clause}
      </Link>
      {open && citation.excerpt && (
        <span className="pointer-events-none absolute bottom-full left-0 z-50 mb-3 block w-72 animate-open rounded-md bg-ink px-4 py-3 text-xs font-normal text-white shadow-lg">
          <b className="block font-semibold">{citation.title || citation.doc_code}</b>
          <span className="mt-1 block">“{citation.excerpt}”</span>
        </span>
      )}
    </span>
  );
};
