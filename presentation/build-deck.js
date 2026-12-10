// Builds presentation/MDIP-Presentasi.pptx (Bahasa Indonesia, 14 slides + lampiran).
// Facts come from the D1521 sheets (Potensi Inovasi, Potensi Produk, Studi Kelayakan, 17 Sep 2026)
// and the prototype's own benchmark. Run: NODE_PATH=<dir with pptxgenjs, qrcode>;web/node_modules node build-deck.js <skill dir>
const path = require("path");
const pptxgen = require("pptxgenjs");
const QRCode = require("qrcode");
const sharp = require("sharp");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const L = require("lucide-react");
const { applyTheme } = require(path.join(process.argv[2], "scripts/apply_theme.js"));

const DIR = __dirname;
const ASSETS = path.join(DIR, "assets");
const OUT = path.join(DIR, "MDIP-Presentasi.pptx");

// Website tokens (web/src/app/globals.css)
const THEME = {
  name: "MDIP",
  headFontFace: "Arial Narrow",
  bodyFontFace: "Arial",
  colors: {
    dk1: "14181C", lt1: "FBFCFA", dk2: "3B434B", lt2: "F3F5F1",
    accent1: "2B3FBF", accent2: "C0302A", accent3: "82500A", accent4: "2A7449", accent5: "5F6870", accent6: "1F2F95",
    hlink: "2B3FBF", folHlink: "1F2F95",
  },
};
// Tints with no theme slot (hairlines, washes, text on dark).
const RULE = "D5DDD6", RULE_STRONG = "AAB6AC", STAMP_WASH = "E7EAF8", STAMP_LINE = "C2C9EF";
const PASS_WASH = "E3F0E8", WARN_WASH = "F6EDD9", HOLD_WASH = "F8E5E3";
const HEAD = "+mj-lt", MONO = "Consolas";
const W = 13.333, M = 0.6, CW = W - 2 * M;

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "MDIP: Presentasi Produk";
pres.author = "Tim MDIP";
const C = pres.SchemeColor;

// ---------- layouts ----------
const footer = (dark) => [
  { text: { text: "MDIP · Manufacturing Decision Intelligence Platform", options: { x: M, y: 7.0, w: 8, h: 0.3, margin: 0, fontSize: 10, color: dark ? RULE_STRONG : C.accent5 } } },
];
pres.defineSlideMaster({
  title: "COVER",
  background: { color: C.text1 },
  objects: [{ placeholder: { options: { name: "title", type: "title", x: M, y: 3.15, w: 8.6, h: 1.6, margin: 0, fontSize: 30, color: C.background1, valign: "top", align: "left" }, text: "" } }],
});
pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: C.background2 },
  margin: [0.5, 0.6, 0.7, 0.6],
  objects: [
    ...footer(false),
    { placeholder: { options: { name: "crumb", type: "body", x: M, y: 0.36, w: 9, h: 0.3, margin: 0, fontSize: 11, fontFace: MONO, color: C.accent1 }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.7, w: CW, h: 1.15, margin: 0, fontSize: 32, bold: true, color: C.text1, valign: "top", align: "left" }, text: "" } },
  ],
  slideNumber: { x: W - M - 0.6, y: 7.0, w: 0.6, h: 0.3, fontSize: 10, fontFace: MONO, color: C.accent5, align: "right" },
});
pres.defineSlideMaster({
  title: "CLOSING",
  background: { color: C.text1 },
  objects: [
    ...footer(true),
    { placeholder: { options: { name: "crumb", type: "body", x: M, y: 0.36, w: 9, h: 0.3, margin: 0, fontSize: 11, fontFace: MONO, color: STAMP_LINE }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.7, w: CW, h: 1.15, margin: 0, fontSize: 32, bold: true, color: C.background1, valign: "top", align: "left" }, text: "" } },
  ],
  slideNumber: { x: W - M - 0.6, y: 7.0, w: 0.6, h: 0.3, fontSize: 10, fontFace: MONO, color: RULE_STRONG, align: "right" },
});

// ---------- helpers ----------
const text = (s, t, o) => s.addText(t, { isTextBox: true, margin: 0, valign: "top", color: C.text1, fontSize: 14, ...o });
const box = (s, x, y, w, h, o = {}) =>
  s.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: o.fill || C.background1 }, line: { color: o.line || RULE, width: o.lineW || 0.75 }, objectName: o.name });
const badge = (s, label, x, y, tone) => {
  const tones = { pass: [C.accent4, PASS_WASH], watch: [C.accent3, WARN_WASH], hold: [C.accent2, HOLD_WASH], stamp: [C.accent1, STAMP_WASH] };
  const [fg, bg] = tones[tone];
  const w = 0.16 + label.length * 0.105;
  s.addText(label, { isTextBox: true, x, y, w, h: 0.32, margin: 0, align: "center", valign: "middle", fontFace: MONO, fontSize: 11, bold: true, color: fg, fill: { color: bg }, line: { color: fg, width: 0.75 } });
  return w;
};
const newSlide = (master, section, crumb, title) => {
  const s = pres.addSlide({ masterName: master, sectionTitle: section });
  if (crumb) s.addText(crumb, { placeholder: "crumb" });
  s.addText(title, { placeholder: "title" });
  return s;
};
async function icon(name, color = "#2B3FBF", px = 256) {
  const svg = renderToStaticMarkup(React.createElement(L[name], { size: px, color, strokeWidth: 1.6 }));
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + png.toString("base64");
}
const iconDot = async (s, name, x, y, d = 0.62) => {
  s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: STAMP_WASH }, line: { color: STAMP_LINE, width: 0.75 } });
  s.addImage({ data: await icon(name), x: x + d * 0.22, y: y + d * 0.22, w: d * 0.56, h: d * 0.56 });
};
const crop = async (file, left, top, width, height) => {
  const out = path.join(ASSETS, file.replace(".png", `-crop.png`));
  await sharp(path.join(ASSETS, file)).extract({ left, top, width, height }).toFile(out);
  return out;
};
const cell = (t, o = {}) => ({ text: t, options: { fontSize: 13, color: C.text1, valign: "middle", margin: [4, 8, 4, 8], ...o } });
const head = (t) => cell(t, { bold: true, fontSize: 12, color: C.accent5, fill: { color: "ECEFF0" } });

