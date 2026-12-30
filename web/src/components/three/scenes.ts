import * as THREE from "three";
import gsap from "gsap";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { VerdictTone } from "@/components/ui/Verdict";
import type { View } from "./engine";
import type { SceneName, SceneTask } from "./types";

const C = {
  white: 0xf5f7ff, pad: 0xe4eafb, picked: 0xbfceff, blue: 0x2457f5, deep: 0x0b1e7a, steel: 0xaebbdd,
  dark: 0x2a3563, glass: 0x1b2f8f, heat: 0xff7a33, ok: 0x22a062,
};
const TONE: Record<VerdictTone, number> = { hold: 0xd9382c, warn: 0xe09a1a, pass: C.ok, neutral: 0x9aa4bf, info: C.blue };

type V3 = [number, number, number];
type Extra = THREE.MeshStandardMaterialParameters;
type Solid = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
type Act = (p: number) => void;

const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const swing = (p: number, turns = 1) => Math.sin(p * Math.PI * turns);
const hop = (p: number, turns = 1) => Math.max(0, swing(p, turns));

/* ---------- solids ---------- */

/** Plain colours share one material; anything recoloured or lit on its own passes `extra` and gets its own. */
const shared = new Map<number, THREE.MeshStandardMaterial>();
function mat(color: number, extra?: Extra) {
  const make = () => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.04, ...extra });
  if (extra) return make();
  let m = shared.get(color);
  if (!m) shared.set(color, (m = make()));
  return m;
}
function solid(parent: THREE.Object3D, geometry: THREE.BufferGeometry, color: number, extra?: Extra): Solid {
  const m = new THREE.Mesh(geometry, mat(color, extra));
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
/** Boxes and cylinders are placed by their base, so heights read straight from the numbers. */
function box(g: THREE.Object3D, w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0, r = 0.08, extra?: Extra) {
  const m = solid(g, new RoundedBoxGeometry(w, h, d, 3, Math.max(0.01, Math.min(r, w / 2.2, h / 2.2, d / 2.2))), color, extra);
  m.position.set(x, y + h / 2, z);
  return m;
}
function cyl(g: THREE.Object3D, r: number, h: number, color: number, x = 0, y = 0, z = 0, extra?: Extra) {
  const m = solid(g, new THREE.CylinderGeometry(r, r, h, 32), color, extra);
  m.position.set(x, y + h / 2, z);
  return m;
}
function ball(g: THREE.Object3D, r: number, color: number, x: number, y: number, z: number) {
  const m = solid(g, new THREE.SphereGeometry(r, 24, 18), color);
  m.position.set(x, y, z);
  return m;
}
function link(g: THREE.Object3D, a: V3, b: V3, color: number, r = 0.07) {
  const va = vec(...a);
  const vb = vec(...b);
  const m = solid(g, new THREE.CylinderGeometry(r, r, va.distanceTo(vb), 12), color);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(vec(0, 1, 0), vb.sub(va).normalize());
}
function group(parent: THREE.Object3D, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function pad(g: THREE.Object3D, color: number, w = 3, d = 2.5) {
  box(g, w + 0.16, 0.1, d + 0.16, color, 0, -0.14, 0, 0.05);
  box(g, w, 0.14, d, C.pad, 0, -0.1, 0, 0.06);
}

/* ---------- the plant ---------- */

const METAL: Extra = { metalness: 0.35, roughness: 0.4 };

function truck(g: THREE.Object3D, x: number, z: number, cab = C.blue) {
  const t = group(g, x, 0, z);
  box(t, 1.45, 0.82, 0.86, C.white, -0.35, 0.32, 0);
  box(t, 0.55, 0.66, 0.86, cab, 0.72, 0.28, 0);
  box(t, 0.06, 0.26, 0.66, C.glass, 1.0, 0.6, 0);
  for (const wx of [-0.85, -0.45, 0.7])
    for (const wz of [-0.45, 0.45]) {
      const w = cyl(t, 0.2, 0.16, C.dark, wx, 0, wz);
      w.rotation.x = Math.PI / 2;
      w.position.y = 0.2;
    }
  return t;
}
/** The supervisor's stamp; returns the part that presses down. */
function stamp(g: THREE.Object3D, x: number, y: number, z = 0) {
  const s = group(g, x, y, z);
  cyl(s, 0.52, 0.23, C.deep);
  cyl(s, 0.17, 0.6, C.blue, 0, 0.23, 0);
  ball(s, 0.32, C.blue, 0, 0.97, 0);
  return s;
}

const CELLS: ((g: THREE.Object3D) => Act)[] = [
  function dock(g) {
    box(g, 2.2, 0.28, 0.9, C.white, 0, 0, -0.6);
    for (let i = 0; i < 3; i++) box(g, 0.55, 0.22, 0.6, C.steel, -0.65 + i * 0.65, 0.28, -0.6, 0.05, METAL);
    const top = box(g, 0.55, 0.22, 0.6, C.steel, -0.32, 0.5, -0.6, 0.05, METAL);
    truck(g, -0.1, 0.55);
    return (p) => (top.position.y = 0.61 + hop(p) * 0.5);
  },
  function cnc(g) {
    box(g, 2.3, 0.22, 1.6, C.steel);
    box(g, 2.05, 1.3, 1.35, C.white, 0, 0.22, 0, 0.16);
    box(g, 1.05, 0.72, 0.06, C.glass, -0.3, 0.55, 0.69, 0.04, { roughness: 0.2, metalness: 0.3 });
    box(g, 0.34, 0.62, 0.14, C.dark, 0.68, 0.62, 0.72);
    box(g, 0.24, 0.18, 0.04, C.blue, 0.68, 0.98, 0.8);
    box(g, 2.07, 0.16, 1.37, C.blue, 0, 1.3, 0);
    const spindle = group(g, -0.3, 0.6, 0.55);
    cyl(spindle, 0.11, 0.34, C.steel, 0, 0.12, 0.18);
    return (p) => (spindle.position.x = -0.3 + swing(p, 4) * 0.3);
  },
  function furnace(g) {
    box(g, 2.1, 0.22, 1.7, C.steel);
    box(g, 1.7, 1.25, 1.35, C.white, 0, 0.22, 0, 0.32);
    const door = box(g, 0.86, 0.78, 0.08, C.dark, -0.1, 0.42, 0.7, 0.2);
    const glow = box(g, 0.56, 0.46, 0.05, C.heat, -0.1, 0.58, 0.745, 0.14, { emissive: C.heat, emissiveIntensity: 0.55 });
    cyl(g, 0.17, 0.95, C.deep, 0.45, 1.45, -0.25);
    cyl(g, 0.22, 0.12, C.steel, 0.45, 2.4, -0.25);
    cyl(g, 0.1, 0.55, C.blue, -0.5, 1.45, -0.25);
    return (p) => {
      door.position.y = 0.81 + swing(p) * 0.75;
      glow.material.emissiveIntensity = 0.55 + swing(p) * 1.1;
    };
  },
  function press(g) {
    box(g, 2.2, 0.55, 1.35, C.deep);
    box(g, 0.34, 1.75, 0.55, C.blue, -0.86, 0.55, -0.15);
    box(g, 0.34, 1.75, 0.55, C.blue, 0.86, 0.55, -0.15);
    box(g, 2.22, 0.55, 1.05, C.blue, 0, 2.3, 0, 0.16);
    box(g, 1.0, 0.2, 0.8, C.white, 0, 0.55, 0);
    const ram = group(g);
    cyl(ram, 0.16, 0.6, C.steel, 0, 1.7, 0, { metalness: 0.5, roughness: 0.3 });
    box(ram, 1.1, 0.32, 0.86, C.steel, 0, 1.38, 0, 0.06, METAL);
    return (p) => (ram.position.y = -Math.abs(swing(p, 2)) * 0.6);
  },
  function cmm(g) {
    box(g, 2.1, 0.62, 1.45, C.dark);
    box(g, 0.5, 0.24, 0.5, C.steel, -0.25, 0.62, 0.05, 0.05, METAL);
    const bridge = group(g);
    box(bridge, 0.18, 0.95, 0.2, C.white, 0.2, 0.62, -0.6);
    box(bridge, 0.18, 0.95, 0.2, C.white, 0.2, 0.62, 0.6);
    box(bridge, 0.28, 0.24, 1.45, C.blue, 0.2, 1.57, 0);
    cyl(bridge, 0.05, 0.5, C.steel, 0.2, 1.07, 0.05);
    return (p) => (bridge.position.x = -swing(p) * 0.65);
  },
  function shipping(g) {
    box(g, 1.25, 0.14, 1.1, C.steel, -0.5, 0, -0.3);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) box(g, 0.52, 0.48, 0.46, C.white, -0.79 + i * 0.57, 0.14, -0.55 + j * 0.5);
    const top = box(g, 0.52, 0.48, 0.46, C.blue, -0.5, 0.62, -0.3);
    truck(g, 0.35, 0.62, C.deep);
    return (p) => (top.position.y = 0.86 + swing(p) * 0.55);
  },
];
const CELL_TOP = [2.1, 2.55, 3.25, 3.95, 2.45, 2.1];

function emblem(g: THREE.Object3D, scale: number) {
  const hex = (r: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = Math.PI / 2 + (i * Math.PI) / 3;
      return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
    });
  const shape = new THREE.Shape(hex(1.5));
  shape.holes.push(new THREE.Path(hex(1.18)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.34, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 3 });
  geo.center();
  solid(g, geo, C.blue, { metalness: 0.25, roughness: 0.35 });
  ball(g, 0.2, C.deep, -0.62, -0.46, 0);
  ball(g, 0.2, C.deep, 0, 0, 0);
  ball(g, 0.2, C.blue, 0.62, 0.46, 0);
  link(g, [-0.42, -0.31, 0], [-0.2, -0.15, 0], C.deep, 0.06);
  link(g, [0.2, 0.15, 0], [0.42, 0.31, 0], C.deep, 0.06);
  g.scale.setScalar(scale);
  return g;
}

