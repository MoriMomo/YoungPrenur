"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { Brand } from "@/components/ui/MdipLogo";
import { LinkButton } from "@/components/ui/Button";
import { LangSwitch, useT } from "@/lib/i18n";

/** Header of the public pages. */
export function Navbar() {
  const [open, setOpen] = useState(false);
  const t = useT();
  const links = [
    { href: "/#method", label: t("Method", "Metode") },
    { href: "/#roles", label: t("Roles", "Peran") },
    { href: "/#plans", label: t("Plans", "Paket") },
    { href: "/login", label: t("Sign in", "Masuk") },
  ];

  return (
    <header className="wrap py-4 lg:py-6">
      <div className="flex items-center justify-between gap-4">
        <Link href="/" aria-label={t("MDIP home", "Beranda MDIP")}>
          <Brand sub={t("Manufacturing Decision Intelligence", "Intelijen Keputusan Manufaktur")} />
        </Link>
        <div className="flex items-center gap-2 lg:hidden">
          <LangSwitch />
          <button
            type="button"
            onClick={() => setOpen(!open)}
            className="grid size-11 cursor-pointer place-items-center rounded-md hover:bg-sheet-sunk"
            aria-label={t("Menu", "Menu")}
            aria-expanded={open}
            aria-controls="site-menu"
          >
            {open ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
        <nav aria-label={t("Main", "Utama")} className="hidden items-center gap-7 lg:flex">
          {links.slice(0, 3).map((l) => (
            <Link key={l.href} href={l.href} className="font-medium transition-colors hover:text-stamp">
              {l.label}
            </Link>
          ))}
          <LangSwitch />
          <Link href="/login" className="font-medium transition-colors hover:text-stamp">
            {links[3].label}
          </Link>
          <LinkButton href="/login?mode=register">{t("Create account", "Buat akun")}</LinkButton>
        </nav>
      </div>

      {open && (
        <nav id="site-menu" aria-label={t("Main", "Utama")} className="animate-open mt-3 border-y-2 border-rule pb-5 lg:hidden">
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="block border-b border-rule py-3.5 font-medium">
              {l.label}
            </Link>
          ))}
          <LinkButton href="/login?mode=register" className="mt-5 w-full">
            {t("Create account", "Buat akun")}
          </LinkButton>
        </nav>
      )}
    </header>
  );
}
