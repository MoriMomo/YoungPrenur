"use client";

import React, { useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { useT } from "@/lib/i18n";
import { ROLES, ROLE_PRESETS } from "@/lib/mock-data";
import { LinkButton } from "@/components/ui/Button";
import { Scene3D, useScene } from "@/components/three/Scene3D";

gsap.registerPlugin(useGSAP);

export function Roles() {
  const t = useT();
  const floor = useScene();
  const panel = useRef<HTMLDivElement>(null);
  const shown = useRef(0);
  const [active, setActive] = useState(0);
  const role = ROLES[active];
  const preset = ROLE_PRESETS[role];

  // The text answers the click together with the pins on the floor.
  useGSAP(
    () => {
      if (shown.current === active) return;
      shown.current = active;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      gsap.fromTo(panel.current, { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, ease: "power2.out", clearProps: "transform,opacity" });
    },
    { dependencies: [active] }
  );

  return (
    <section id="roles" aria-labelledby="roles-title" className="bg-sheet-sunk pb-16 pt-20 lg:pt-24">
      <div className="wrap">
        <h2 id="roles-title" className="title-2">
          {t("One project, six views", "Satu proyek, enam sudut pandang")}
        </h2>
        <p className="lead">
          {t(
            "Everyone works from the same schedule. Pick a role to see what its dashboard shows first.",
            "Semua orang bekerja dari jadwal yang sama. Pilih peran untuk melihat apa yang tampil lebih dulu di dasbornya."
          )}
        </p>
        <div role="tablist" aria-label={t("Roles", "Peran")} className="mt-10 grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-3 xl:grid-cols-6">
          {ROLES.map((r, i) => (
            <button
              key={r}
              type="button"
              role="tab"
              id={`role-tab-${i}`}
              aria-selected={active === i}
              aria-controls="role-panel"
              onClick={() => {
                setActive(i);
                floor.select(i);
              }}
              className="tab flex items-end text-base aria-[selected=false]:border-rule lg:text-lg"
            >
              {t(r)}
            </button>
          ))}
        </div>

        <div className="mt-7 grid items-center gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <div ref={panel} id="role-panel" role="tabpanel" aria-labelledby={`role-tab-${active}`}>
            <h3 className="text-2xl font-semibold leading-tight">{t(preset.title)}</h3>
            <p className="mt-4">{t(preset.sub)}</p>
            <LinkButton href="/login?mode=register" className="mt-7">
              {t(`Sign up as ${role}`, `Daftar sebagai ${t(role)}`)}
            </LinkButton>
            <h4 className="mt-9 text-sm text-ink-2">{t("On this role's dashboard (sample project)", "Di dasbor peran ini (proyek contoh)")}</h4>
            <ul className="mt-2 space-y-1 text-lg font-semibold text-stamp-deep">
              {preset.kpis.map((k) => (
                <li key={k.title}>{t(k.title)}</li>
              ))}
            </ul>
          </div>
          <Scene3D
            name="roles"
            control={floor}
            params={{ figures: ROLES.map((r) => ROLE_PRESETS[r].kpis.map((k) => t(k.title))) }}
            className="h-[290px] sm:h-[clamp(430px,40vw,580px)]"
          />
        </div>
      </div>
    </section>
  );
}