/** Lets an item's own parts jump one after another. */
function ripple(parts: THREE.Object3D[], height: number, gap: number): Act {
  const rest = parts.map((c) => c.position.y);
  return (p) => parts.forEach((c, i) => (c.position.y = rest[i] + Math.max(0, Math.sin(p * Math.PI * 2 - i * gap)) * height));
}

const ids = (prefix: string, picked: (number | string)[]) => picked.map((i) => `${prefix}${i}`);
const num = (id: string) => Number(id.slice(1));

/* ---------- scenes ---------- */

/** The production line: one work cell per task. Parts ride the belts and wait in front of a held cell. */
function line(v: View) {
  const tasks = v.params.tasks ?? [];
  const n = tasks.length;
  // Phones: stations in a column when there are many, or when their names would run into each other.
  const tall = v.narrow && (n > 4 || (n > 2 && tasks.some((t) => t.station.length > 11)));
  const pos = tasks.map((_, k): [number, number] =>
    tall ? [k % 2 ? 2.4 : -2.4, (k - (n - 1) / 2) * 4] : [(k - (n - 1) / 2) * 4.2, k % 2 ? -1.2 : 1]
  );
  v.frame = tall
    ? { t: [0, 1.5, 0], dir: [0.12, 0.95, 1], w: 9.4, h: n * 2.6 + 4.4 } // the constant leaves room for the first cell's label
    : { t: [0, 1.2, 0], dir: [0.22, 0.62, 1], w: Math.max(12, n * 4.2 + 1), h: 8.6 };

  tasks.forEach((t, k) => {
    const [x, z] = pos[k];
    const holder = group(v.scene, x, 0, z);
    pad(holder, TONE[t.tone]);
    v.item(`t${k}`, holder, CELLS[t.cell](group(holder, 0, 0.04, 0)));
    v.pickable(holder, `t${k}`);
    v.label({ title: t.station, text: t.verdict, tone: t.tone }, () => vec(x, CELL_TOP[t.cell] + (v.narrow ? 0.8 : 0.2) + holder.position.y, z), "cell");
  });

  for (let k = 0; k < n - 1; k++) {
    const a = vec(pos[k][0], 0, pos[k][1]);
    const b = vec(pos[k + 1][0], 0, pos[k + 1][1]);
    const d = b.clone().sub(a);
    const len = d.length() - 3.1;
    const mid = a.add(b).multiplyScalar(0.5);
    const belt = group(v.scene, mid.x, 0, mid.z);
    belt.rotation.y = -Math.atan2(d.z, d.x);
    const long = Math.max(0.6, len + 0.5);
    box(belt, long, 0.1, 0.5, C.steel, 0, -0.06, 0, 0.03);
    box(belt, long, 0.02, 0.32, C.deep, 0, 0.04, 0, 0.005);
    const part = box(belt, 0.3, 0.24, 0.3, C.blue, 0, 0.06, 0, 0.05);
    if (v.still) continue;
    const held = tasks[k + 1].tone === "hold";
    let last = 0;
    v.updaters.push((_, now) => {
      const s = (now * 0.22 + k * 0.31) % 1;
      part.position.x = -len / 2 + (held ? Math.min(s * 1.6, 0.82) : s) * len;
      // A part arriving sets the next cell working; a held cell stays still.
      if (s < last && !held) v.items[`t${k + 1}`].t = 0;
      last = s;
      return true;
    });
  }

  v.intro = (tl) => tasks.forEach((_, k) => tl.from(v.items[`t${k}`], { drop: 3.4, duration: 0.7, ease: "bounce.out" }, 0.1 + k * 0.13));
  v.onHit = (id) => v.pick(num(id));
  v.onSelect = (i) => {
    v.raise([`t${i}`], 0.6);
    const it = v.items[`t${i}`];
    if (!it) return;
    v.run(`t${i}`);
    v.ring(it.group.position);
  };
  if (v.params.travel && !tall && !v.still) {
    const wide = v.frame.w;
    v.onProgress = (p) => {
      v.frame.dir = [0.22 + p * 0.5, 0.62 + p * 0.16, 1];
      v.frame.w = wide - p * 1.6;
    };
  }
}

