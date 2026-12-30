import React from "react";
import { Scene3D } from "@/components/three/Scene3D";
import { LinkButton } from "@/components/ui/Button";
import { T } from "@/lib/i18n";

export default function NotFoundPage() {
  return (
    <main className="wrap flex min-h-screen flex-col items-center justify-center py-16 text-center">
      <Scene3D name="ledger" params={{ n: 0 }} className="h-[200px] max-w-[420px]" />
      <h1 className="title-2 mt-2">
        <T en="This page is not here" id="Halaman ini tidak ada" />
      </h1>
      <p className="lead mt-4 max-w-[46ch]">
        <T en="The address may be mistyped, or the page has moved." id="Alamatnya mungkin salah ketik, atau halamannya sudah dipindahkan." />
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-4">
        <LinkButton href="/">
          <T en="Go to start page" id="Ke halaman awal" />
        </LinkButton>
        <LinkButton href="/dashboard" variant="secondary">
          <T en="Open dashboard" id="Buka dasbor" />
        </LinkButton>
      </div>
    </main>
  );
}
