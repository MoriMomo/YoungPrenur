"use client";

import React, { useState, useEffect } from "react";
import {
  MaterialDeliveryItem,
  ProjectProgressItem,
  DrawingApprovalItem,
  QuotationPoItem,
  OperationTrackerItem,
} from "@/types";
import {
  fetchIRoomMaterials,
  fetchIRoomProjects,
  fetchIRoomDrawings,
  fetchIRoomQuotations,
  fetchIRoomOperations,
  ingestIRoomRecord,
  loadSampleIRoomApi,
  clearIRoomApi,
} from "@/lib/api";
import {
  IROOM_MATERIALS,
  IROOM_PROJECTS,
  IROOM_DRAWINGS,
  IROOM_QUOTATIONS,
  IROOM_OPERATIONS,
} from "@/lib/mock-data";
import { MaterialTab } from "./tabs/MaterialTab";
import { ProgressTab } from "./tabs/ProgressTab";
import { DrawingTab } from "./tabs/DrawingTab";
import { QuotationTab } from "./tabs/QuotationTab";
import { OperationsTab } from "./tabs/OperationsTab";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { Scene3D } from "@/components/three/Scene3D";
import { useT } from "@/lib/i18n";

export type IRoomTab = "material" | "progress" | "drawing" | "quotation" | "operations";

type Pair = [string, string];

const STREAM_EXPLANATIONS: Record<IRoomTab, { title: Pair; what: Pair; feeds: Pair }> = {
  material: {
    title: ["Material delivery", "Pengiriman material"],
    what: [
      "Tracks inbound raw alloys, fasteners, and sub-assemblies against remaining stock cover hours.",
      "Melacak paduan baku, pengencang, dan sub-rakitan yang masuk terhadap sisa jam ketahanan stok.",
    ],
    feeds: [
      "Flags stockout risks early so procurement can expedite POs before a work cell starves.",
      "Menandai risiko kehabisan stok lebih awal agar pengadaan bisa mempercepat PO sebelum sel kerja kekurangan bahan.",
    ],
  },
  progress: {
    title: ["Project progress", "Progres proyek"],
    what: [
      "Monitors active manufacturing programs, milestone completion %, and schedule variance.",
      "Memantau program manufaktur aktif, persentase penyelesaian milestone, dan selisih jadwal.",
    ],
    feeds: [
      "Surfaces slipping builds so project leads can reallocate capacity or escalate blockers.",
      "Menampilkan pekerjaan yang mundur agar pimpinan proyek bisa mengalihkan kapasitas atau mengeskalasi hambatan.",
    ],
  },
  drawing: {
    title: ["Drawing approval", "Persetujuan gambar"],
    what: [
      "Controls engineering CAD revisions, GD&T tolerance checks, and QA sign-off status.",
      "Mengendalikan revisi CAD engineering, pemeriksaan toleransi GD&T, dan status pengesahan QA.",
    ],
    feeds: [
      "Prevents machining from starting on unapproved or superseded print revisions.",
      "Mencegah permesinan dimulai dengan revisi gambar yang belum disetujui atau sudah diganti.",
    ],
  },
  quotation: {
    title: ["Quotations and POs", "Penawaran dan PO"],
    what: [
      "Tracks supplier RFQs, committed purchase orders, and unit price variance against target.",
      "Melacak RFQ pemasok, purchase order yang sudah disepakati, dan selisih harga satuan terhadap target.",
    ],
    feeds: [
      "Catches cost overruns and stalled vendor approvals before spend hits the shop floor.",
      "Menangkap pembengkakan biaya dan persetujuan vendor yang tertahan sebelum pengeluaran sampai ke lantai produksi.",
    ],
  },
  operations: {
    title: ["Operations", "Operasi"],
    what: [
      "Monitors active shop-floor work centers, machine utilization, and run status.",
      "Memantau work center aktif di lantai produksi, utilisasi mesin, dan status operasinya.",
    ],
    feeds: [
      "Highlights overloaded cells and downtime constraints for shift rescheduling.",
      "Menyoroti sel yang kelebihan beban dan kendala downtime untuk penjadwalan ulang shift.",
    ],
  },
};

const TABS = Object.keys(STREAM_EXPLANATIONS) as IRoomTab[];