function upload(v: View) {
  v.frame = { t: [0, 1.35, 0], dir: [0.25, 0.36, 1], w: 6, h: 4.3 };
  const tray = group(v.scene);
  box(tray, 3, 0.18, 1.6, C.pad, 0, -0.18, 0);
  box(tray, 2.1, 0.1, 1.05, C.white, 0, 0, 0, 0.04);
  for (const z of [-0.26, 0, 0.26]) box(tray, 1.5, 0.03, 0.08, C.steel, 0, 0.1, z, 0.01);
  const e = emblem(group(v.scene, 0, 2.05, 0), 0.8);
  let lift = 0;
  let goal = 0;
  v.updaters.push((dt, now) => {
    const d = goal - lift;
    lift += d * Math.min(1, dt * 8);
    e.position.y = 2.05 + lift + (v.still ? 0 : Math.sin(now * 1.1) * 0.12);
    if (v.still) return Math.abs(d) > 0.002;
    e.rotation.y = Math.sin(now * 0.55) * 0.45;
    return true;
  });
  v.onHot = (on) => (goal = on ? 0.45 : 0);
  v.pickable(e, "emblem");
  v.onHit = () => v.pick("emblem");
}

/** File in, one task flagged, supervisor stamps it. Plays through once, then answers clicks. */
function steps(v: View) {
  const at = v.narrow ? [[0, -4.2], [0, 0], [0, 4.2]] : [[-7.4, 0.5], [0, -0.5], [7.4, 0.5]];
  v.frame = v.narrow ? { t: [0, 0.6, 0], dir: [0.3, 0.8, 1], w: 6.5, h: 12 } : { t: [0, 0.9, 0], dir: [0.2, 0.55, 1], w: 21.5, h: 5.2 };
  if (!v.narrow) box(v.scene, 17, 0.06, 0.34, C.pad, 0, -0.14, 0, 0.02);

  const a = group(v.scene, at[0][0], 0, at[0][1]);
  box(a, 3, 0.16, 2.2, C.pad, 0, -0.14, 0);
  const sheets = [0, 1, 2].map((i) => {
    const s = group(a, i * 0.1 - 0.1, 0.06 + i * 0.22, -i * 0.08);
    box(s, 2.1, 0.1, 1.5, i === 2 ? C.white : C.steel, 0, 0, 0, 0.04);
    return s;
  });
  [-0.45, -0.05, 0.35].forEach((z, i) => box(sheets[2], i === 1 ? 1.5 : 1.1, 0.04, 0.16, i === 1 ? C.blue : C.steel, i === 1 ? 0 : -0.2, 0.1, z, 0.02));
  v.item("s0", a, (p) => (sheets[2].position.y = 0.5 + swing(p) * 1.2));

  const b = group(v.scene, at[1][0], 0, at[1][1]);
  box(b, 3.4, 0.16, 2.2, C.pad, 0, -0.14, 0);
  box(b, 0.8, 0.55, 0.9, C.white, -1.05, 0.02, 0);
  const risk = box(b, 0.8, 1.45, 0.9, TONE.hold, 0, 0.02, 0);
  box(b, 0.8, 0.55, 0.9, C.white, 1.05, 0.02, 0);
  const mark = group(b, 0, 2.15, 0);
  cyl(mark, 0.09, 0.5, TONE.hold, 0, 0.22, 0);
  cyl(mark, 0.1, 0.12, TONE.hold);
  v.item("s1", b, (p) => {
    risk.scale.y = 1 + swing(p) * 0.45;
    risk.position.y = 0.02 + 0.725 * risk.scale.y;
    mark.position.y = 2.15 + swing(p) * 0.65;
  });

  const c = group(v.scene, at[2][0], 0, at[2][1]);
  box(c, 3, 0.16, 2.2, C.pad, 0, -0.14, 0);
  box(c, 2.1, 0.1, 1.55, C.white, 0, 0.02, 0, 0.04);
  const ink = cyl(c, 0.42, 0.04, C.blue, 0, 0.12, 0);
  const press = stamp(c, 0, 0.75);
  v.item("s2", c, (p) => {
    press.position.y = 0.75 - Math.sin(Math.min(1, p * 1.6) * Math.PI) * 0.6;
    ink.visible = p > 0.3;
  });

  [a, b, c].forEach((g, i) => v.pickable(g, `s${i}`));
  const play = (id: string) => {
    v.run(id);
    v.ring(v.items[id].group.position);
  };
  // The first run also names each step as it happens, so the text below follows the picture.
  v.intro = (tl) => [0, 1, 2].forEach((i) => tl.call(() => (play(`s${i}`), v.pick(i)), [], 0.2 + i * 0.9));
  v.onHit = (id) => {
    play(id);
    v.pick(num(id));
  };
  v.onSelect = (i) => play(`s${i}`);
}

