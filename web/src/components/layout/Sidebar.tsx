"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DeploymentMode } from "@/types";
import { Brand } from "@/components/ui/MdipLogo";
import { Cube } from "@/components/ui/Cube";
import { LangSwitch, useT } from "@/lib/i18n";

interface SidebarProps {
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  pendingActionsCount: number;
  isApiLive: boolean;
  deploymentMode: DeploymentMode;
  onChangeDeploymentMode: (mode: DeploymentMode) => void;
  onSignOut: () => void;
}

const NAV: { name: [string, string]; href: string }[] = [
  { name: ["Overview", "Ringkasan"], href: "/dashboard" },
  { name: ["Plant records", "Catatan pabrik"], href: "/dashboard/iroom" },
  { name: ["Scheduler", "Penjadwal"], href: "/dashboard/scheduler" },
  { name: ["Prediction history", "Riwayat prediksi"], href: "/dashboard/history" },
  { name: ["SOP knowledge", "Pengetahuan SOP"], href: "/dashboard/knowledge" },
  { name: ["Copilot", "Copilot"], href: "/dashboard/copilot" },
];

const FOOT_LINK = "block w-full cursor-pointer py-1.5 text-left underline-offset-4 hover:text-white hover:underline";

export const Sidebar: React.FC<SidebarProps> = ({
  isOpenMobile,
  onCloseMobile,
  pendingActionsCount,
  isApiLive,
  deploymentMode,
  onChangeDeploymentMode,
  onSignOut,
}) => {
  const pathname = usePathname();
  const t = useT();
  const isActive = (href: string) => (href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(href));

  return (
    <>
      {isOpenMobile && <div className="fixed inset-0 z-40 bg-ink/45 lg:hidden" onClick={onCloseMobile} aria-hidden="true" />}

      <aside
        className={`on-royal fixed inset-y-0 left-0 z-50 flex w-[290px] shrink-0 flex-col gap-6 overflow-y-auto bg-stamp-deep px-[22px] py-7 text-white transition-[translate,visibility] duration-300 lg:visible lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          isOpenMobile ? "translate-x-0" : "invisible -translate-x-full"
        }`}
      >
        <Link href="/dashboard" onClick={onCloseMobile}>
          <Brand light sub={t("Decision cockpit", "Kokpit keputusan")} />
        </Link>

        <nav aria-label={t("Dashboard", "Dasbor")} className="flex flex-1 flex-col gap-1.5">
          {NAV.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onCloseMobile}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-4 rounded-md px-3.5 py-3 transition-[background-color,translate] duration-200 ${
                  active ? "bg-stamp font-bold shadow-[0_5px_0_rgb(0_0_0/0.28)]" : "font-medium hover:translate-x-1 hover:bg-white/10"
                }`}
              >
                <Cube />
                <span className="min-w-0 flex-1 truncate">{t(...item.name)}</span>
                {item.href === "/dashboard" && pendingActionsCount > 0 && (
                  <span
                    className="tabular rounded-sm bg-white px-2 text-sm font-bold text-stamp-deep"
                    aria-label={t(`${pendingActionsCount} decisions awaiting sign-off`, `${pendingActionsCount} keputusan menunggu pengesahan`)}
                  >
                    {pendingActionsCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-4 text-sm text-[#c3d0ff]">
          <div>
            <div role="group" aria-label={t("Deployment mode", "Mode deployment")} className="flex gap-1 rounded-md bg-white/10 p-1">
              {(["saas", "internal"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={deploymentMode === mode}
                  onClick={() => onChangeDeploymentMode(mode)}
                  className="flex-1 cursor-pointer whitespace-nowrap rounded-sm px-1 py-1.5 font-semibold transition-colors hover:text-white aria-pressed:bg-white aria-pressed:text-stamp-deep"
                >
                  {mode === "saas" ? "Cloud" : "On-premises"}
                </button>
              ))}
            </div>
            <p className="mt-2.5 text-xs">
              {deploymentMode === "internal"
                ? t("The MDIP server reads documents and answers Copilot questions itself.", "Server MDIP membaca dokumen dan menjawab pertanyaan Copilot sendiri.")
                : t(
                    "DeepSeek or Google Gemini may read PDF and Word schedules and Copilot questions.",
                    "DeepSeek atau Google Gemini dapat membaca jadwal PDF dan Word serta pertanyaan Copilot."
                  )}
            </p>
          </div>
          <p className="lg:hidden">
            {isApiLive ? t("Live data from the MDIP service", "Data langsung dari layanan MDIP") : t("Offline mode (local cache)", "Mode offline (cache lokal)")}
          </p>
          <LangSwitch className="w-fit" />
          <div>
            <Link href="/" className={FOOT_LINK}>
              {t("Public site", "Situs publik")}
            </Link>
            <button
              type="button"
              onClick={() => {
                onCloseMobile();
                onSignOut();
              }}
              className={FOOT_LINK}
            >
              {t("Switch role or sign out", "Ganti peran atau keluar")}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
