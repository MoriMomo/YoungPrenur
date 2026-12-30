import React from "react";

const COLOR = { color: "text-stamp", dark: "text-ink", light: "text-white" };

/** The mark: a hexagonal nut around three linked tasks, in one flat colour. */
export function MdipLogo({ variant = "color", size = 32, className = "" }: { variant?: keyof typeof COLOR; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" stroke="currentColor" aria-hidden="true" className={`shrink-0 ${COLOR[variant]} ${className}`}>
      <polygon points="32,6 54.5,19 54.5,45 32,58 9.5,45 9.5,19" strokeWidth="4.6" strokeLinejoin="round" />
      <circle cx="18" cy="42" r="3.6" strokeWidth="3.2" />
      <circle cx="32" cy="32" r="3.8" strokeWidth="3.2" />
      <circle cx="46" cy="22" r="3.6" strokeWidth="3.2" />
      <path d="M21.1 39.8 26.6 35.8M35.1 29.8 40.6 25.8" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M28.6 34.4 24.3 34.5 27.1 38.5zM42.6 24.4 38.3 24.5 41.1 28.5z" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Mark, wordmark and one line under it; used by every header and the sidebar. */
export function Brand({ sub, light = false }: { sub: string; light?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <MdipLogo variant={light ? "light" : "color"} size={42} />
      <span className="leading-tight">
        <span className="block text-xl font-bold">MDIP</span>
        <span className={`hidden text-xs min-[480px]:block sm:text-sm ${light ? "text-[#c3d0ff]" : "text-ink-2"}`}>{sub}</span>
      </span>
    </span>
  );
}