/** The schedule on a board: dashed outline is the plan, the solid bar is the forecast. */
function gantt(v: View) {
  const tasks = v.params.tasks ?? [];
  const n = Math.max(1, tasks.length);
  const horizon = Math.max(1, v.params.horizon ?? 0, ...tasks.map((t) => t.start + Math.max(t.plan, t.forecast)));
  const U = 15.5 / horizon;
  const X0 = -5.2;
  const row = 1.22;
  const depth = n * row + 0.7;
  const day = (d: number) => X0 + d * U;
  const mid = !v.narrow && v.host.clientWidth < 1150;
  v.frame = {
    t: [v.narrow ? 1.5 : mid ? -1.2 : 0.1, 0, 0.35],
    dir: [0, 0.95, 0.7],
    w: v.narrow ? 19.5 : mid ? 25 : 23,
    h: depth * 0.83 + 1.6,
  };
  box(v.scene, 16.2, 0.14, depth, C.white, day(horizon / 2), -0.22, 0, 0.06);
  [...new Set([0, 1, 2, 3, 4].map((i) => Math.round((horizon * i) / 4)))].forEach((d) => {
    box(v.scene, 0.04, 0.02, depth - 0.3, C.steel, day(d), -0.08, 0, 0.005);
    v.label({ text: `${v.params.day}${d}` }, () => vec(day(d), 0, depth / 2 + 0.45), "axis");
  });

  const bars: { bar: Solid; from: number; w: number; start: number; len: number }[] = [];
  tasks.forEach((t, i) => {
    const z = (i - (n - 1) / 2) * row;
    const holder = group(v.scene, 0, 0, z);
    const planW = Math.max(0.12, t.plan * U - 0.06);
    const barW = Math.max(0.12, t.forecast * U - 0.08);
    const plan = box(holder, planW, 0.16, 0.9, C.deep, day(t.start) + (t.plan * U) / 2, -0.06, 0, 0.04, { transparent: true, opacity: 0.1, depthWrite: false });
    plan.castShadow = false;
    const outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(planW, 0.16, 0.9)),
      new THREE.LineDashedMaterial({ color: C.deep, dashSize: 0.16, gapSize: 0.11 })
    );
    outline.computeLineDistances();
    outline.position.copy(plan.position);
    holder.add(outline);
    const from = day(t.start) + 0.04;
    const bar = box(holder, barW, 0.5, 0.5, TONE[t.tone], from + barW / 2, 0.02, 0, 0.09);
    bars.push({ bar, from, w: barW, start: t.start, len: t.forecast });
    v.item(`t${i}`, holder);
    v.pickable(holder, `t${i}`);
    v.label({ text: v.narrow ? t.code.replace(/^WBS-/i, "") : t.name }, () => vec(X0 - 0.45, 0.2, z), "row");
  });

  // Bars fill in working order, each taking a share of the time its task takes.
  v.intro = (tl) =>
    bars.forEach(({ bar, from, w, start, len }) =>
      tl.from(bar.scale, {
        x: 0.001,
        duration: Math.max(0.18, (len / horizon) * 1.8),
        ease: "power1.out",
        onUpdate: () => (bar.position.x = from + (w * bar.scale.x) / 2),
      }, 0.1 + (start / horizon) * 1.8)
    );
  const place = (b: (typeof bars)[number]) => {
    b.bar.scale.x = Math.max(0.001, (b.len * U - 0.08) / b.w);
    b.bar.position.x = day(b.start) + 0.04 + (b.w * b.bar.scale.x) / 2;
    v.touch();
  };
  v.onMove = (next) =>
    bars.forEach((b, i) => {
      if (!next[i]) return;
      const to = { start: next[i].start, len: next[i].forecast };
      if (v.still) place(Object.assign(b, to));
      else gsap.to(b, { ...to, duration: 0.45, ease: "power2.out", overwrite: true, onUpdate: () => place(b) });
    });
  v.onHit = (id) => v.pick(num(id));
  v.onSelect = (...picked) => v.raise(ids("t", picked), 0.75);
}

