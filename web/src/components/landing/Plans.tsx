"use client";

import React from "react";
import { useT } from "@/lib/i18n";
import { LinkButton } from "@/components/ui/Button";
import { Scene3D } from "@/components/three/Scene3D";

type Pair = [string, string];

// shortcut: dummy sales inbox until a real one exists; replace before launch.
const SALES_EMAIL = "sales@mdip.example";

const PLANS: { tag: Pair; name: Pair; price: string | null; desc: Pair; items: Pair[]; cta: Pair; href: string; featured?: boolean }[] = [
  {
    tag: ["Starts with a 30-day pilot", "Dimulai dengan pilot 30 hari"],
    name: ["Starter", "Starter"],
    price: "Rp 3,5 juta",
    desc: ["Core scheduling, project visibility and basic reporting.", "Penjadwalan inti, visibilitas proyek, dan pelaporan dasar."],
    items: [
      ["Schedule upload from CSV, Excel, PDF or Word", "Unggah jadwal dari CSV, Excel, PDF, atau Word"],
      ["Critical-path timeline and project visibility", "Linimasa jalur kritis dan visibilitas proyek"],
      ["Basic reporting and exportable brief", "Pelaporan dasar dan ringkasan yang bisa diekspor"],
      ["Guided 30-day pilot on one active schedule", "Pilot terpandu 30 hari pada satu jadwal aktif"],
    ],
    cta: ["Start with a 30-day pilot", "Mulai dengan pilot 30 hari"],
    href: "/login?mode=register",
  },
  {
    tag: ["Recommended", "Disarankan"],
    name: ["Pro", "Pro"],
    price: "Rp 7,5 juta",
    desc: ["Advanced planning, delay-risk detection and AI Copilot access.", "Perencanaan lanjutan, deteksi risiko keterlambatan, dan akses Copilot AI."],
    items: [
      ["Everything in Starter", "Semua fitur Starter"],
      ["Delay-risk scores with the reasons behind them", "Skor risiko keterlambatan beserta alasannya"],
      ["2,000-run Monte Carlo slip forecast", "Prakiraan kemunduran 2.000 simulasi Monte Carlo"],
      ["AI Copilot with cited SOP clauses", "Copilot AI dengan kutipan klausul SOP"],
      ["Supervisor sign-off and audit log", "Pengesahan supervisor dan log audit"],
    ],
    cta: ["Choose Pro", "Pilih Pro"],
    href: "/login?mode=register",
    featured: true,
  },
  {
    tag: ["Multi-site", "Multi-lokasi"],
    name: ["Industrial Enterprise", "Industrial Enterprise"],
    price: null,
    desc: ["Full features across sites, integrations and dedicated support.", "Fitur lengkap lintas lokasi, integrasi, dan dukungan khusus."],
    items: [
      ["Everything in Pro", "Semua fitur Pro"],
      ["Multi-site portfolio and executive rollups", "Portofolio multi-lokasi dan ringkasan eksekutif"],
      ["Integrations with your ERP and planning tools", "Integrasi dengan ERP dan alat perencanaan Anda"],
      ["Dedicated support, SSO and custom retention", "Dukungan khusus, SSO, dan retensi khusus"],
    ],
    cta: ["Contact sales", "Hubungi sales"],
    href: `mailto:${SALES_EMAIL}?subject=MDIP%20Industrial%20Enterprise`,
  },
];

const INCLUDED: Pair[] = [
  ["Monthly or annual subscription", "Langganan bulanan atau tahunan"],
  ["Onboarding with Excel/PDF migration", "Onboarding dengan migrasi Excel/PDF"],
  ["Quarterly performance reviews", "Tinjauan kinerja per kuartal"],
  ["Technical helpdesk", "Helpdesk teknis"],
];

const ADD_ONS: { name: Pair; body: Pair }[] = [
  {
    name: ["ERP connector implementation", "Implementasi konektor ERP"],
    body: ["One-time integration with SAP PS, Primavera P6, MS Project or your ERP.", "Integrasi satu kali dengan SAP PS, Primavera P6, MS Project, atau ERP Anda."],
  },
  {
    name: ["On-premise / private VPC licensing", "Lisensi on-premise / VPC privat"],
    body: ["Deployment inside your network for security or compliance needs.", "Deployment di dalam jaringan Anda untuk kebutuhan keamanan atau kepatuhan."],
  },
  {
    name: ["Operator training", "Pelatihan operator"],
    body: ["For project managers, planners and shop-floor teams.", "Untuk manajer proyek, perencana, dan tim lantai produksi."],
  },
];

