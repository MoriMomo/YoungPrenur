"use client";

import React from "react";
import Link from "next/link";
import { useT } from "@/lib/i18n";
import { Brand } from "@/components/ui/MdipLogo";

type Pair = [string, string];

const COLUMNS: { title: Pair; items: { label: Pair; href?: string }[] }[] = [
  {
    title: ["Platform", "Platform"],
    items: [
      { label: ["Schedule inspector", "Inspektur jadwal"], href: "/#inspection-title" },
      { label: ["Operations dashboard", "Dasbor operasional"], href: "/dashboard" },
      { label: ["Critical-path scheduler", "Penjadwal jalur kritis"], href: "/dashboard/scheduler" },
      { label: ["Plant records", "Catatan pabrik"], href: "/dashboard/iroom" },
    ],
  },
  {
    title: ["Intelligence and governance", "Intelijen dan tata kelola"],
    items: [
      { label: ["Cited SOP Copilot", "Copilot dengan kutipan SOP"], href: "/dashboard/copilot" },
      { label: ["Plant knowledge base", "Basis pengetahuan pabrik"], href: "/dashboard/knowledge" },
      { label: ["Method and validation", "Metode dan validasi"], href: "/#method" },
      { label: ["Roles", "Peran"], href: "/#roles" },
    ],
  },
  {
    title: ["Standards and exports", "Standar dan ekspor"],
    items: [
      { label: ["ISO 9001 Cl. 7.5 audit trail", "Jejak audit ISO 9001 Kl. 7.5"] },
      { label: ["ROC-AUC 0.79 (51 held-out projects)", "ROC-AUC 0,79 (51 proyek uji)"] },
      { label: ["SAP PS, Primavera P6, MS Project", "SAP PS, Primavera P6, MS Project"] },
      { label: ["CSV / Excel headers (EN and ID)", "Header CSV / Excel (EN dan ID)"] },
    ],
  },
  {
    title: ["Access and deployment", "Akses dan deployment"],
    items: [
      { label: ["Plans and pricing", "Paket dan harga"], href: "/#plans" },
      { label: ["Operator sign in", "Masuk operator"], href: "/login" },
      { label: ["Create plant account", "Buat akun pabrik"], href: "/login?mode=register" },
      { label: ["Cloud SaaS and on-premises VPC", "SaaS cloud dan VPC on-premises"] },
    ],
  },
];

const link = "underline-offset-4 transition-colors hover:text-stamp hover:underline";

export function Footer() {
  const t = useT();
  return (
    <footer className="wrap pb-10 pt-16 text-sm">
      <div className="grid gap-x-9 gap-y-10 sm:grid-cols-2 lg:grid-cols-[1.3fr_repeat(4,1fr)]">
        <Link href="/" aria-label={t("MDIP home", "Beranda MDIP")} className="self-start">
          <Brand sub={t("Manufacturing Decision Intelligence", "Intelijen Keputusan Manufaktur")} />
        </Link>
        {COLUMNS.map((col) => (
          <div key={col.title[0]}>
            <h3 className="font-semibold text-stamp-deep">{t(...col.title)}</h3>
            <ul className="mt-3">
              {col.items.map(({ label, href }) => (
                <li key={label[0]} className="py-1">
                  {href ? (
                    <Link href={href} className={`inline-block py-0.5 ${link}`}>
                      {t(...label)}
                    </Link>
                  ) : (
                    <span className="text-ink-2">{t(...label)}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mt-11 flex flex-wrap justify-between gap-x-8 gap-y-3 border-t-2 border-rule pt-5 text-ink-2">
        <span>© 2026 MDIP, {t("Manufacturing Decision Intelligence Platform", "Platform Intelijen Keputusan Manufaktur")}</span>
        <nav aria-label={t("Legal", "Hukum")} className="flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/security" className={link}>{t("Security & data", "Keamanan & data")}</Link>
          <Link href="/privacy" className={link}>{t("Privacy", "Privasi")}</Link>
          <Link href="/terms" className={link}>{t("Terms", "Ketentuan")}</Link>
        </nav>
        <span>{t("Every action needs a person's sign-off", "Setiap tindakan wajib disahkan manusia")}</span>
      </div>
    </footer>
  );
}