function method(v: View) {
  const at = v.narrow ? [[-2.4, -3], [2.4, -1], [-2.4, 1.6], [2.4, 3.6]] : [[-9, 0.8], [-3, -0.7], [3, 0.8], [9, -0.7]];
  v.frame = v.narrow ? { t: [0, 0.8, 0.3], dir: [0.25, 0.8, 1], w: 9, h: 9 } : { t: [0, 1, 0], dir: [0.22, 0.6, 1], w: 23.5, h: 5.4 };
  for (let i = 0; i < 3; i++) link(v.scene, [at[i][0], 0, at[i][1]], [at[i + 1][0], 0, at[i + 1][1]], 0x7c9cff, 0.06);
  const g = at.map(([x, z]) => {
    const h = group(v.scene, x, 0, z);
    box(h, 3.1, 0.2, 2.4, C.white, 0, -0.18, 0, 0.09);
    return h;
  });
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) box(g[0], 0.46, 0.14 + ((r + c) % 3) * 0.16, 0.42, c === 0 ? C.blue : C.steel, -0.84 + c * 0.56, 0.02, -0.55 + r * 0.55, 0.05);

  const nodes: V3[] = [[-1.1, 0.35, 0.4], [-0.3, 1.05, -0.4], [-0.2, 0.3, 0.6], [0.55, 0.9, 0.1], [1.15, 1.55, -0.3]];
  [[0, 1], [0, 2], [2, 3], [1, 3], [3, 4]].forEach(([a, b]) => link(g[1], nodes[a], nodes[b], a === 2 || b === 2 ? C.steel : C.blue));
  nodes.forEach((p, k) => ball(g[1], 0.22, k === 2 ? C.steel : C.blue, ...p));

  [0.55, 1.0, 1.65, 0.8].forEach((h, k) => box(g[2], 0.42, h, 0.55, k === 2 ? TONE.hold : C.blue, -0.85 + k * 0.57, 0.02, 0));

  box(g[3], 1.9, 0.1, 1.5, C.steel, 0.1, 0.02, 0, 0.04);
  const press = stamp(g[3], 0.1, 0.55);

  g.forEach((h, i) => {
    v.item(`m${i}`, h, i === 3 ? (p) => (press.position.y = 0.55 - swing(p) * 0.45) : ripple(h.children.slice(1), 0.4, 0.35));
    v.pickable(h, `m${i}`);
  });
  v.intro = (tl) => g.forEach((_, i) => tl.call(() => (v.run(`m${i}`), v.pick(i)), [], 0.2 + i * 0.7));
  v.onHit = (id) => {
    v.run(id);
    v.pick(num(id));
  };
  v.onSelect = (i) => {
    v.raise([`m${i}`], 0.55);
    v.run(`m${i}`);
  };
}

/** One shop floor for all six roles; the pins move to the parts of it each role watches first. */
function roles(v: View) {
  v.frame = { t: [0, 0.7, 0], dir: [0.6, 0.85, 1], w: v.narrow ? 16.6 : 17.6, h: 10.4 };
  box(v.scene, 13.4, 0.2, 9.4, C.white, 0, -0.34, 0, 0.09);
  const zones = { board: [-4.2, -2.7], press: [0.4, -2.3], mill: [4.3, -2.4], cmm: [-4.1, 2.2], stock: [0.2, 2.3], truck: [4.3, 2.3] };
  type Zone = keyof typeof zones;
  const names = Object.keys(zones) as Zone[];
  const floor = {} as Record<Zone, Solid>;
  const at = {} as Record<Zone, THREE.Group>;
  names.forEach((k) => {
    at[k] = group(v.scene, zones[k][0], 0, zones[k][1]);
    floor[k] = box(at[k], 3.3, 0.14, 2.7, C.pad, 0, -0.12, 0, 0.06, {});
  });

  box(at.board, 2.4, 1.45, 0.16, C.deep, 0, 0.55, 0);
  for (const x of [-0.8, 0.8]) box(at.board, 0.14, 0.55, 0.14, C.steel, x, 0, 0);
  [[1.6, 0.35], [1.1, 0], [1.8, -0.35]].forEach(([w, y]) => box(at.board, w, 0.16, 0.05, C.blue, -(1.9 - w) / 2, 1.2 + y, 0.11, 0.02));
  for (let c = 0; c < 3; c++) {
    const x = c - 1;
    for (const side of [-0.4, 0.4]) box(at.stock, 0.08, 1.6, 0.9, C.deep, x + side, 0, 0);
    [0.15, 0.75, 1.35].forEach((y, k) => {
      box(at.stock, 0.86, 0.06, 0.9, C.steel, x, y, 0, 0.02);
      if ((c + k) % 3 !== 2) box(at.stock, 0.55, 0.36, 0.55, k === 1 ? C.blue : C.white, x, y + 0.06, 0);
    });
  }
  const lorry = truck(at.truck, 0, 0);
  const acts: Record<Zone, Act> = {
    board: ripple(at.board.children.slice(1), 0.3, 0.2),
    stock: ripple(at.stock.children.slice(1), 0.3, 0.2),
    press: CELLS[3](group(at.press, 0, 0.02, 0)),
    mill: CELLS[1](group(at.mill, 0, 0.02, 0)),
    cmm: CELLS[4](group(at.cmm, 0, 0.02, 0)),
    truck: (p) => (lorry.position.x = -swing(p) * 0.7),
  };
  names.forEach((k) => {
    v.item(k, at[k], acts[k]);
    v.pickable(at[k], k);
  });

  const watched: Zone[][] = [
    ["board", "press", "cmm", "mill"], ["board", "mill", "truck", "stock"], ["mill", "press", "board", "cmm"],
    ["press", "mill", "board", "stock"], ["cmm", "press", "stock", "board"], ["stock", "truck", "board", "mill"],
  ];
  const spots = [0, 1, 2, 3].map(() => vec(0, 2, 0));
  const pins = spots.map((p) => v.label({}, () => p.clone(), "pin"));
  let current = -1;
  v.onSelect = (i) => {
    const role = Number(i);
    const used = watched[role] ?? watched[0];
    names.forEach((k) => floor[k].material.color.set(used.includes(k) ? C.picked : C.pad));
    used.forEach((k, n) => {
      spots[n].set(zones[k][0], k === "press" ? 3.4 : k === "board" ? 2.6 : 2.35, zones[k][1]);
      v.write(pins[n], { text: v.params.figures?.[role]?.[n] });
      if (current >= 0 && !v.still) v.items[k].lift = 0.5;
    });
    if (current >= 0) used.forEach((k) => v.run(k));
    current = role;
    v.touch();
  };
  v.onSelect(0);
  v.onHit = (k) => {
    v.items[k].lift = 0.5;
    v.run(k);
    v.ring(at[k as Zone].position);
  };
}