const PLACE = [
  "lg:col-start-2 lg:row-start-1 lg:border-b-[3px] lg:border-rule lg:pb-11",
  "lg:col-start-1 lg:row-span-2 lg:row-start-1",
  "lg:col-start-2 lg:row-start-2",
];

export function Plans() {
  const t = useT();
  return (
    <section id="plans" aria-labelledby="plans-title" className="wrap pb-28 pt-8">
      <h2 id="plans-title" className="title-2">
        {t("Plans & pricing", "Paket & harga")}
      </h2>
      <p className="lead">
        {t(
          "Every subscription starts with a guided 30-day pilot on one active schedule. Billed monthly or annually.",
          "Setiap langganan dimulai dengan pilot terpandu 30 hari pada satu jadwal aktif. Ditagih bulanan atau tahunan."
        )}
      </p>
      <p className="mt-2.5 text-sm text-ink-2">{t("Cloud or hybrid (on-premise / private VPC)", "Cloud atau hybrid (on-premise / VPC privat)")}</p>

      <div className="mt-11 grid items-start gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-y-8">
        {PLANS.map((plan, i) => {
          const pro = plan.featured;
          return (
            <article
              key={plan.name[0]}
              className={`${PLACE[i]} ${pro ? "on-royal rounded-3xl bg-stamp px-7 pb-11 pt-8 text-white shadow-[0_14px_0_var(--color-stamp-deep)] sm:px-[52px] sm:pb-14" : ""}`}
            >
              <Scene3D name="tier" params={{ n: i + 1, light: pro }} className={pro ? "-ml-5 h-[170px] w-[220px]" : "-ml-5 h-[120px] w-[150px]"} />
              <h3 className={`font-bold leading-tight ${pro ? "text-[44px] sm:text-[56px]" : "text-3xl"}`}>{t(...plan.name)}</h3>
              <p className={`mt-0.5 font-semibold ${pro ? "text-lg" : "text-stamp"}`}>{t(...plan.tag)}</p>
              <p className="mt-1.5">
                <b className={`font-bold leading-snug ${pro ? "text-[42px] sm:text-[60px]" : "text-[40px]"}`}>{plan.price ?? t("Contact us", "Hubungi kami")}</b>{" "}
                {plan.price && t("/ month", "/ bulan")}
              </p>
              <p className="mt-2 max-w-[46ch]">{t(...plan.desc)}</p>
              <ul className="mb-7 mt-5">
                {plan.items.map((item) => (
                  <li key={item[0]} className={pro ? "border-b border-white/30 py-3 text-lg leading-snug" : "py-1.5 leading-snug"}>
                    {t(...item)}
                  </li>
                ))}
              </ul>
              <LinkButton href={plan.href} variant={pro ? "light" : "secondary"} size="lg">
                {t(...plan.cta)}
              </LinkButton>
            </article>
          );
        })}
      </div>

      <h3 className="mt-20 text-lg font-semibold">{t("Included in every plan", "Termasuk di setiap paket")}</h3>
      <ul className="mt-2 grid gap-x-10 gap-y-1.5 sm:grid-cols-2 lg:flex lg:flex-wrap">
        {INCLUDED.map((item) => (
          <li key={item[0]}>{t(...item)}</li>
        ))}
      </ul>

      <h3 className="mt-20 text-3xl font-bold">{t("Add-ons", "Layanan tambahan")}</h3>
      <ul className="mt-7 grid gap-x-[60px] gap-y-7 lg:grid-cols-[7fr_5fr]">
        {ADD_ONS.map((addOn, i) => (
          <li key={addOn.name[0]} className={i === 0 ? "lg:row-span-2" : "flex flex-col gap-x-6 gap-y-1.5 sm:flex-row sm:items-center"}>
            <Scene3D name="addon" params={{ n: i }} className={i === 0 ? "h-[180px] sm:h-[280px]" : "h-[180px] shrink-0 sm:h-[150px] sm:w-[190px]"} />
            <div>
              <h4 className={`font-semibold leading-snug ${i === 0 ? "text-2xl" : "text-lg"}`}>{t(...addOn.name)}</h4>
              <p className={`mt-1.5 text-ink-2 ${i === 0 ? "" : "text-sm"}`}>{t(...addOn.body)}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
        {t("Add-ons are priced on request.", "Harga layanan tambahan sesuai permintaan.")}
        <LinkButton href={`mailto:${SALES_EMAIL}?subject=MDIP%20add-ons`} variant="secondary">
          {t("Contact sales", "Hubungi sales")}
        </LinkButton>
      </p>
    </section>
  );
}