const HOW_IROOM_WORKS: { title: Pair; body: Pair }[] = [
  {
    title: ["Pick a stream", "Pilih aliran"],
    body: [
      "Switch tabs to check materials, project progress, drawings, POs or machine status.",
      "Ganti tab untuk memeriksa material, progres proyek, gambar, PO, atau status mesin.",
    ],
  },
  {
    title: ["Spot or log problems", "Temukan atau catat masalah"],
    body: [
      "A red number on a tab counts the records that need attention. Add a record to log a new one.",
      "Angka merah pada tab adalah jumlah catatan yang perlu perhatian. Tambah catatan untuk mencatat yang baru.",
    ],
  },
  {
    title: ["Act with Copilot", "Bertindak dengan Copilot"],
    body: [
      "Copilot suggests a fix from your SOPs. A supervisor still decides.",
      "Copilot menyarankan perbaikan dari SOP Anda. Supervisor tetap yang memutuskan.",
    ],
  },
];

/** Fields of the add form for each stream: label, then an example. */
const FORM: Record<IRoomTab, [Pair, string][]> = {
  material: [
    [["Part number", "Nomor part"], "AL7075-PLATE"],
    [["Supplier", "Pemasok"], ""],
    [["Stock left (hours)", "Sisa stok (jam)"], "24"],
  ],
  progress: [
    [["Project code", "Kode proyek"], "PRJ-2026-11"],
    [["Project name", "Nama proyek"], ""],
    [["Progress (%)", "Progres (%)"], "72"],
  ],
  drawing: [
    [["Drawing number", "Nomor gambar"], "DWG-2026-09"],
    [["Title", "Judul"], ""],
    [["Revision", "Revisi"], "Rev A.1"],
  ],
  quotation: [
    [["PO number", "Nomor PO"], "PO-2026-991"],
    [["Vendor", "Vendor"], ""],
    [["Value (IDR)", "Nilai (Rp)"], "Rp 55.000.000"],
  ],
  operations: [
    [["Work center", "Stasiun kerja"], "CNC Cell B"],
    [["Machine ID", "ID mesin"], "MILL-02"],
    [["OEE (%)", "OEE (%)"], "91.5"],
  ],
};

interface IRoomWorkspaceProps {
  initialTab?: IRoomTab;
  isApiLive?: boolean;
  onAskCopilot?: (contextQuery: string) => void;
  onToast?: (msg: string) => void;
}