(async () => {
  const tableImg = await crop("table.png", 0, 0, 2780, 880);
  const decisionImg = await crop("drawer-approved.png", 1700, 0, 948, 418);
  const qr = await QRCode.toDataURL("https://mdip-ecru.vercel.app", { margin: 1, width: 600, color: { dark: "#14181c", light: "#ffffff" } });

  // ===== 1. Cover =====
  pres.addSection({ title: "Pembuka" });
  {
    const s = pres.addSlide({ masterName: "COVER", sectionTitle: "Pembuka" });
    text(s, "Presentasi produk", { x: M, y: 0.6, w: 6, h: 0.3, fontFace: MONO, fontSize: 12, color: STAMP_LINE });
    text(s, "MDIP", { x: M, y: 1.35, w: 6, h: 1.5, fontFace: HEAD, fontSize: 96, bold: true, color: C.background1 });
    s.addText("Ubah jadwal yang tersebar jadi keputusan yang jelas", { placeholder: "title" });
    text(s, "Manufacturing Decision Intelligence Platform: AI Project Scheduler dan AI Manufacturing Copilot", { x: M, y: 4.85, w: 8.6, h: 0.6, fontSize: 15, color: STAMP_LINE });
    text(s, [
      { text: "Tim  ", options: { fontFace: MONO, color: RULE_STRONG, fontSize: 12 } },
      { text: "Kentaro Nareswara · Michelle · Valerie · Nadhira · Ilham · Jocelyn", options: { breakLine: true } },
      { text: "Inovasi riset  ", options: { fontFace: MONO, color: RULE_STRONG, fontSize: 12 } },
      { text: "Dr. Ir. Indrajani, S.Kom., M.M." },
    ], { x: M, y: 6.15, w: 9, h: 0.75, fontSize: 14, color: C.background1, paraSpaceAfter: 4 });
    // Signature: the inspection stamp from the website.
    s.addShape(pres.shapes.OVAL, { x: 9.9, y: 1.4, w: 2.6, h: 2.6, fill: { color: C.text1 }, line: { color: STAMP_LINE, width: 2.5 }, rotate: -8 });
    s.addShape(pres.shapes.OVAL, { x: 10.25, y: 1.75, w: 1.9, h: 1.9, fill: { color: C.text1 }, line: { color: STAMP_LINE, width: 1 }, rotate: -8 });
    text(s, [{ text: "TKT 4", options: { breakLine: true, fontSize: 40, bold: true, fontFace: HEAD } }, { text: "prototipe teruji", options: { fontSize: 12, fontFace: MONO } }],
      { x: 9.9, y: 2.15, w: 2.6, h: 1.1, align: "center", valign: "middle", color: STAMP_LINE, rotate: -8 });
    s.addNotes(`[0:30] Selamat pagi/siang. Kami tim MDIP: Kentaro, Michelle, Valerie, Nadhira, Ilham, dan Jocelyn. MDIP adalah Manufacturing Decision Intelligence Platform, inovasi riset Dr. Indrajani yang kami bawa menjadi produk.
Satu kalimat: MDIP mengubah jadwal dan dokumen proyek manufaktur yang tersebar menjadi keputusan yang cepat dan bisa dijelaskan. Dalam sepuluh menit kami tunjukkan produknya hari ini dan mau jadi apa ke depan.`);
  }

  // ===== 2. Masalah =====
  pres.addSection({ title: "Masalah" });
  {
    // Latar belakang: every figure comes from the team's own research files (insight report, two papers) and keeps its source line.
    const s = newSlide("CONTENT", "Masalah", "01 · Latar belakang", "Jadwal proyek masih diolah manual, padahal keterlambatan mahal dan AI sudah tersedia");
    const cols = [
      ["KONSOLIDASI MASIH MANUAL", C.accent2, "FileSpreadsheet", "3–4 jam", "untuk menyatukan satu laporan jadwal dari Excel dan PDF; penyimpangan sulit terdeteksi sejak dini",
        "58%", "keputusan penting memakai data yang tidak konsisten",
        "Temuan mitra industri, 2026 · Domo, survei 750 pemimpin bisnis"],
      ["PROYEK MUDAH TERLAMBAT", C.accent3, "CalendarClock", "40%", "keterlambatan proyek konstruksi besar di Indonesia dipicu perubahan desain; 23,1% oleh kesalahan perencanaan",
        "79 hari", "lead time material pada 2024, naik dari 65 hari (2019)",
        "Ramadhan & Waty, ETASR (127 praktisi) · Deloitte Insights, 2024"],
      ["AI ADA, BELUM SAMPAI KE KEPUTUSAN", C.accent1, "Bot", "88%", "organisasi sudah memakai AI, tetapi baru sekitar sepertiga yang mulai menskalakannya",
        "39%", "yang melihat dampak AI pada laba usaha (EBIT)",
        "McKinsey, The State of AI 2025 (n = 1.993)"],
    ];
    const cw = (CW - 2 * 0.3) / 3;
    for (const [i, [banner, tone, ic, big, cap, small, smallCap, src]] of cols.entries()) {
      const cx = M + i * (cw + 0.3);
      box(s, cx, 2.42, cw, 3.28, { name: `latar-${i + 1}` });
      s.addText(banner, { isTextBox: true, x: cx, y: 2.0, w: cw, h: 0.42, margin: 0, align: "center", valign: "middle", fontSize: 12.5, bold: true, color: C.background1, fill: { color: tone } });
      text(s, big, { x: cx + 0.3, y: 2.58, w: cw - 1.3, h: 0.85, fontFace: HEAD, fontSize: 52, bold: true, color: tone, valign: "middle" });
      await iconDot(s, ic, cx + cw - 0.92, 2.7);
      text(s, cap, { x: cx + 0.3, y: 3.5, w: cw - 0.6, h: 0.75, fontSize: 13.5, color: C.text1, lineSpacingMultiple: 1.05 });
      s.addShape(pres.shapes.LINE, { x: cx + 0.3, y: 4.33, w: cw - 0.6, h: 0, line: { color: RULE, width: 0.75 } });
      text(s, small, { x: cx + 0.3, y: 4.45, w: 1.15, h: 0.6, fontFace: HEAD, fontSize: 22, bold: true, color: tone });
      text(s, smallCap, { x: cx + 1.4, y: 4.47, w: cw - 1.7, h: 0.6, fontSize: 12, color: C.text2 });
      text(s, `Sumber: ${src}`, { x: cx + 0.3, y: 5.2, w: cw - 0.6, h: 0.42, fontSize: 9.5, color: C.accent5 });
    }
    box(s, M, 5.85, CW, 0.95, { fill: C.text1, line: C.text1, name: "latar-inti" });
    text(s, "Intinya", { x: M + 0.3, y: 5.93, w: 3, h: 0.3, fontFace: MONO, fontSize: 11, color: STAMP_LINE });
    text(s, "Data proyek sudah ada dan AI sudah tersedia, tetapi belum ada yang menghubungkan jadwal yang tersebar dengan keputusan yang cepat dan bisa dijelaskan.",
      { x: M + 0.3, y: 6.2, w: CW - 0.6, h: 0.55, fontSize: 15, color: C.background1 });
    s.addNotes(`[0:40] Sebelum ke produk, ini latar belakangnya, dalam tiga angka.
Pertama, di mitra industri kami, menyatukan satu laporan jadwal dari Excel dan PDF memakan tiga sampai empat jam, dan penyimpangan sulit terlihat sejak awal.
Kedua, proyek memang mudah terlambat. Survei 127 praktisi proyek konstruksi besar di Indonesia menemukan 40 persen keterlambatan dipicu perubahan desain, dan lead time material naik dari 65 menjadi 79 hari.
Ketiga, AI sudah dipakai 88 persen organisasi, tetapi baru sepertiga yang menskalakannya. Jadi masalahnya bukan ketersediaan AI, melainkan menghubungkannya dengan keputusan.`);
  }
  {
    const s = newSlide("CONTENT", "Masalah", "01 · Masalah", "Data proyek tersebar, risiko terlambat baru terlihat saat jadwal sudah menyimpang");
    text(s, "Yang merasakan", { x: M, y: 2.0, w: 1.6, h: 0.32, fontSize: 12, color: C.accent5, valign: "middle" });
    let x = M + 1.6;
    for (const r of ["Project Manager", "Project Planner", "PMO", "Production Planner", "Operations Manager"]) {
      const w = 0.3 + r.length * 0.098;
      s.addText(r, { isTextBox: true, x, y: 2.0, w, h: 0.32, margin: 0, align: "center", valign: "middle", fontSize: 12, color: C.text2, fill: { color: C.background1 }, line: { color: RULE_STRONG, width: 0.75 } });
      x += w + 0.12;
    }
    const cards = [
      ["Files", "Data tersebar, diolah manual", "Jadwal dan dokumen proyek ada di Excel, PDF, dan template yang berbeda-beda. Menggabungkan dan merapikannya masih dikerjakan tangan."],
      ["AlarmClock", "Risiko ketahuan terlambat", "Keterlambatan sering baru terlihat setelah penyimpangan jadwal sudah besar, saat waktu untuk bereaksi tinggal sedikit."],
      ["UserRound", "Bergantung pada orang", "Mencari informasi di banyak dokumen memakan waktu, dan keputusan masih sangat bergantung pada pengalaman individu."],
    ];
    const cw = (CW - 2 * 0.3) / 3;
    for (const [i, [ic, h, b]] of cards.entries()) {
      const cx = M + i * (cw + 0.3);
      box(s, cx, 2.55, cw, 2.95, { name: `masalah-${i + 1}` });
      await iconDot(s, ic, cx + 0.3, 2.75);
      text(s, h, { x: cx + 0.3, y: 3.5, w: cw - 0.6, h: 0.4, fontFace: HEAD, fontSize: 20, bold: true });
      text(s, b, { x: cx + 0.3, y: 3.98, w: cw - 0.6, h: 1.45, fontSize: 14, color: C.text2, lineSpacingMultiple: 1.1 });
    }
    box(s, M, 5.7, CW, 1.1, { fill: STAMP_WASH, line: STAMP_LINE, name: "rumusan-masalah" });
    text(s, "Rumusan masalah", { x: M + 0.3, y: 5.8, w: 3, h: 0.3, fontFace: MONO, fontSize: 11, color: C.accent1 });
    text(s, "Bagaimana membantu perusahaan manufaktur berbasis proyek mengubah data jadwal dan dokumen yang beragam menjadi prediksi risiko, rekomendasi jadwal, dan keputusan yang cepat, konsisten, berbasis bukti, dan dapat dijelaskan?",
      { x: M + 0.3, y: 6.08, w: CW - 0.6, h: 0.65, fontSize: 15, color: C.accent6 });
    s.addNotes(`[0:40] Masalahnya ada di perusahaan manufaktur berbasis proyek, misalnya pembuat mesin, EPC, dan fabrikasi berbasis pesanan.
Pertama, data jadwal tersebar di Excel, PDF, dan template yang berbeda, jadi orang menggabungkannya secara manual.
Kedua, risiko terlambat baru terlihat ketika jadwal sudah menyimpang jauh.
Ketiga, mencari informasi makan waktu dan keputusan sangat bergantung pada pengalaman satu-dua orang.
Yang paling merasakan: project manager, planner, PMO, production planner, dan operations manager. Maka pertanyaan kami adalah rumusan di bagian bawah slide ini.`);
  }

  // ===== 3. Solusi =====
  pres.addSection({ title: "Solusi" });
  {
    const s = newSlide("CONTENT", "Solusi", "02 · Solusi", "MDIP menggabungkan penjadwal AI dan copilot AI dalam satu alur keputusan");
    text(s, "Janji kami", { x: M, y: 2.05, w: 4.4, h: 0.3, fontFace: MONO, fontSize: 11, color: C.accent1 });
    text(s, "MDIP membantu perusahaan manufaktur mengubah data jadwal dan dokumen proyek yang tersebar menjadi prediksi risiko, rekomendasi penjadwalan, dan keputusan operasional yang cepat, berbasis bukti, serta dapat dijelaskan.",
      { x: M, y: 2.4, w: 4.5, h: 2.9, fontFace: HEAD, fontSize: 21, lineSpacingMultiple: 1.05 });
    text(s, "Untuk perusahaan manufaktur berbasis proyek: mesin dan peralatan, engineering-procurement-manufacturing, dan fabrikasi berbasis pesanan.",
      { x: M, y: 5.0, w: 4.4, h: 1.0, fontSize: 14, color: C.text2 });
    const feats = [
      ["CalendarClock", "AI Project Scheduler", "Membaca dan merapikan jadwal secara otomatis, memperkirakan durasi, mendeteksi penyimpangan dan risiko terlambat, lalu menyarankan jadwal ulang."],
      ["MessageSquareText", "AI Manufacturing Copilot", "Tanya dengan bahasa sehari-hari, dapatkan ringkasan status, penjelasan risiko, dan rekomendasi dari dokumen perusahaan."],
      ["Database", "Project Knowledge Base", "Data dan dokumen proyek menjadi sumber pengetahuan terstruktur, jadi setiap rekomendasi punya konteks dan bukti yang bisa ditelusuri."],
    ];
    const fx = 5.55, fw = W - M - fx;
    for (const [i, [ic, h, b]] of feats.entries()) {
      const y = 2.05 + i * 1.6;
      box(s, fx, y, fw, 1.42, { name: `fitur-${i + 1}` });
      await iconDot(s, ic, fx + 0.28, y + 0.3, 0.7);
      text(s, `0${i + 1}`, { x: fx + 1.2, y: y + 0.22, w: 0.5, h: 0.3, fontFace: MONO, fontSize: 12, color: C.accent1 });
      text(s, h, { x: fx + 1.65, y: y + 0.16, w: fw - 1.9, h: 0.4, fontFace: HEAD, fontSize: 20, bold: true });
      text(s, b, { x: fx + 1.2, y: y + 0.6, w: fw - 1.45, h: 0.75, fontSize: 14, color: C.text2 });
    }
    s.addNotes(`[0:45] Solusinya MDIP: satu platform dengan dua komponen di atas satu basis pengetahuan proyek.
AI Project Scheduler membaca jadwal dari berbagai format, merapikannya, memperkirakan durasi, mendeteksi risiko terlambat, dan menyarankan jadwal ulang.
AI Manufacturing Copilot menjawab pertanyaan dengan bahasa sehari-hari, dan setiap jawabannya menunjuk ke dokumen sumber. Secara teknis ini memakai pendekatan RAG: AI hanya menjawab dari dokumen perusahaan, tidak mengarang.
Keduanya bersandar pada Project Knowledge Base, sehingga rekomendasi bisa ditelusuri.`);
  }

  // ===== 4. Alur =====
  {
    const s = newSlide("CONTENT", "Solusi", "02 · Solusi", "Dari dokumen proyek sampai keputusan, dalam satu alur");
    const nodes = [
      ["Upload", "Dokumen", "Excel, PDF, Word, MS Project, Primavera"],
      ["ListChecks", "Standardisasi", "Tugas, durasi, dan ketergantungan dirapikan"],
      ["TriangleAlert", "Deteksi risiko", "Estimasi durasi dan peluang terlambat per tugas"],
      ["GitBranch", "Rekomendasi", "Usulan jadwal ulang atau tindakan"],
      ["MessageSquareText", "Penjelasan", "Copilot menjawab dengan sumber dokumen"],
      ["UserCheck", "Keputusan", "Supervisor menyetujui, tercatat di log audit"],
    ];
    const gap = 0.3, nw = (CW - 5 * gap) / 6, ny = 2.75, nh = 1.95;
    const groups = [["Data", 0, 1], ["AI Project Scheduler", 2, 3], ["AI Copilot", 4, 4], ["Manusia", 5, 5]];
    for (const [g, a, b] of groups) {
      const gx = M + a * (nw + gap), gw = (b - a + 1) * nw + (b - a) * gap;
      text(s, g, { x: gx, y: 2.1, w: gw, h: 0.3, fontFace: MONO, fontSize: 11, color: C.accent1 });
      s.addShape(pres.shapes.LINE, { x: gx, y: 2.47, w: gw, h: 0, line: { color: STAMP_LINE, width: 1.5 } });
    }
    for (const [i, [ic, h, b]] of nodes.entries()) {
      const x = M + i * (nw + gap), last = i === nodes.length - 1;
      box(s, x, ny, nw, nh, { fill: last ? C.accent1 : C.background1, line: last ? C.accent1 : RULE, name: `alur-${i + 1}` });
      s.addImage({ data: await icon(ic, last ? "#FBFCFA" : "#2B3FBF"), x: x + 0.2, y: ny + 0.22, w: 0.36, h: 0.36 });
      text(s, h, { x: x + 0.2, y: ny + 0.7, w: nw - 0.35, h: 0.35, fontFace: HEAD, fontSize: 17, bold: true, color: last ? C.background1 : C.text1 });
      text(s, b, { x: x + 0.2, y: ny + 1.07, w: nw - 0.35, h: 0.8, fontSize: 12, color: last ? C.background1 : C.text2 });
      if (!last) s.addShape(pres.shapes.RIGHT_ARROW, { x: x + nw + 0.06, y: ny + nh / 2 - 0.09, w: gap - 0.12, h: 0.18, fill: { color: C.accent5 }, line: { color: C.accent5, width: 0 } });
    }
    // Knowledge base under the scheduler and copilot steps.
    const kx = M + 2 * (nw + gap), kw = 3 * nw + 2 * gap;
    box(s, kx, 4.95, kw, 0.55, { fill: STAMP_WASH, line: STAMP_LINE, name: "knowledge-base" });
    text(s, "Project Knowledge Base: jadwal, dokumen, SOP", { x: kx + 0.2, y: 4.95, w: kw - 0.4, h: 0.55, valign: "middle", fontSize: 13, color: C.accent6, bold: true });
    text(s, "Contoh nyata di prototipe", { x: M, y: 5.85, w: 4, h: 0.3, fontFace: MONO, fontSize: 11, color: C.accent5 });
    text(s, "Jadwal contoh (6 tugas) → tugas WBS-1.4 berisiko 77% terlambat karena prakiraan melebihi rencana → saran: kejar 2 hari lewat lembur atau urutan kerja baru → supervisor menekan Setujui.",
      { x: M, y: 6.15, w: CW, h: 0.6, fontSize: 14, color: C.text2 });
    s.addNotes(`[0:45] Ini alurnya dari kiri ke kanan. Dokumen proyek masuk dalam format apa pun yang sudah dipakai pabrik. MDIP merapikannya menjadi daftar tugas yang seragam. Penjadwal AI menghitung peluang terlambat setiap tugas dan menyusun rekomendasi. Copilot menjelaskan alasannya dengan mengutip dokumen. Langkah terakhir selalu manusia: supervisor yang menyetujui atau membatalkan, dan semuanya tercatat.
Contohnya di bawah: dari jadwal contoh, satu tugas berisiko 77 persen, MDIP menyarankan lembur atau urutan kerja baru, dan supervisor menyetujui.`);
  }

  // ===== 5. Prototipe: scheduler =====
  pres.addSection({ title: "Prototipe" });
  {
    const s = newSlide("CONTENT", "Prototipe", "03 · Prototipe", "Penjadwal AI menandai tugas yang berisiko terlambat dan menjelaskan alasannya");
    const iw = 8.4;
    s.addImage({ path: tableImg, x: M, y: 2.0, w: iw, h: iw * 880 / 2780, altText: "Tabel hasil inspeksi prototipe MDIP: setiap tugas dengan risiko terlambat dan putusan Tahan, Pantau, atau Lolos" });
    s.addShape(pres.shapes.RECTANGLE, { x: M, y: 2.0, w: iw, h: iw * 880 / 2780, fill: { type: "none" }, line: { color: RULE_STRONG, width: 0.75 } });
    const dy = 2.0 + iw * 880 / 2780 + 0.2;
    s.addImage({ path: path.join(ASSETS, "drawer-open.png"), x: M, y: dy, w: iw, h: iw * 418 / 2648, altText: "Rincian tugas WBS-1.4: fakta jadwal, tiga alasan utama risiko, dan langkah berikutnya" });
    s.addShape(pres.shapes.RECTANGLE, { x: M, y: dy, w: iw, h: iw * 418 / 2648, fill: { type: "none" }, line: { color: RULE_STRONG, width: 0.75 } });
    const ax = M + iw + 0.4, aw = W - M - ax;
    const notes = [
      ["Peluang terlambat per tugas", "Setiap tugas mendapat persentase risiko, bukan sekadar merah atau hijau."],
      ["Putusan yang mudah dibaca", null],
      ["Alasan dalam bahasa biasa", "Klik tugas: terlihat fakta jadwal, tiga alasan terbesar, dan langkah yang disarankan."],
    ];
    for (const [i, [h, b]] of notes.entries()) {
      const y = 2.0 + i * 1.5;
      text(s, `0${i + 1}`, { x: ax, y, w: 0.45, h: 0.3, fontFace: MONO, fontSize: 12, color: C.accent1 });
      text(s, h, { x: ax + 0.45, y: y - 0.04, w: aw - 0.45, h: 0.35, fontFace: HEAD, fontSize: 18, bold: true });
      if (b) text(s, b, { x: ax + 0.45, y: y + 0.36, w: aw - 0.45, h: 0.95, fontSize: 13, color: C.text2 });
    }
    let bx = ax + 0.45;
    for (const [l, t] of [["TAHAN", "hold"], ["PANTAU", "watch"], ["LOLOS", "pass"]]) bx += badge(s, l, bx, 3.95, t) + 0.12;
    text(s, "Tangkapan layar prototipe dengan jadwal contoh · mdip-ecru.vercel.app", { x: M, y: 6.55, w: iw, h: 0.3, fontSize: 10, color: C.accent5 });
    s.addNotes(`[1:00] Ini prototipe yang sudah berjalan, bisa dicoba di mdip-ecru.vercel.app. Kami unggah jadwal contoh berisi enam tugas.
Setiap tugas langsung mendapat peluang terlambat. Lalu putusannya sederhana: Tahan artinya perlu keputusan sekarang, Pantau perlu diawasi, Lolos aman.
Tugas WBS-1.4, Final Stamping, berisiko 77 persen. Saat diklik, MDIP menjelaskan alasannya: prakiraan melebihi rencana, cadangan waktu tipis, dan kapasitas mesin CNC. Lalu ia menyarankan langkah berikutnya. Ini menjawab masalah kedua: risiko terlihat sebelum terjadi.`);
  }

  // ===== 6. Prototipe: copilot + human decision =====
  {
    const s = newSlide("CONTENT", "Prototipe", "03 · Prototipe", "Copilot menjawab dengan sumber, keputusan tetap di tangan manusia");
    const cx = M, cw = 6.9;
    box(s, cx, 2.0, cw, 4.45, { name: "copilot-chat" });
    s.addImage({ data: await icon("MessageSquareText"), x: cx + 0.25, y: 2.2, w: 0.28, h: 0.28 });
    text(s, "AI Manufacturing Copilot", { x: cx + 0.62, y: 2.2, w: 4, h: 0.3, fontFace: HEAD, fontSize: 15, bold: true, valign: "middle" });
    s.addText("Tugas mana yang paling berisiko terlambat dan apa yang harus dilakukan?", { isTextBox: true, x: cx + 1.9, y: 2.7, w: cw - 2.15, h: 0.62, margin: [4, 10, 4, 10], fontSize: 13, color: C.background1, fill: { color: C.accent1 }, valign: "middle" });
    text(s, [
      { text: "Proyek Alpha: biasanya terlambat +6,7 hari, 8 dari 10 simulasi dalam +8,9 hari.", options: { breakLine: true } },
      { text: "WBS-3.1 Sub-assembly sel 02: risiko 87%, +1,5 hari (melebihi rencana, cadangan waktu tipis)", options: { bullet: true, breakLine: true } },
      { text: "WBS-1.2 Pengadaan bahan baku: risiko 87%, +2,0 hari (bergantung pada pemasok)", options: { bullet: true, breakLine: true } },
      { text: "Menurut SOP: jika capaian sel di bawah 90% target shift selama lebih dari 2 jam, pindahkan satu operator Level-2 dari sel sebelah." },
    ], { x: cx + 0.25, y: 3.5, w: cw - 0.5, h: 2.1, fontSize: 13, color: C.text1, paraSpaceAfter: 5 });
    let bx = cx + 0.25;
    bx += badge(s, "SOP-LINE2-OPT · Klausul 1.4", bx, 5.65, "stamp") + 0.12;
    text(s, "keyakinan 0,89", { x: bx, y: 5.65, w: 1.6, h: 0.32, valign: "middle", fontFace: MONO, fontSize: 11, color: C.accent5 });
    text(s, "Jawaban asli prototipe pada data contoh, mode tanpa LLM eksternal (hanya pencarian dokumen); diterjemahkan dari bahasa Inggris.",
      { x: cx, y: 6.52, w: cw, h: 0.4, fontSize: 10, color: C.accent5 });
    const rx = cx + cw + 0.45, rw = W - M - rx;
    text(s, "Supervisor memutuskan", { x: rx, y: 2.0, w: rw, h: 0.4, fontFace: HEAD, fontSize: 20, bold: true });
    s.addImage({ path: decisionImg, x: rx, y: 2.5, w: rw, h: rw * 418 / 948, altText: "Langkah berikutnya untuk WBS-1.4 dengan cap DISETUJUI" });
    s.addShape(pres.shapes.RECTANGLE, { x: rx, y: 2.5, w: rw, h: rw * 418 / 948, fill: { type: "none" }, line: { color: RULE_STRONG, width: 0.75 } });
    const ry = 2.5 + rw * 418 / 948 + 0.3;
    text(s, [
      { text: "AI memberi saran, manusia yang menyetujui atau membatalkan.", options: { bullet: true, breakLine: true } },
      { text: "Setiap keputusan dicatat dengan nama, peran, dan waktu.", options: { bullet: true, breakLine: true } },
      { text: "Mode on-premises: data tidak keluar dari server perusahaan.", options: { bullet: true } },
    ], { x: rx, y: ry, w: rw, h: 1.5, fontSize: 14, color: C.text2, paraSpaceAfter: 6 });
    s.addNotes(`[0:50] Komponen kedua adalah Copilot. Manajer bertanya dengan bahasa biasa: tugas mana yang paling berisiko dan apa yang harus dilakukan. Copilot menjawab dari jadwal yang sudah dianalisis dan mengutip SOP pabrik, lengkap dengan nomor klausulnya. Ini jawaban asli prototipe; di slide kami terjemahkan.
Yang penting: AI tidak memutuskan sendiri. Supervisor menekan Setujui atau Batalkan, dan keputusannya tercatat dengan nama dan perannya. Ini menjawab masalah ketiga: keputusan tidak lagi bergantung pada ingatan satu orang.`);
  }

  // ===== 7. Bukti awal =====
  pres.addSection({ title: "Bukti" });
  {
    const s = newSlide("CONTENT", "Bukti", "04 · Bukti awal", "Prototipe sudah teruji di lingkungan terkendali (TKT 4)");
    const stats = [
      ["0,78", "vs 0,53 cara lama", "Ketepatan membedakan tugas yang akan terlambat dari yang tepat waktu (ROC-AUC), diuji pada 51 proyek nyata yang tidak dipakai saat pelatihan (936 tugas)."],
      ["2.000", "simulasi per jadwal", "Proyek dimainkan 2.000 kali untuk memperkirakan tanggal selesai yang realistis (P50 dan P80)."],
      ["6", "format file", "Dibaca langsung: CSV, Excel, MS Project XML, Primavera XER, PDF, dan Word."],
    ];
    const sw = (CW - 2 * 0.3) / 3;
    for (const [i, [n, l, b]] of stats.entries()) {
      const x = M + i * (sw + 0.3);
      box(s, x, 2.0, sw, 2.55, { name: `bukti-${i + 1}` });
      text(s, n, { x: x + 0.3, y: 2.15, w: 2.2, h: 1.0, fontFace: HEAD, fontSize: 60, bold: true, color: C.accent1 });
      text(s, l, { x: x + 0.3, y: 3.12, w: sw - 0.6, h: 0.3, fontFace: MONO, fontSize: 12, color: C.text1 });
      text(s, b, { x: x + 0.3, y: 3.5, w: sw - 0.6, h: 1.0, fontSize: 12, color: C.text2 });
    }
    // TKT track
    text(s, "Tingkat kesiapterapan teknologi (TKT)", { x: M, y: 4.85, w: 6, h: 0.3, fontFace: MONO, fontSize: 11, color: C.accent5 });
    for (let k = 1; k <= 9; k++) {
      const x = M + (k - 1) * 0.66, now = k <= 4, target = k === 5 || k === 6;
      s.addText(String(k), { isTextBox: true, x, y: 5.22, w: 0.56, h: 0.56, margin: 0, align: "center", valign: "middle", fontFace: MONO, fontSize: 14, bold: true,
        color: now ? C.background1 : target ? C.accent1 : C.accent5, fill: { color: now ? C.accent1 : target ? STAMP_WASH : C.background1 }, line: { color: now || target ? C.accent1 : RULE, width: 0.75, dashType: target ? "dash" : "solid" } });
    }
    text(s, [
      { text: "Sekarang TKT 4: ", options: { bold: true } }, { text: "komponen divalidasi di lingkungan terkendali.", options: { breakLine: true } },
      { text: "Target TKT 6: ", options: { bold: true, color: C.accent1 } }, { text: "prototipe divalidasi di lingkungan industri lewat pilot." },
    ], { x: M, y: 5.95, w: 6, h: 0.75, fontSize: 14, color: C.text2, paraSpaceAfter: 3 });
    const px = 7.35, pw = W - M - px;
    box(s, px, 4.85, pw, 1.95, { fill: STAMP_WASH, line: STAMP_LINE, name: "rencana-evaluasi" });
    text(s, "Yang diukur saat pilot", { x: px + 0.25, y: 4.98, w: pw - 0.5, h: 0.3, fontFace: MONO, fontSize: 11, color: C.accent1 });
    text(s, "Akurasi pembacaan jadwal · galat estimasi durasi · ketepatan prediksi risiko · kualitas rekomendasi jadwal ulang · ketepatan dan kesetiaan jawaban Copilot pada sumber · waktu proses · penerimaan pengguna",
      { x: px + 0.25, y: 5.32, w: pw - 0.5, h: 1.4, fontSize: 14, color: C.accent6, lineSpacingMultiple: 1.1 });
    s.addNotes(`[0:50] Apakah ini sudah terbukti? Untuk tahap TKT 4, ya. Model prediksi risiko kami uji pada 51 proyek nyata yang sama sekali tidak dipakai saat pelatihan, 936 tugas. Skornya 0,78, sedangkan aturan sederhana yang biasa dipakai hanya 0,53. Angka 0,5 artinya sama dengan menebak.
Setiap jadwal juga disimulasikan 2.000 kali untuk tanggal selesai yang realistis, dan prototipe membaca enam format file.
Target berikutnya TKT 6: validasi di lingkungan industri lewat pilot, dengan ukuran yang ada di kotak kanan, termasuk penerimaan pengguna.`);
  }

  // ===== 8. Posisi =====
  {
    const s = newSlide("CONTENT", "Bukti", "04 · Posisi", "MDIP bukan sekadar penjadwal dan bukan sekadar chatbot");
    const rows = [
      ["Microsoft Project", "Manajemen proyek dan penjadwalan", "Fokus manajemen proyek; tanpa basis pengetahuan manufaktur"],
      ["Oracle Primavera P6", "Penjadwalan dan kontrol proyek tingkat lanjut", "Implementasi relatif kompleks; fokus pada penjadwalan"],
      ["SAP Digital Manufacturing", "Integrasi proses manufaktur dan produksi", "Butuh ekosistem SAP dan implementasi skala enterprise"],
      ["Siemens Teamcenter", "Data engineering dan siklus hidup produk", "Fokus pada PLM dan siklus engineering"],
      ["Excel / spreadsheet", "Fleksibel dan mudah dipakai", "Rawan duplikasi dan salah input; analitik prediktif terbatas"],
      ["Chatbot / LLM umum", "Interaksi dengan bahasa sehari-hari", "Tidak mengenal jadwal dan dokumen perusahaan"],
    ];
    const hl = { fill: { color: STAMP_WASH }, color: C.accent6, bold: true };
    s.addTable([
      [head("Solusi"), head("Kekuatan"), head("Keterbatasan dibanding MDIP")],
      ...rows.map((r) => r.map((t, j) => cell(t, j === 0 ? { bold: true } : {}))),
      [cell("MDIP", hl), cell("Penjadwal AI + Copilot bersumber + basis pengetahuan", hl), cell("Perlu validasi lanjutan dan integrasi sistem", { ...hl, bold: false })],
    ], { x: M, y: 2.0, w: CW, colW: [2.9, 4.1, CW - 7.0], rowH: 0.5, border: { type: "solid", pt: 0.75, color: RULE }, fill: { color: C.background1 } });
    text(s, "Posisi MDIP: dari jadwal sampai keputusan dalam satu alur, dengan penjelasan berbasis dokumen.",
      { x: M, y: 6.45, w: CW, h: 0.4, fontSize: 14, color: C.text2 });
    s.addNotes(`[0:35] Di pasar sudah ada alat penjadwalan seperti MS Project dan Primavera, sistem besar seperti SAP dan Siemens, Excel, dan chatbot umum. Masing-masing kuat di satu bagian. MDIP mengisi celah di antaranya: menghubungkan data jadwal, prediksi risiko, rekomendasi, dan penjelasan berbasis dokumen dalam satu alur.
MDIP tidak mengganti sistem yang ada; ia membaca file dari sistem itu. Keterbatasan kami juga kami tulis jujur: masih perlu validasi lanjutan dan integrasi.`);
  }

  // ===== 9. Masa depan =====
  pres.addSection({ title: "Masa depan" });
  {
    const s = newSlide("CONTENT", "Masa depan", "05 · Masa depan", "Ke depan, MDIP menjadi platform keputusan untuk banyak proyek dan banyak pabrik");
    const cols = [
      ["Sekarang", "TKT 4", ["Prototipe terintegrasi berjalan", "Penjadwal AI dan Copilot dengan sumber", "Persetujuan supervisor dan log audit", "6 format file dibaca langsung"]],
      ["Berikutnya", "Pilot · TKT 6", ["Pilot dengan mitra industri manufaktur", "Data proyek yang disetujui atau dianonimkan", "Ukur manfaat dan penerimaan pengguna", "Model diperkuat dengan data historis"]],
      ["Skala", "Produk", ["Integrasi ERP, MES, dan PLM", "Dasbor portofolio untuk eksekutif", "Simulasi skenario jadwal", "Konflik antarproyek (multi-project)", "Modul material planning dan project matchmaking"]],
    ];
    const gap = 0.45, cw = (CW - 2 * gap) / 3;
    for (const [i, [h, tag, items]] of cols.entries()) {
      const x = M + i * (cw + gap), last = i === 2;
      box(s, x, 2.0, cw, 3.4, { fill: last ? STAMP_WASH : C.background1, line: last ? STAMP_LINE : RULE, name: `horizon-${i + 1}` });
      text(s, h, { x: x + 0.3, y: 2.2, w: cw - 0.6, h: 0.45, fontFace: HEAD, fontSize: 24, bold: true, color: last ? C.accent6 : C.text1 });
      badge(s, tag, x + 0.3, 2.72, i === 0 ? "pass" : "stamp");
      text(s, items.map((t, k) => ({ text: t, options: { bullet: true, breakLine: k < items.length - 1 } })),
        { x: x + 0.3, y: 3.2, w: cw - 0.5, h: 2.1, fontSize: 14, color: C.text2, paraSpaceAfter: 5 });
      if (i < 2) s.addShape(pres.shapes.RIGHT_ARROW, { x: x + cw + 0.1, y: 3.6, w: gap - 0.2, h: 0.22, fill: { color: C.accent5 }, line: { color: C.accent5, width: 0 } });
    }
    const half = (CW - 0.3) / 2;
    for (const [i, [ic, l, t]] of [["Globe", "Pasar", "1 mitra → beberapa perusahaan manufaktur di Indonesia → ASEAN"], ["ShieldCheck", "Perlindungan KI", "Paten (metode dan arsitektur integrasi), hak cipta perangkat lunak, merek MDIP"]].entries()) {
      const x = M + i * (half + 0.3);
      box(s, x, 5.65, half, 1.05, { name: `masa-depan-${l}` });
      await iconDot(s, ic, x + 0.25, 5.86, 0.62);
      text(s, l, { x: x + 1.05, y: 5.8, w: half - 1.3, h: 0.3, fontFace: MONO, fontSize: 11, color: C.accent1 });
      text(s, t, { x: x + 1.05, y: 6.1, w: half - 1.3, h: 0.5, fontSize: 14 });
    }
    s.addNotes(`[0:50] Lalu produknya mau jadi apa? Ada tiga tahap.
Sekarang: prototipe terintegrasi di TKT 4.
Berikutnya: pilot bersama mitra industri manufaktur dengan data yang disetujui atau dianonimkan, sampai TKT 6.
Setelah itu skala: terhubung dengan ERP, MES, dan PLM; dasbor portofolio untuk eksekutif; simulasi skenario jadwal; melihat konflik antarproyek; dan modul material planning serta project matchmaking.
Pasarnya dari satu mitra, ke beberapa perusahaan di Indonesia, lalu ASEAN. Kekayaan intelektualnya kami lindungi lewat paten metode dan arsitektur, hak cipta perangkat lunak, dan merek MDIP.`);
  }

  // ===== 10. Model bisnis =====
  pres.addSection({ title: "Rencana bisnis" });
  {
    const s = newSlide("CONTENT", "Rencana bisnis", "06 · Rencana bisnis", "Pelanggan masuk lewat pilot berbayar, lalu berlangganan");
    const steps = ["Identifikasi calon", "Demo produk", "Pilot terbatas", "Ukur manfaat", "Kontrak"];
    const sw = (CW + 4 * 0.12) / 5;
    for (const [i, t] of steps.entries()) {
      const cx = M + i * (sw - 0.12), last = i === 4;
      s.addShape(i === 0 ? pres.shapes.PENTAGON : pres.shapes.CHEVRON, { x: cx, y: 2.0, w: sw, h: 0.6, fill: { color: last ? C.accent1 : STAMP_WASH }, line: { color: STAMP_LINE, width: 0.75 } });
      text(s, `${i + 1}  ${t}`, { x: cx + (i === 0 ? 0.18 : 0.38), y: 2.0, w: sw - 0.6, h: 0.6, valign: "middle", fontSize: 14, bold: true, color: last ? C.background1 : C.accent6 });
    }
    const tiers = [
      ["Pilot / proof of value", "Rp30–50 jt", "per perusahaan", "Satu atau beberapa kasus proyek nyata pelanggan; hasilnya menjadi dasar penawaran."],
      ["Implementasi dan integrasi", "Rp25–50 jt", "per implementasi", "Konfigurasi, integrasi dengan format dan sistem perusahaan, sesuai kompleksitas."],
      ["Langganan tahunan", "Rp100–150 jt", "per perusahaan per tahun", "Lisensi perangkat lunak, ditambah pemeliharaan dan dukungan teknis."],
    ];
    const tw = (CW - 2 * 0.3) / 3;
    for (const [i, [h, p, unit, b]] of tiers.entries()) {
      const x = M + i * (tw + 0.3), last = i === 2;
      box(s, x, 2.95, tw, 2.75, { fill: last ? C.text1 : C.background1, line: last ? C.text1 : RULE, name: `harga-${i + 1}` });
      text(s, h, { x: x + 0.3, y: 3.15, w: tw - 0.6, h: 0.35, fontFace: HEAD, fontSize: 18, bold: true, color: last ? C.background1 : C.text1 });
      text(s, p, { x: x + 0.3, y: 3.55, w: tw - 0.6, h: 0.75, fontFace: HEAD, fontSize: 40, bold: true, color: last ? STAMP_LINE : C.accent1 });
      text(s, unit, { x: x + 0.3, y: 4.3, w: tw - 0.6, h: 0.3, fontFace: MONO, fontSize: 11, color: last ? RULE_STRONG : C.accent5 });
      text(s, b, { x: x + 0.3, y: 4.7, w: tw - 0.6, h: 0.9, fontSize: 13, color: last ? RULE : C.text2 });
    }
    text(s, "Ke depan: layanan AI terkelola (managed AI service). Semua harga adalah hipotesis awal yang divalidasi lewat pilot dan wawancara kesediaan membayar.",
      { x: M, y: 5.95, w: CW, h: 0.6, fontSize: 14, color: C.text2 });
    s.addNotes(`[0:40] Model bisnisnya B2B. Kami cari perusahaan yang cocok, mendemokan produk, lalu menawarkan pilot terbatas berbayar Rp30 sampai 50 juta. Hasil pilot diukur, lalu dikonversi menjadi kontrak: implementasi dan integrasi Rp25 sampai 50 juta, dan langganan tahunan Rp100 sampai 150 juta per perusahaan, ditambah dukungan.
Ini masih hipotesis harga awal; kami validasi lewat pilot dan wawancara kesediaan membayar. Ke depan ada juga layanan AI terkelola.`);
  }

  // ===== 11. Pasar =====
  {
    const s = newSlide("CONTENT", "Rencana bisnis", "06 · Rencana bisnis", "Pasar awal sekitar Rp9 miliar dari 30 perusahaan");
    s.addChart(pres.charts.BAR, [{ name: "Nilai pasar (Rp miliar)", labels: ["TAM", "SAM", "SOM"], values: [300, 90, 9] }], {
      x: M, y: 2.0, w: 6.6, h: 3.9, barDir: "bar", catAxisOrientation: "maxMin", barGapWidthPct: 45,
      chartColors: ["2B3FBF"], showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: '"Rp"#,##0" miliar"', dataLabelFontSize: 13, dataLabelColor: "14181C", dataLabelFontFace: "+mn-lt",
      catAxisLabelColor: "3B434B", catAxisLabelFontSize: 14, catAxisLabelFontFace: "+mn-lt", catAxisLineShow: false,
      valAxisHidden: true, valAxisMaxVal: 380, valGridLine: { style: "none" }, catGridLine: { style: "none" },
      showLegend: false, showTitle: true, title: "Nilai pasar (Rp miliar)", titleFontSize: 12, titleColor: "5F6870", titleFontFace: "+mn-lt",
    });
    const rx = 7.6, rw = W - M - rx;
    const rows = [
      ["TAM", "±1.000 perusahaan manufaktur dan engineering yang relevan × Rp300 jt"],
      ["SAM", "±30% berbasis proyek dan siap digitalisasi: 300 perusahaan"],
      ["SOM", "10% dari SAM dalam beberapa tahun pertama: 30 perusahaan"],
    ];
    for (const [i, [k, t]] of rows.entries()) {
      text(s, k, { x: rx, y: 2.05 + i * 0.72, w: 0.7, h: 0.3, fontFace: MONO, fontSize: 12, bold: true, color: C.accent1 });
      text(s, t, { x: rx + 0.75, y: 2.05 + i * 0.72, w: rw - 0.75, h: 0.62, fontSize: 14, color: C.text2 });
    }
    box(s, rx, 4.3, rw, 1.6, { fill: C.text1, line: C.text1, name: "simulasi-pendapatan" });
    text(s, "Simulasi 10 pelanggan pertama", { x: rx + 0.25, y: 4.45, w: rw - 0.5, h: 0.3, fontFace: MONO, fontSize: 11, color: STAMP_LINE });
    text(s, "Rp1,5 miliar / tahun", { x: rx + 0.25, y: 4.78, w: rw - 0.5, h: 0.6, fontFace: HEAD, fontSize: 32, bold: true, color: C.background1 });
    text(s, "10 pelanggan × langganan Rp150 jt per tahun", { x: rx + 0.25, y: 5.42, w: rw - 0.5, h: 0.35, fontSize: 13, color: RULE });
    text(s, "Estimasi awal untuk business case, perlu divalidasi dengan database industri, kesediaan membayar, dan harga pesaing. Rp300 jt = nilai kontrak tahun pertama indikatif (rincian di lampiran).",
      { x: M, y: 6.15, w: CW, h: 0.55, fontSize: 11, color: C.accent5 });
    s.addNotes(`[0:40] Ukuran pasarnya kami hitung dari bawah. Ada sekitar 1.000 perusahaan manufaktur dan engineering yang relevan di Indonesia, dengan nilai kontrak tahun pertama sekitar Rp300 juta: total pasar sekitar Rp300 miliar. Sekitar 30 persen benar-benar berbasis proyek dan siap digital: Rp90 miliar. Target realistis kami 10 persennya, 30 perusahaan, sekitar Rp9 miliar.
Sebagai simulasi, 10 pelanggan pertama dengan langganan Rp150 juta per tahun memberi Rp1,5 miliar pendapatan langganan per tahun. Semua ini estimasi awal yang masih kami validasi.`);
  }

  // ===== 12. Kelayakan =====
  {
    const s = newSlide("CONTENT", "Rencana bisnis", "06 · Kelayakan", "Layak secara teknis; pasar dan finansial dibuktikan lewat pilot");
    const verdicts = [
      ["Teknis", "LAYAK", "pass", "Teknologinya tersedia dan sudah terintegrasi dalam prototipe."],
      ["Pasar", "PERLU PILOT", "watch", "Kebutuhan jelas; kesediaan memakai diuji bersama calon pengguna."],
      ["Finansial", "PERLU PILOT", "watch", "Kesediaan membayar diuji lewat proposal harga awal."],
    ];
    const lw = 4.3;
    for (const [i, [k, v, tone, b]] of verdicts.entries()) {
      const y = 2.0 + i * 1.15;
      box(s, M, y, lw, 1.05, { name: `kelayakan-${k}` });
      text(s, k, { x: M + 0.25, y: y + 0.14, w: 1.6, h: 0.32, fontFace: HEAD, fontSize: 18, bold: true, valign: "middle" });
      badge(s, v, M + lw - 0.25 - (0.16 + v.length * 0.105), y + 0.14, tone);
      text(s, b, { x: M + 0.25, y: y + 0.52, w: lw - 0.5, h: 0.4, fontSize: 12, color: C.text2 });
    }
    box(s, M, 5.55, lw, 1.2, { fill: STAMP_WASH, line: STAMP_LINE, name: "biaya-mvp" });
    text(s, "Biaya prototipe / MVP", { x: M + 0.25, y: 5.65, w: lw - 0.5, h: 0.3, fontFace: MONO, fontSize: 11, color: C.accent1 });
    text(s, "Rp55 jt", { x: M + 0.25, y: 5.95, w: lw - 0.5, h: 0.6, fontFace: HEAD, fontSize: 34, bold: true, color: C.accent6 });
    const rx = M + lw + 0.4, rw = W - M - rx;
    const risk = [
      ["Kerahasiaan data proyek", "Tinggi", "Anonimisasi, kontrol akses, tata kelola dan perjanjian penggunaan data"],
      ["Halusinasi AI", "Tinggi", "Jawaban hanya dari basis pengetahuan dengan sumber; manusia tetap memutuskan"],
      ["Akurasi prediksi risiko", "Sedang–tinggi", "Validasi dengan data historis dan pengujian model berkala"],
      ["Integrasi dengan sistem perusahaan", "Sedang", "Integrasi lewat API dan arsitektur modular"],
      ["Penerimaan pengguna", "Sedang", "Uji pengguna, pelatihan, iterasi dari masukan, penjelasan yang jelas"],
    ];
    const tone = (d) => (d === "Tinggi" ? C.accent2 : C.accent3);
    s.addTable([
      [head("Risiko utama"), head("Dampak"), head("Mitigasi")],
      ...risk.map(([r, d, m]) => [cell(r, { bold: true }), cell(d, { color: tone(d), bold: true }), cell(m)]),
    ], { x: rx, y: 2.0, w: rw, colW: [2.35, 1.35, rw - 3.7], rowH: 0.72, border: { type: "solid", pt: 0.75, color: RULE }, fill: { color: C.background1 } });
    s.addNotes(`[0:40] Dari studi kelayakan: secara teknis layak, teknologinya sudah tersedia dan sudah terbukti di prototipe dengan biaya MVP sekitar Rp55 juta. Kelayakan pasar dan finansial masih harus dibuktikan lewat pilot, dan itu langkah kami berikutnya.
Risiko terbesar adalah kerahasiaan data dan halusinasi AI. Mitigasinya: anonimisasi dan kontrol akses, Copilot hanya menjawab dari dokumen dengan sumber, dan keputusan tetap di tangan manusia.`);
  }

  // ===== 13. Penutup =====
  pres.addSection({ title: "Penutup" });
  {
    const s = newSlide("CLOSING", "Penutup", "07 · Penutup", "Langkah berikutnya: pilot bersama mitra industri menuju TKT 6");
    const recap = [
      ["Masalah nyata", "Data proyek tersebar dan risiko terlambat baru terlihat saat jadwal sudah menyimpang."],
      ["Solusi teruji", "Penjadwal AI dan Copilot dengan sumber; manusia yang memutuskan. TKT 4."],
      ["Jalur bisnis", "Pilot berbayar → implementasi → langganan tahunan; target awal 30 perusahaan."],
    ];
    for (const [i, [h, b]] of recap.entries()) {
      const y = 2.15 + i * 1.15;
      text(s, `0${i + 1}`, { x: M, y: y + 0.03, w: 0.5, h: 0.3, fontFace: MONO, fontSize: 13, color: STAMP_LINE });
      text(s, h, { x: M + 0.55, y, w: 7.4, h: 0.4, fontFace: HEAD, fontSize: 22, bold: true, color: C.background1 });
      text(s, b, { x: M + 0.55, y: y + 0.42, w: 7.4, h: 0.5, fontSize: 15, color: RULE });
    }
    const qx = 9.55;
    s.addImage({ data: qr, x: qx, y: 2.15, w: 2.6, h: 2.6, altText: "Kode QR ke demo MDIP: mdip-ecru.vercel.app" });
    text(s, "Coba demonya", { x: qx, y: 4.9, w: 3.2, h: 0.3, fontFace: MONO, fontSize: 12, color: STAMP_LINE });
    text(s, "mdip-ecru.vercel.app", { x: qx, y: 5.2, w: 3.2, h: 0.4, fontSize: 16, bold: true, color: C.background1 });
    s.addShape(pres.shapes.LINE, { x: M, y: 5.85, w: CW, h: 0, line: { color: "3B434B", width: 0.75 } });
    text(s, [
      { text: "Tim  ", options: { fontFace: MONO, fontSize: 12, color: RULE_STRONG } },
      { text: "Kentaro Nareswara · Michelle · Valerie · Nadhira · Ilham · Jocelyn" },
    ], { x: M, y: 6.1, w: 9, h: 0.4, fontSize: 15, color: C.background1 });
    text(s, "Terima kasih", { x: W - M - 3, y: 6.02, w: 3, h: 0.5, align: "right", fontFace: HEAD, fontSize: 24, bold: true, color: C.background1 });
    s.addNotes(`[0:30] Ringkasnya: masalahnya nyata, solusinya sudah berjalan sebagai prototipe TKT 4, dan jalur bisnisnya jelas dari pilot ke langganan.
Langkah berikutnya adalah pilot bersama mitra industri menuju TKT 6. Silakan pindai kode QR untuk mencoba demonya sendiri. Terima kasih, kami siap menjawab pertanyaan.`);
  }

  // ===== Lampiran =====
  pres.addSection({ title: "Lampiran" });
  {
    const s = newSlide("CONTENT", "Lampiran", "Lampiran A", "Daftar risiko lengkap dan mitigasinya");
    const risk = [
      ["Kerahasiaan data proyek/manufaktur", "Tinggi", "Anonimisasi, access control, data governance, dan perjanjian penggunaan data"],
      ["Privasi dan keamanan data", "Tinggi", "Security controls, pembatasan akses, logging, privacy by design"],
      ["Halusinasi AI", "Tinggi", "RAG, grounding ke knowledge base, sitasi/bukti, evaluasi, human-in-the-loop"],
      ["Akurasi prediksi risiko", "Sedang–tinggi", "Validasi dengan data historis dan pengujian model berkala"],
      ["Integrasi dengan sistem perusahaan", "Sedang", "Integrasi berbasis API dan arsitektur modular"],
      ["Ketergantungan pada LLM/API/cloud", "Sedang", "Abstraction layer, pemantauan penggunaan, alternatif model/infrastruktur"],
      ["Penerimaan pengguna", "Sedang", "User testing, pelatihan, iterasi dari feedback, explainability"],
      ["Perlindungan KI", "Sedang", "Dokumentasi kontribusi, IP agreement, prior-art search, perlindungan software/know-how"],
      ["Perubahan kebutuhan bisnis", "Sedang", "Arsitektur modular dan continuous improvement"],
    ];
    s.addTable([
      [head("Risiko/hambatan"), head("Dampak"), head("Mitigasi awal")],
      ...risk.map(([r, d, m]) => [cell(r, { bold: true, fontSize: 12 }), cell(d, { fontSize: 12, bold: true, color: d === "Tinggi" ? C.accent2 : C.accent3 }), cell(m, { fontSize: 12 })]),
    ], { x: M, y: 2.0, w: CW, colW: [3.6, 1.6, CW - 5.2], rowH: 0.45, border: { type: "solid", pt: 0.75, color: RULE }, fill: { color: C.background1 } });
    s.addNotes("Lampiran: daftar risiko lengkap dari Lembar Studi Kelayakan Produk. Tampilkan hanya jika ditanya.");
  }
  {
    const s = newSlide("CONTENT", "Lampiran", "Lampiran B", "Rincian harga indikatif dan biaya pembuatan MVP");
    const hw = (CW - 0.5) / 2;
    const t1 = [["Setup dan implementasi awal", "Rp100 jt"], ["Konfigurasi knowledge base dan data", "Rp50 jt"], ["Integrasi dan deployment", "Rp50 jt"], ["Training dan onboarding", "Rp25 jt"], ["Subscription/support tahun pertama", "Rp75 jt"]];
    const t2 = [["Data preparation, preprocessing, dan governance", "Rp8 jt"], ["Pengembangan AI Project Scheduler", "Rp12 jt"], ["Pengembangan RAG dan AI Manufacturing Copilot", "Rp12 jt"], ["Infrastruktur, cloud/API, database, dan testing", "Rp8 jt"], ["Integrasi dan industrial validation", "Rp7 jt"], ["Dokumentasi, evaluasi, dan penyempurnaan prototipe", "Rp8 jt"]];
    const tbl = (rows, total, title) => [
      [head(title), head("Estimasi")],
      ...rows.map(([k, v]) => [cell(k, { fontSize: 12 }), cell(v, { fontSize: 12, align: "right", fontFace: MONO })]),
      [cell("Total indikatif", { bold: true, fontSize: 12, fill: { color: STAMP_WASH } }), cell(total, { bold: true, fontSize: 12, align: "right", fontFace: MONO, fill: { color: STAMP_WASH } })],
    ];
    s.addTable(tbl(t1, "Rp300 jt", "Nilai kontrak tahun pertama per pelanggan"), { x: M, y: 2.0, w: hw, colW: [hw - 1.3, 1.3], rowH: 0.45, border: { type: "solid", pt: 0.75, color: RULE }, fill: { color: C.background1 } });
    s.addTable(tbl(t2, "Rp55 jt", "Biaya prototipe / MVP (anggaran riset tahun pertama)"), { x: M + hw + 0.5, y: 2.0, w: hw, colW: [hw - 1.3, 1.3], rowH: 0.45, border: { type: "solid", pt: 0.75, color: RULE }, fill: { color: C.background1 } });
    text(s, "Harga perlu divalidasi lewat pilot industri dan kesediaan membayar. Biaya MVP adalah biaya pengembangan dalam konteks riset, belum harga pokok produksi komersial.",
      { x: M, y: 5.9, w: CW, h: 0.6, fontSize: 12, color: C.accent5 });
    s.addNotes("Lampiran: rincian Rp300 jt dari Lembar Potensi Produk dan Rp55 jt dari Lembar Studi Kelayakan Produk.");
  }
  {
    const s = newSlide("CONTENT", "Lampiran", "Lampiran C", "Detail model prediksi risiko dan Copilot di prototipe");
    const rows = [
      ["Data latih", "4.149 tugas nyata dari 251 proyek + 7.855 tugas sintetis (total 12.004 tugas, 1.151 proyek)"],
      ["Fitur", "18 fitur per tugas: durasi rencana vs prakiraan, cadangan waktu, ketergantungan, beban stasiun kerja, dan lainnya"],
      ["Ambang putusan", "Pantau jika peluang terlambat ≥ 0,25; Tahan jika ≥ 0,60"],
      ["Uji tak terlihat", "51 proyek nyata (36 proyek pemesinan CNC + 15 proyek DSLIB, 936 tugas): ROC-AUC 0,78 (CNC 0,75; DSLIB 0,81) vs aturan sederhana 0,53"],
      ["Simulasi", "2.000 simulasi Monte Carlo per jadwal; P50 = biasanya, P80 = 8 dari 10 simulasi"],
      ["Copilot", "Pencarian atas indeks SOP dan jadwal teranalisis, dengan sintesis LLM opsional; mode on-premises menjawab tanpa LLM eksternal"],
    ];
    s.addTable([[head("Komponen"), head("Detail")], ...rows.map(([k, v]) => [cell(k, { bold: true }), cell(v)])],
      { x: M, y: 2.0, w: CW, colW: [2.4, CW - 2.4], rowH: 0.6, border: { type: "solid", pt: 0.75, color: RULE }, fill: { color: C.background1 } });
    s.addNotes("Lampiran: detail teknis untuk juri. Selalu sebut 0,78 pada 51 proyek nyata yang tidak dipakai saat pelatihan, bukan skor pada data latih.");
  }
  {
    const s = newSlide("CONTENT", "Lampiran", "Lampiran D", "Sumber 10 pelanggan pertama dan hambatan masuk pasar");
    const hw = (CW - 0.5) / 2;
    const lists = [
      ["Sumber 10 pelanggan pertama", ["Mitra industri riset", "Jaringan industri kampus", "Alumni dan jaringan profesional", "Asosiasi industri", "Pendekatan langsung ke perusahaan manufaktur", "Seminar, webinar, dan demo teknologi", "Program transfer teknologi kampus"]],
      ["Hambatan masuk bagi pesaing baru", ["Dataset manufaktur historis yang berkualitas", "Pemahaman penjadwalan dan manufaktur berbasis proyek", "Integrasi dengan format dan sistem internal perusahaan", "Basis pengetahuan proyek yang akurat", "Validasi model dengan kasus nyata", "Keamanan dan kerahasiaan data perusahaan", "Kepercayaan project manager dan pengguna industri"]],
    ];
    for (const [i, [h, items]] of lists.entries()) {
      const x = M + i * (hw + 0.5);
      box(s, x, 2.0, hw, 3.6, { name: `lampiran-d-${i + 1}` });
      text(s, h, { x: x + 0.3, y: 2.2, w: hw - 0.6, h: 0.4, fontFace: HEAD, fontSize: 20, bold: true });
      text(s, items.map((t, k) => ({ text: t, options: { bullet: true, breakLine: k < items.length - 1 } })), { x: x + 0.3, y: 2.75, w: hw - 0.6, h: 3.7, fontSize: 14, color: C.text2, paraSpaceAfter: 8 });
    }
    s.addNotes("Lampiran: dari Lembar Potensi Produk (go-to-market dan hambatan masuk).");
  }
  {
    const s = newSlide("CONTENT", "Lampiran", "Lampiran E", "Sumber data dan dokumen");
    const src = [
      "Lembar Potensi Inovasi: Manufacturing Decision Intelligence Platform (MDIP), 17 September 2026",
      "Lembar Potensi Produk: MDIP, AI Project Scheduler & AI Manufacturing Copilot, 17 September 2026",
      "Lembar Studi Kelayakan Produk (berdasarkan design thinking): MDIP, 17 September 2026",
      "DSLIB v3.4: basis data proyek nyata dengan periode pelacakan, dipakai untuk pelatihan dan uji model",
      "Data jadwal pemesinan CNC dan Levy (2014) Production Data, dipakai untuk pelatihan dan uji model",
      "Prototipe MDIP: mdip-ecru.vercel.app (tangkapan layar di slide 6 dan 7 memakai jadwal contoh)",
      "Latar belakang: temuan mitra industri (2026); Ramadhan & Waty, Engineering, Technology & Applied Science Research, doi 10.48084/etasr.9449; Deloitte Insights, ketahanan rantai pasok global (2024)",
      "Latar belakang: McKinsey & Company, The State of AI in 2025 (n = 1.993); Domo, survei 750 pemimpin bisnis tentang decision intelligence",
    ];
    text(s, src.map((t, k) => ({ text: t, options: { bullet: { type: "number" }, breakLine: k < src.length - 1 } })), { x: M, y: 2.05, w: CW, h: 4.6, fontSize: 14, color: C.text2, paraSpaceAfter: 9 });
    s.addNotes("Lampiran: sumber semua angka di presentasi ini.");
  }

  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("wrote", OUT);
})().catch((e) => { console.error(e); process.exit(1); });