/** Four stairs, one per phase, each a little higher. */
function pilot(v: View) {
  v.frame = { t: [0, 1.6, 0], dir: [0.2, 0.45, 1], w: v.narrow ? 20.8 : 20.3, h: 6.3 };
  const stairs = [0.45, 1.15, 1.95, 2.85].map((h, i) => {
    const g = group(v.scene, -7.4 + i * 4.93, 0, 0);
    const body = box(g, 4.7, h, 2.4, C.white, 0, -0.1, 0, 0.14, {});
    return { g, body, cap: group(g, 0, h - 0.1, 0) };
  });
  const [file, audit, weekly, sign] = stairs.map((s) => s.cap);
  box(file, 1.3, 0.12, 0.95, C.blue, 0, 0, 0, 0.04);
  for (const z of [-0.15, 0.15]) box(file, 0.9, 0.06, 0.12, C.white, 0, 0.12, z, 0.02);
  [0.5, 0.85, 0.65].forEach((h, k) => box(audit, 0.34, h, 0.55, C.blue, -0.5 + k * 0.5, 0, 0, 0.06));
  const loop = group(weekly, 0, 0.72, 0);
  solid(loop, new THREE.TorusGeometry(0.55, 0.14, 18, 48, Math.PI * 1.6), C.blue);
  const head = solid(loop, new THREE.ConeGeometry(0.26, 0.42, 18), C.blue);
  head.position.x = 0.55;
  head.rotation.z = Math.PI;
  const press = stamp(sign, 0, 0);
  const acts: Act[] = [
    (p) => (file.position.y = 0.35 + swing(p) * 0.7),
    ripple([...audit.children], 0.4, 0.5),
    (p) => (loop.rotation.z = -p * Math.PI * 2),
    (p) => (press.position.y = Math.abs(swing(p, 2)) * 0.6),
  ];
  stairs.forEach(({ g }, i) => {
    v.item(`p${i}`, g, acts[i]);
    v.pickable(g, `p${i}`);
  });
  v.intro = (tl) => stairs.forEach(({ g }, i) => tl.from(g.scale, { y: 0.02, duration: 0.55, ease: "back.out(1.4)" }, 0.1 + i * 0.22));
  v.onHit = (id) => v.pick(num(id));
  v.onSelect = (i) => {
    stairs.forEach((s, k) => s.body.material.color.set(k === i ? C.picked : C.white));
    v.raise([`p${i}`], 0.35);
    v.run(`p${i}`);
  };
}

/** One slab per plan level. */
function tier(v: View) {
  const { n = 1, light } = v.params;
  v.frame = { t: [0, 0.2 + (n - 1) * 0.26, 0], dir: [1, 0.75, 1], w: 3.3, h: 2.3 };
  const h = group(v.scene);
  const slabs = Array.from({ length: n }, (_, i) =>
    box(h, 2.1 - i * 0.22, 0.42, 2.1 - i * 0.22, i === n - 1 ? (light ? C.white : C.blue) : light ? 0x8fa8ff : C.steel, 0, i * 0.52, 0, 0.1)
  );
  once(v, h, (p) =>
    slabs.forEach((s, i) => {
      // The bottom slab stays put, unless it is the only one.
      const by = swing(p) * (n === 1 ? 1 : i) * 0.35;
      s.position.y = i * 0.52 + 0.21 + by;
      s.rotation.y = by;
    })
  );
}

/** A small object that plays its one action when it first appears and again on every click. */
function once(v: View, g: THREE.Object3D, act: Act) {
  v.item("x", g, act);
  v.pickable(g, "x");
  v.intro = (tl) => tl.call(() => v.run("x"), [], 0.15);
  v.onHit = v.onSelect = () => v.run("x");
}