export const IRoomWorkspace: React.FC<IRoomWorkspaceProps> = ({
  initialTab = "material",
  isApiLive = false,
  onAskCopilot,
  onToast,
}) => {
  const t = useT();
  const [activeTab, setActiveTab] = useState<IRoomTab>(initialTab);
  const [materials, setMaterials] = useState<MaterialDeliveryItem[]>([]);
  const [projects, setProjects] = useState<ProjectProgressItem[]>([]);
  const [drawings, setDrawings] = useState<DrawingApprovalItem[]>([]);
  const [quotations, setQuotations] = useState<QuotationPoItem[]>([]);
  const [operations, setOperations] = useState<OperationTrackerItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");

  const [showAddForm, setShowAddForm] = useState(false);
  const [draftCode, setDraftCode] = useState("");
  const [draftParty, setDraftParty] = useState("");
  const [draftMetric, setDraftMetric] = useState("");

  const refreshStreams = async () => {
    const [m, p, d, q, o] = await Promise.all([
      fetchIRoomMaterials(),
      fetchIRoomProjects(),
      fetchIRoomDrawings(),
      fetchIRoomQuotations(),
      fetchIRoomOperations(),
    ]);
    setMaterials(m);
    setProjects(p);
    setDrawings(d);
    setQuotations(q);
    setOperations(o);
  };

  useEffect(() => {
    let active = true;
    fetchIRoomMaterials().then((d) => active && setMaterials(d));
    fetchIRoomProjects().then((d) => active && setProjects(d));
    fetchIRoomDrawings().then((d) => active && setDrawings(d));
    fetchIRoomQuotations().then((d) => active && setQuotations(d));
    fetchIRoomOperations().then((d) => active && setOperations(d));
    return () => {
      active = false;
    };
  }, []);

  const handleLoadSampleIRoom = async () => {
    const ok = await loadSampleIRoomApi();
    if (ok) {
      await refreshStreams();
      onToast?.(t("Sample plant records loaded.", "Catatan pabrik contoh dimuat."));
      return;
    }
    setMaterials(IROOM_MATERIALS);
    setProjects(IROOM_PROJECTS);
    setDrawings(IROOM_DRAWINGS);
    setQuotations(IROOM_QUOTATIONS);
    setOperations(IROOM_OPERATIONS);
    onToast?.(t("Sample plant records loaded on this screen only. The MDIP service is offline.", "Catatan pabrik contoh dimuat di layar ini saja. Layanan MDIP sedang offline."));
  };

  const handleClearIRoom = async () => {
    await clearIRoomApi();
    setMaterials([]);
    setProjects((prev) => prev.filter((p) => p.id === "prj-active"));
    setDrawings([]);
    setQuotations([]);
    setOperations([]);
    onToast?.(t("All plant records cleared.", "Semua catatan pabrik dihapus."));
  };

  const streams: Record<IRoomTab, { count: number; alerts: number }> = {
    material: { count: materials.length, alerts: materials.filter((m) => m.status === "Critical").length },
    progress: { count: projects.length, alerts: projects.filter((p) => p.status === "Critical Risk").length },
    drawing: { count: drawings.length, alerts: drawings.filter((d) => d.status === "Pending Review").length },
    quotation: { count: quotations.length, alerts: quotations.filter((q) => q.status === "Pending Approval").length },
    operations: { count: operations.length, alerts: operations.filter((o) => o.vibrationSensor !== "NORMAL").length },
  };
  // The uploaded schedule adds its own project row, which is not a record anyone entered here.
  const own = TABS.reduce((sum, id) => sum + streams[id].count, 0) - projects.filter((p) => p.id === "prj-active").length;
  const stream = STREAM_EXPLANATIONS[activeTab];

  const handleInspectWithAI = (entityName: string, detail: string) => {
    const query = t(
      `Analyze IRoom ${activeTab.toUpperCase()} record ${entityName}: ${detail}. Provide recommended mitigation and SOP reference.`,
      `Analisis catatan IRoom ${activeTab.toUpperCase()} ${entityName}: ${detail}. Berikan mitigasi yang disarankan dan referensi SOP-nya. Jawab dalam bahasa Indonesia.`
    );
    onAskCopilot?.(query);
    onToast?.(t(`Copilot is looking at ${entityName}.`, `Copilot sedang memeriksa ${entityName}.`));
  };

  const handleApproveDrawing = async (drawing: DrawingApprovalItem) => {
    const updated: DrawingApprovalItem = { ...drawing, status: "Approved" };
    setDrawings((prev) => prev.map((d) => (d.id === drawing.id ? updated : d)));
    const saved = await ingestIRoomRecord("drawings", { ...updated });
    onToast?.(
      saved
        ? t(`Approved and saved: ${drawing.dwgNumber}.`, `Disetujui dan disimpan: ${drawing.dwgNumber}.`)
        : t(`Approved on this screen only: ${drawing.dwgNumber}. The MDIP service is offline.`, `Disetujui di layar ini saja: ${drawing.dwgNumber}. Layanan MDIP sedang offline.`)
    );
  };

  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = draftCode.trim();
    const cleanParty = draftParty.trim();
    const cleanMetric = draftMetric.trim();
    if (!cleanCode || !cleanParty) {
      onToast?.(t("Enter both a record code and party/title before adding.", "Isi kode catatan dan pihak/judul sebelum menambahkan."));
      return;
    }
    const id = `${activeTab}-${Date.now().toString().slice(-4)}`;
    let saved: Awaited<ReturnType<typeof ingestIRoomRecord>>;
    if (activeTab === "material") {
      const hours = Math.max(4, Number(cleanMetric) || 32);
      const item: MaterialDeliveryItem = {
        id,
        partNumber: cleanCode.toUpperCase(),
        description: "Shop-floor ingested material lot",
        supplier: cleanParty,
        eta: "Scheduled",
        stockCoverHours: hours,
        supplierLeadDays: 3,
        status: hours <= 48 ? "Critical" : hours <= 80 ? "At Risk" : "Normal",
        riskScore: hours <= 48 ? 0.85 : 0.3,
        openPo: `PO-${Date.now().toString().slice(-4)}`,
      };
      setMaterials((prev) => [item, ...prev]);
      saved = await ingestIRoomRecord("materials", { ...item });
    } else if (activeTab === "progress") {
      const pct = Math.min(100, Math.max(0, Number(cleanMetric) || 50));
      const item: ProjectProgressItem = {
        id,
        projectCode: cleanCode.toUpperCase(),
        name: cleanParty,
        customer: "Client Order",
        currentMilestone: "In Machining",
        progressPercent: pct,
        targetCompletion: "Scheduled",
        delayVarianceDays: pct < 60 ? 1.5 : 0,
        status: pct < 60 ? "Delayed" : "On Schedule",
      };
      setProjects((prev) => [item, ...prev]);
      saved = await ingestIRoomRecord("progress", { ...item });
    } else if (activeTab === "drawing") {
      const item: DrawingApprovalItem = {
        id,
        dwgNumber: cleanCode.toUpperCase(),
        title: cleanParty,
        revision: cleanMetric || "Rev A.0",
        engineer: "Tooling Engineering",
        department: "Tooling R&D",
        submittedDate: "Just now",
        status: "Pending Review",
        criticalDwg: true,
      };
      setDrawings((prev) => [item, ...prev]);
      saved = await ingestIRoomRecord("drawings", { ...item });
    } else if (activeTab === "quotation") {
      const item: QuotationPoItem = {
        id,
        poNumber: cleanCode.toUpperCase(),
        quotationRef: `QTN-${Date.now().toString().slice(-4)}`,
        vendorName: cleanParty,
        totalValueIdr: cleanMetric || "Rp 45.000.000",
        status: "Pending Approval",
        paymentTerm: "Net 30 Days",
        expedited: true,
      };
      setQuotations((prev) => [item, ...prev]);
      saved = await ingestIRoomRecord("quotations", { ...item });
    } else {
      const oee = Math.min(100, Math.max(10, Number(cleanMetric) || 88));
      const item: OperationTrackerItem = {
        id,
        workCenter: cleanCode,
        machineId: cleanParty,
        operator: "Assigned Operator",
        shift: "Shift 1",
        oeePercent: oee,
        spindleUtilization: oee,
        vibrationSensor: oee < 75 ? "ELEVATED" : "NORMAL",
        activeJob: "Live Production Lot",
      };
      setOperations((prev) => [item, ...prev]);
      saved = await ingestIRoomRecord("operations", { ...item });
    }
    setDraftCode("");
    setDraftParty("");
    setDraftMetric("");
    setShowAddForm(false);
    onToast?.(
      saved
        ? t(`Record ${cleanCode} saved.`, `Catatan ${cleanCode} disimpan.`)
        : t(`Record ${cleanCode} added on this screen only. The MDIP service is offline.`, `Catatan ${cleanCode} hanya ditambahkan di layar ini. Layanan MDIP sedang offline.`)
    );
  };

  const tabProps = { search: searchQuery.trim().toLowerCase(), onAsk: handleInspectWithAI };
  const drafts: [string, (value: string) => void][] = [
    [draftCode, setDraftCode],
    [draftParty, setDraftParty],
    [draftMetric, setDraftMetric],
  ];

  return (
    <>
      <PageHeader
        title={t("Plant records", "Catatan pabrik")}
        description={`${t(
          "Material, project progress, drawings, orders and machines in one place, each feeding the decisions that need sign-off.",
          "Material, progres proyek, gambar, pesanan, dan mesin di satu tempat, masing-masing mengisi keputusan yang perlu disahkan."
        )} ${
          isApiLive
            ? t("Only you can see these records.", "Hanya Anda yang bisa melihat catatan ini.")
            : t("The MDIP service is offline, so changes stay on this screen.", "Layanan MDIP sedang offline, jadi perubahan hanya ada di layar ini.")
        }`}
      />

      <details open={own === 0} className="group mt-7 border-y-2 border-rule py-4">
        <summary className="cursor-pointer font-semibold">{t("How plant records work", "Cara kerja catatan pabrik")}</summary>
        <ol className="mt-5 grid gap-x-10 gap-y-6 pb-3 md:grid-cols-3">
          {HOW_IROOM_WORKS.map((item, i) => (
            <li key={i}>
              <p className="font-semibold">
                {i + 1}. {t(...item.title)}
              </p>
              <p className="mt-1 text-sm text-ink-2">{t(...item.body)}</p>
            </li>
          ))}
        </ol>
      </details>

      <div role="tablist" aria-label={t("Plant records", "Catatan pabrik")} className="mt-9 flex flex-wrap gap-x-8 gap-y-2 border-b-2 border-rule">
        {TABS.map((id) => (
          <button
            key={id}
            role="tab"
            type="button"
            id={`iroom-tab-${id}`}
            aria-controls="iroom-panel"
            aria-selected={activeTab === id}
            onClick={() => {
              setActiveTab(id);
              setShowAddForm(false);
            }}
            className="tab -mb-0.5"
          >
            {t(...STREAM_EXPLANATIONS[id].title)}
            {streams[id].alerts > 0 && (
              <span className="tabular ml-2 font-bold text-hold">
                {streams[id].alerts}
                <span className="sr-only"> {t("need attention", "perlu perhatian")}</span>
              </span>
            )}
          </button>
        ))}
      </div>

      <div key={activeTab} role="tabpanel" id="iroom-panel" aria-labelledby={`iroom-tab-${activeTab}`} className="animate-open">
        <p className="mt-6 max-w-[75ch] text-ink-2">
          {t(...stream.what)} {t(...stream.feeds)}
        </p>

        {(streams[activeTab].count > 0 || showAddForm) && (
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-4">
            <label className="min-w-[240px] flex-1">
              <span className="sr-only">{t("Search these records", "Cari di catatan ini")}</span>
              <input
                type="search"
                placeholder={t("Search code or name", "Cari kode atau nama")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="field max-w-md"
              />
            </label>
            <Button variant={showAddForm ? "secondary" : "primary"} aria-expanded={showAddForm} onClick={() => setShowAddForm((prev) => !prev)}>
              {showAddForm ? t("Cancel", "Batal") : t("Add record", "Tambah catatan")}
            </Button>
            {own > 0 && (
              <Button variant="secondary" onClick={() => void handleClearIRoom()}>
                {t("Clear all streams", "Kosongkan semua aliran")}
              </Button>
            )}
          </div>
        )}

        {showAddForm && (
          <form onSubmit={handleAddRecord} className="mt-6 grid animate-open items-end gap-x-5 gap-y-4 rounded-xl bg-sheet-sunk p-6 md:grid-cols-[1fr_1fr_1fr_auto]">
            {FORM[activeTab].map(([label, example], i) => (
              <label key={i} className="text-sm font-semibold">
                {t(...label)}
                <input
                  type="text"
                  required
                  value={drafts[i][0]}
                  onChange={(e) => drafts[i][1](e.target.value)}
                  placeholder={example}
                  className="field mt-1.5 font-normal"
                />
              </label>
            ))}
            <Button type="submit">{t("Save record", "Simpan catatan")}</Button>
          </form>
        )}

        {streams[activeTab].count === 0 ? (
          !showAddForm && (
            <div className="py-10 text-center">
              <Scene3D name="ledger" params={{ n: 0 }} className="h-[190px]" />
              <h2 className="text-xl font-bold">{t("Nothing recorded in this stream", "Belum ada catatan di aliran ini")}</h2>
              <p className="mx-auto mt-2 max-w-[52ch] text-ink-2">
                {own === 0
                  ? t("Records you add appear here. Load the sample plant to see how it works.", "Catatan yang Anda tambahkan muncul di sini. Muat pabrik contoh untuk melihat cara kerjanya.")
                  : t("Records you add appear here.", "Catatan yang Anda tambahkan muncul di sini.")}
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-4">
                <Button onClick={() => setShowAddForm(true)}>{t("Add record", "Tambah catatan")}</Button>
                {own === 0 && (
                  <Button variant="secondary" onClick={() => void handleLoadSampleIRoom()}>
                    {t("Load sample plant", "Muat pabrik contoh")}
                  </Button>
                )}
              </div>
            </div>
          )
        ) : activeTab === "material" ? (
          <MaterialTab rows={materials} {...tabProps} />
        ) : activeTab === "progress" ? (
          <ProgressTab rows={projects} {...tabProps} />
        ) : activeTab === "drawing" ? (
          <DrawingTab rows={drawings} {...tabProps} onApprove={(d) => void handleApproveDrawing(d)} />
        ) : activeTab === "quotation" ? (
          <QuotationTab rows={quotations} {...tabProps} />
        ) : (
          <OperationsTab rows={operations} {...tabProps} />
        )}
      </div>
    </>
  );
};
