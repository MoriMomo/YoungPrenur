"use client";

import React from "react";
import { Menu, MessageSquareText, RotateCcw } from "lucide-react";
import { ManufacturingRole } from "@/types";
import { ROLES } from "@/lib/mock-data";
import { Button } from "@/components/ui/Button";
import { useT } from "@/lib/i18n";

interface TopbarProps {
  selectedRole: ManufacturingRole;
  onSelectRole: (role: ManufacturingRole) => void;
  onRefresh: () => void;
  isApiLive: boolean;
  onOpenMobileMenu: () => void;
  onOpenCopilot: () => void;
  userName?: string | null;
  onSignOut: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({
  selectedRole,
  onSelectRole,
  onRefresh,
  isApiLive,
  onOpenMobileMenu,
  onOpenCopilot,
  userName,
  onSignOut,
}) => {
  const t = useT();

  return (
    <header className="sticky top-0 z-30 bg-sheet px-4 sm:px-8 xl:px-[46px]">
      <div className="mx-auto flex max-w-[1240px] items-center gap-3 border-b-2 border-rule py-4 sm:gap-5">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="-ml-2 shrink-0 cursor-pointer rounded-md p-2.5 hover:bg-sheet-sunk lg:hidden"
          aria-label={t("Open navigation menu", "Buka menu navigasi")}
        >
          <Menu className="size-6" />
        </button>
        <div className="min-w-0 flex-1 leading-snug max-md:invisible">
          <p className="truncate text-lg font-bold">{userName || t("Your workspace", "Ruang kerja Anda")}</p>
          <p className="truncate text-sm text-ink-2">
            {isApiLive ? t("Live data from the MDIP service", "Data langsung dari layanan MDIP") : t("Service offline, showing saved data", "Layanan offline, menampilkan data tersimpan")}
          </p>
        </div>

        <label className="flex min-w-0 items-center gap-2.5 text-sm font-semibold">
          <span className="max-xl:sr-only">{t("Viewing as", "Lihat sebagai")}</span>
          <select value={selectedRole} onChange={(e) => onSelectRole(e.target.value as ManufacturingRole)} className="field min-w-0 max-w-[230px] cursor-pointer truncate py-2.5 pl-3.5 pr-2 font-normal">
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {t(role)}
              </option>
            ))}
          </select>
        </label>

        <Button
          variant="ghost"
          size="sm"
          onClick={onRefresh}
          className="max-sm:hidden"
          title={t("Check the service and refresh data", "Periksa layanan dan muat ulang data")}
          aria-label={t("Refresh data", "Muat ulang data")}
        >
          <RotateCcw className="size-5" />
        </Button>
        <Button size="sm" onClick={onOpenCopilot} aria-label={t("Ask copilot", "Tanya copilot")} className="shrink-0">
          <MessageSquareText className="size-5 sm:hidden" />
          <span className="max-sm:hidden">{t("Ask copilot", "Tanya copilot")}</span>
        </Button>
        <button type="button" onClick={onSignOut} className="textlink shrink-0 text-sm max-xl:hidden">
          {t("Sign out", "Keluar")}
        </button>
      </div>
    </header>
  );
};