function addon(v: View) {
  v.frame = { t: [0, 0.45, 0], dir: [0.7, 0.6, 1], w: 4.6, h: 3.3 };
  const g = group(v.scene);
  box(g, 3.2, 0.14, 2, C.pad, 0, -0.14, 0, 0.06);
  if (v.params.n === 0) {
    const a = group(g, -0.62);
    const b = group(g, 0.62);
    box(a, 0.9, 0.8, 0.9, C.blue, 0, 0.15, 0, 0.18);
    link(a, [-1, 0.55, 0], [-0.45, 0.55, 0], C.deep, 0.14);
    for (const z of [-0.18, 0.18]) cyl(a, 0.08, 0.4, C.steel, 0.55, 0.45, z).rotation.z = Math.PI / 2;
    box(b, 0.9, 0.8, 0.9, C.white, 0, 0.15, 0, 0.18);
    link(b, [0.45, 0.55, 0], [1, 0.55, 0], C.deep, 0.14);
    once(v, g, (p) => {
      a.position.x = -0.62 + swing(p) * 0.24;
      b.position.x = 0.62 - swing(p) * 0.24;
    });
  } else if (v.params.n === 1) {
    const units = [0, 1, 2, 3].map((i) => {
      const unit = group(g, 0, i * 0.4);
      box(unit, 1.3, 0.36, 1.1, i % 2 ? C.white : C.deep, 0, 0, 0, 0.07);
      const light = box(unit, 0.12, 0.1, 0.05, C.ok, 0.42, 0.13, 0.57, 0.02, { emissive: C.ok, emissiveIntensity: 0.4 });
      return { unit, light };
    });
    // Each server slides out and back in turn while its light flares.
    once(v, g, (p) =>
      units.forEach(({ unit, light }, i) => {
        const out = hop(Math.max(0, Math.min(1, p * 2 - i / 3)));
        unit.position.z = out * 0.4;
        light.material.emissiveIntensity = 0.4 + out * 1.4;
      })
    );
  } else {
    box(g, 2.3, 1.3, 0.12, C.deep, 0, 0.45, -0.5);
    box(g, 0.14, 0.45, 0.14, C.steel, 0, 0, -0.5);
    const heights = [0.4, 0.62, 0.86];
    const bars = heights.map((h, i) => box(g, 0.3, h, 0.06, C.blue, -0.6 + i * 0.6, 0.6, -0.41, 0.02));
    for (const x of [-0.8, 0, 0.8]) box(g, 0.55, 0.35, 0.45, C.white, x, 0, 0.55);
    once(v, g, (p) =>
      bars.forEach((b, i) => {
        b.scale.y = 1 - swing(p) * 0.6 * ((i + 1) / 3);
        b.position.y = 0.6 + (heights[i] * b.scale.y) / 2;
      })
    );
  }
}

function medal(v: View) {
  v.frame = { t: [0, 0, 0], dir: [0, 0, 1], w: 3.6, h: 3.6 };
  v.noGround = true;
  const g = emblem(group(v.scene), 0.98);
  g.rotation.y = 0.45;
  once(v, g, (p) => (g.rotation.y = 0.45 + p * Math.PI * 2));
}

/** What sign-in opens: a held press, a stamped decision and the SOP books behind it. */
function gate(v: View) {
  v.frame = { t: [0, 1.3, 0], dir: [0.55, 0.7, 1], w: 11.2, h: 7.9 };
  box(v.scene, 9.2, 0.2, 6, C.white, 0, -0.34, 0, 0.09);
  const press = group(v.scene, -2.3, 0, -0.7);
  pad(press, TONE.hold);
  const doc = group(v.scene, 2.3, 0, -1.1);
  pad(doc, C.blue, 2.6, 2);
  box(doc, 1.7, 0.1, 1.3, C.white, 0, 0.06, 0, 0.04);
  const mark = stamp(doc, 0.25, 0.5);
  const books = group(v.scene, 0.7, 0, 2.2);
  const stack = [C.blue, C.white, C.deep].map((c, i) => box(books, 1.9 - i * 0.12, 0.3, 1.2, c, i * 0.06, -0.14 + i * 0.32, 0, 0.06));
  v.item("press", press, CELLS[3](group(press, 0, 0.04, 0)));
  v.item("doc", doc, (p) => (mark.position.y = 0.5 - swing(p) * 0.34));
  v.item("books", books, ripple(stack, 0.35, 0.4));
  const [hold, sign, cited] = v.params.labels ?? [];
  v.label({ text: hold, tone: "hold" }, () => vec(-2.3, 3.5 + press.position.y, -0.7), "pin");
  v.label({ text: sign }, () => vec(2.3, 2.1 + doc.position.y, -1.1), "pin");
  v.label({ text: cited, tone: "info" }, () => vec(0.7, 1.45 + books.position.y, 2.2), "pin");
  const parts = ["press", "doc", "books"];
  parts.forEach((k) => v.pickable(v.items[k].group, k));
  v.intro = (tl) => parts.forEach((k, i) => tl.from(v.items[k], { drop: 3, duration: 0.7, ease: "bounce.out" }, 0.1 + i * 0.16));
  v.onHit = (k) => v.pick(k);
  v.onSelect = (k) => {
    v.raise([String(k)], 0.55);
    v.run(String(k));
  };
}

/** One binder per SOP; the open one slides forward. */
function sop(v: View) {
  const n = Math.min(6, v.params.n ?? 4);
  v.frame = { t: [0, 1.15, 0], dir: [0.75, 0.55, 1], w: Math.max(7.4, n * 1.55 + 1.2), h: 4.6 };
  box(v.scene, (n || 4) * 1.2 + 1, 0.2, 2.8, C.pad, 0, -0.24, 0, 0.09);
  const books = Array.from({ length: n }, (_, i) => {
    const g = group(v.scene, (i - (n - 1) / 2) * 1.2, 0, 0);
    box(g, 0.78, 2.15 + (i % 2) * 0.25, 1.9, [C.blue, C.deep, C.blue, C.steel][i % 4], 0, 0, 0, 0.1);
    box(g, 0.56, 0.3, 0.04, C.white, 0, 1.35, 0.96, 0.02);
    v.item(`b${i}`, g);
    v.pickable(g, `b${i}`);
    return g;
  });
  pullOut(v, books, 0.85);
  v.intro = (tl) => books.forEach((_, i) => tl.from(v.items[`b${i}`], { drop: 3, duration: 0.6, ease: "bounce.out" }, 0.1 + i * 0.1));
}

/** Picking one of the groups slides it forward and the others back. */
function pullOut(v: View, groups: THREE.Object3D[], by: number) {
  let open = -1;
  v.updaters.push((dt) => {
    let moving = false;
    groups.forEach((g, i) => {
      const d = (i === open ? by : 0) - g.position.z;
      if (Math.abs(d) <= 0.002) return;
      g.position.z += v.still ? d : d * Math.min(1, dt * 8);
      moving = true;
    });
    return moving;
  });
  v.onHit = (id) => v.pick(num(id));
  v.onSelect = (i) => {
    open = Number(i ?? -1);
    v.touch();
  };
}

/** The critical path as linked drums: taller means longer, colour is the verdict. */
function cpm(v: View) {
  const tasks: SceneTask[] = v.params.tasks ?? [];
  const n = tasks.length;
  const tallest = Math.max(1, ...tasks.map((t) => t.forecast));
  const height = (t: SceneTask) => 0.25 + (t.forecast / tallest) * 1.95;
  // Separate drums carry part numbers, which need more room than "WBS-1.4".
  const gap = v.params.apart ? 3.7 : 2.52;
  v.frame = { t: [0, 1.35, 0], dir: [0.15, 0.85, 1], w: Math.max(9, n * gap + (v.narrow ? 0 : 1.4)), h: 7.2 };
  const at = tasks.map((_, i): [number, number] => [(i - (n - 1) / 2) * gap, i % 2 ? -0.8 : 0.9]);
  tasks.forEach((t, i) => {
    const [x, z] = at[i];
    if (i && !v.params.apart) link(v.scene, [at[i - 1][0], 0.1, at[i - 1][1]], [x, 0.1, z], C.blue, 0.11);
    const g = group(v.scene, x, 0, z);
    cyl(g, 0.95, 0.14, C.pad, 0, -0.14, 0);
    const drum = group(g);
    cyl(drum, 0.6, height(t), TONE[t.tone]);
    drum.name = "drum";
    v.item(`t${i}`, g);
    v.pickable(g, `t${i}`);
    v.label({ title: t.code, text: `${t.forecast} ${v.params.days ?? ""}`, tone: "plain" }, () => vec(x, height(t) + (v.narrow ? 1.75 : 1.1) + g.position.y, z), "cell");
  });
  v.intro = (tl) =>
    tasks.forEach((_, i) => tl.from(v.items[`t${i}`].group.getObjectByName("drum")!.scale, { y: 0.02, duration: 0.5, ease: "back.out(1.6)" }, 0.1 + i * 0.14));
  v.onHit = (id) => v.pick(num(id));
  v.onSelect = (i) => v.raise([`t${i}`], 0.6);
}

function kpi(v: View) {
  v.frame = { t: [0, 0.75, 0], dir: [0.7, 0.65, 1], w: 4.6, h: 2.5 };
  const g = group(v.scene);
  if (v.params.n === 0) {
    const tones = (v.params.tones ?? []).slice(0, 8);
    const gap = 0.64;
    const height = (t: VerdictTone) => (t === "hold" ? 1.15 : 0.55);
    const cubes = tones.map((t, i) => box(g, 0.52, height(t), 0.62, t === "hold" ? TONE.hold : C.steel, (i - (tones.length - 1) / 2) * gap));
    once(v, g, ripple(cubes, 0.35, 0.45));
  } else if (v.params.n === 1) {
    const bars = [0, 1, 2, 3].map((i) => box(g, 0.6, 0.35 + i * 0.3, 0.8, C.blue, -1.05 + i * 0.7, 0, 0, 0.09));
    once(v, g, (p) =>
      bars.forEach((d, i) => {
        d.scale.y = 1 + swing(p) * 0.35;
        d.position.y = ((0.35 + i * 0.3) * d.scale.y) / 2;
      })
    );
  } else if (v.params.n === 2) {
    // A gauge filled to the project's own risk.
    const h = 1.6;
    const full = Math.max(0.04, Math.min(1, (v.params.value ?? 0) / 100));
    const fill = cyl(g, 0.62, h * full, full >= 0.6 ? TONE.hold : full >= 0.3 ? TONE.warn : TONE.pass);
    cyl(g, 0.66, h, 0xffffff, 0, 0, 0, { transparent: true, opacity: 0.3, depthWrite: false }).castShadow = false;
    once(v, g, (p) => {
      fill.scale.y = Math.max(0.05, p);
      fill.position.y = (h * full * fill.scale.y) / 2;
    });
  } else {
    const e = emblem(group(g, 0, 0.9, 0), 0.62);
    once(v, g, (p) => (e.rotation.y = p * Math.PI * 2));
  }
}

/** One slab per record, the first record on top. With `tones` each slab shows its verdict and can be picked; without them the newest is blue. */
function ledger(v: View) {
  const { tones } = v.params;
  const n = Math.min(9, v.params.n ?? 0);
  v.frame = { t: [0, n * 0.145, 0], dir: [0.8, 0.6, 1], w: 5.2, h: 2.8 + n * 0.29 };
  box(v.scene, 3.8, 0.2, 2.8, C.pad, 0, -0.2, 0, 0.09);
  const slabs = Array.from({ length: Math.max(1, n) }, (_, i) => {
    const g = group(v.scene, 0, 0.04 + (Math.max(1, n) - 1 - i) * 0.29, 0);
    box(g, 2.6, 0.24, 1.8, n === 0 ? C.white : tones ? TONE[tones[i]] : i === 0 ? C.blue : C.steel, 0, 0, 0, 0.06);
    v.item(`l${i}`, g);
    if (tones) v.pickable(g, `l${i}`);
    return g;
  });
  if (tones) pullOut(v, slabs, 0.8);
  v.intro = (tl) => slabs.forEach((_, i) => tl.from(v.items[`l${i}`], { drop: 2.4, duration: 0.5, ease: "bounce.out" }, (slabs.length - 1 - i) * 0.09));
}

export const SCENES: Record<SceneName, (v: View) => void> = {
  line, upload, steps, gantt, method, roles, pilot, tier, addon, medal, gate, sop, cpm, kpi, ledger,
};
