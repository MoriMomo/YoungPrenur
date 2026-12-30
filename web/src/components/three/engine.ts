import * as THREE from "three";
import gsap from "gsap";
import { SCENES } from "./scenes";
import type { SceneName, SceneParams, SceneTask } from "./types";

/*
 * Every 3D view on a page is drawn by the one renderer that <Stage> owns, then copied into that view's own 2D canvas.
 * A page can hold 15 scenes, and browsers drop WebGL contexts beyond about 16, so each view must not open its own.
 */

export type Item = {
  group: THREE.Object3D;
  base: number;
  lift: number;
  target: number;
  /** Extra height used by entrances, on top of the selection lift. */
  drop: number;
  act?: (p: number) => void;
  /** Progress of the running action; -1 when idle. */
  t: number;
};

type Label = { el: HTMLElement; pos: () => THREE.Vector3; row: boolean };
export type LabelText = { title?: string; text?: string; tone?: string };

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const wakers = new Set<() => void>();
/** Called by <Stage>: asks its render loop for a frame. */
export function onWake(wake: () => void) {
  wakers.add(wake);
  wake();
  return () => void wakers.delete(wake);
}
const wake = () => wakers.forEach((w) => w());

const views = new Set<View>();
const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const NARROW = 700;

export class View {
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera();
  frame: { t: [number, number, number]; dir: [number, number, number]; w: number; h: number } = { t: [0, 0, 0], dir: [1, 1, 1], w: 10, h: 6 };
  items: Record<string, Item> = {};
  updaters: ((dt: number, now: number) => boolean)[] = [];
  /** Built paused, so its start state shows until the view is properly on screen. */
  intro?: (tl: gsap.core.Timeline) => void;
  onHit?: (id: string) => void;
  onSelect?: (...ids: (number | string)[]) => void;
  onHot?: (on: boolean) => void;
  onProgress?: (p: number) => void;
  onMove?: (tasks: SceneTask[]) => void;
  noGround = false;
  readonly narrow: boolean;
  readonly still = reducedMotion();
  dirty = true;
  frames = 0;

  private canvas = document.createElement("canvas");
  private ctx = this.canvas.getContext("2d")!;
  private layer = document.createElement("div");
  private labels: Label[] = [];
  private picks: THREE.Object3D[] = [];
  private rings: { mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; t: number }[] = [];
  private visible = false;
  private tl?: gsap.core.Timeline;
  private stop = new AbortController();
  private io: IntersectionObserver;
  private ro: ResizeObserver;

  constructor(
    readonly host: HTMLElement,
    readonly name: SceneName,
    readonly params: SceneParams,
    readonly pick: (id: number | string) => void,
    opts: { intro: boolean; onIntro: () => void; onNarrow: () => void }
  ) {
    this.narrow = host.clientWidth < NARROW;
    this.layer.className = "v3d-layer";
    this.canvas.setAttribute("aria-hidden", "true");
    this.layer.setAttribute("aria-hidden", "true");
    host.append(this.canvas, this.layer);

    SCENES[name](this);
    this.light();
    if (this.intro && opts.intro && !this.still) {
      this.tl = gsap.timeline({ paused: true, onUpdate: () => this.touch() });
      this.intro(this.tl);
    }

    const { signal } = this.stop;
    this.canvas.addEventListener("pointermove", (e) => {
      this.canvas.style.cursor = this.onHit && this.hit(e) ? "pointer" : "";
    }, { signal });
    this.canvas.addEventListener("click", (e) => {
      const id = this.hit(e);
      if (id) this.onHit?.(id);
      this.touch();
    }, { signal });

    this.io = new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting;
      this.touch();
      // A tall scene on a phone never fills the screen, so a third of it is enough to start.
      if (e.intersectionRatio >= 0.3) {
        this.tl?.play();
        opts.onIntro();
      }
    }, { threshold: [0, 0.3] });
    this.ro = new ResizeObserver(() => {
      if (host.clientWidth && host.clientWidth < NARROW !== this.narrow) opts.onNarrow();
      this.touch();
    });
    this.io.observe(host);
    this.ro.observe(host);
    void document.fonts?.ready.then(() => this.touch());
    views.add(this);
  }

  item(id: string, group: THREE.Object3D, act?: Item["act"]) {
    this.items[id] = { group, base: group.position.y, lift: 0, target: 0, drop: 0, act, t: -1 };
  }
  pickable(obj: THREE.Object3D, id: string) {
    obj.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.userData.pick = id;
        this.picks.push(o);
      }
    });
  }
  /** Text is set as text, never HTML: task names come from uploaded files. */
  label(text: LabelText, pos: () => THREE.Vector3, kind: "cell" | "row" | "axis" | "pin") {
    const el = document.createElement("div");
    el.className = `lbl ${kind}`;
    this.layer.append(el);
    this.labels.push({ el, pos, row: kind === "row" });
    this.write(el, text);
    return el;
  }
  write(el: HTMLElement, { title, text, tone }: LabelText) {
    el.replaceChildren(
      ...(title ? [Object.assign(document.createElement("b"), { textContent: title })] : []),
      ...(text ? [Object.assign(document.createElement("span"), { textContent: text })] : [])
    );
    el.dataset.tone = tone ?? "";
  }
  run(id: string) {
    const it = this.items[id];
    if (it?.act && !this.still) it.t = 0;
    this.touch();
  }
  /** Raises the given items and lowers the rest. */
  raise(ids: string[], height: number) {
    Object.entries(this.items).forEach(([id, it]) => (it.target = ids.includes(id) ? height : 0));
    this.touch();
  }
  ring(p: THREE.Vector3) {
    if (this.still) return;
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.02, 48),
      new THREE.MeshBasicMaterial({ color: 0x2457f5, transparent: true, side: THREE.DoubleSide })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(p.x, 0.07, p.z);
    this.scene.add(mesh);
    this.rings.push({ mesh, t: 0 });
    this.touch();
  }
  touch() {
    this.dirty = true;
    wake();
  }

  destroy() {
    this.stop.abort();
    this.tl?.kill();
    this.io.disconnect();
    this.ro.disconnect();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose();
      if (o instanceof THREE.DirectionalLight) o.dispose();
    });
    this.canvas.remove();
    this.layer.remove();
    views.delete(this);
  }

  private light() {
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xaebbe6, 2.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(-6, 16, 9);
    sun.castShadow = true;
    const e = Math.max(this.frame.w, this.frame.h) * 0.75;
    Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 70 });
    const res = this.frame.w > 8 ? 1024 : 512;
    sun.shadow.mapSize.set(res, res);
    sun.shadow.radius = 4;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    if (this.noGround) return;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), new THREE.ShadowMaterial({ opacity: 0.11 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.36;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  private hit(e: MouseEvent): string | null {
    const b = this.canvas.getBoundingClientRect();
    pointer.set(((e.clientX - b.left) / b.width) * 2 - 1, -(((e.clientY - b.top) / b.height) * 2 - 1));
    ray.setFromCamera(pointer, this.camera);
    return ray.intersectObjects(this.picks, false)[0]?.object.userData.pick ?? null;
  }

  /** Advances this view; true while something in it is still moving. */
  private step(dt: number, now: number) {
    let moving = false;
    for (const it of Object.values(this.items)) {
      const d = it.target - it.lift;
      if (this.still || Math.abs(d) <= 0.002) it.lift = it.target;
      else {
        it.lift += d * Math.min(1, dt * 9);
        moving = true;
      }
      it.group.position.y = it.base + it.lift + it.drop;
      if (it.t >= 0) {
        it.t += dt / 0.9;
        it.act?.(Math.min(1, it.t));
        if (it.t >= 1) it.t = -1;
        moving = true;
      }
    }
    this.rings = this.rings.filter((r) => {
      r.t += dt * 1.6;
      r.mesh.scale.setScalar(1 + r.t * 1.4);
      r.mesh.material.opacity = Math.max(0, 1 - r.t);
      moving = true;
      if (r.t < 1) return true;
      this.scene.remove(r.mesh);
      r.mesh.geometry.dispose();
      r.mesh.material.dispose();
      return false;
    });
    for (const u of this.updaters) if (u(dt, now)) moving = true;
    return moving;
  }

  tick(gl: THREE.WebGLRenderer, dt: number, now: number) {
    if (!this.visible) return false;
    const moving = this.step(dt, now);
    if (moving || this.dirty) this.draw(gl);
    return moving;
  }

  private draw(gl: THREE.WebGLRenderer) {
    const cw = this.host.clientWidth;
    const ch = this.host.clientHeight;
    if (!cw || !ch) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(cw * dpr);
    const h = Math.round(ch * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) Object.assign(this.canvas, { width: w, height: h });

    const { t, dir, w: fw, h: fh } = this.frame;
    const vw = Math.max(fw, (fh * cw) / ch);
    const vh = (vw * ch) / cw;
    const cam = this.camera;
    Object.assign(cam, { left: -vw / 2, right: vw / 2, top: vh / 2, bottom: -vh / 2, near: 0.1, far: 300 });
    const target = new THREE.Vector3(...t);
    cam.position.set(dir[0], dir[1], dir[2]).normalize().multiplyScalar(80).add(target);
    cam.lookAt(target);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    const buf = gl.domElement;
    if (buf.width < w || buf.height < h) gl.setSize(Math.max(buf.width, w), Math.max(buf.height, h), false);
    gl.setViewport(0, 0, w, h);
    gl.setScissor(0, 0, w, h);
    gl.setScissorTest(true);
    gl.render(this.scene, cam);
    this.ctx.clearRect(0, 0, w, h);
    this.ctx.drawImage(buf, 0, buf.height - h, w, h, 0, 0, w, h);

    for (const l of this.labels) {
      const p = l.pos().project(cam);
      let x = ((p.x + 1) / 2) * cw;
      if (!l.row) {
        const half = l.el.offsetWidth / 2;
        x = Math.max(half + 4, Math.min(cw - half - 4, x));
      }
      l.el.style.left = `${x}px`;
      l.el.style.top = `${((1 - p.y) / 2) * ch}px`;
    }
    this.dirty = false;
    // Read by the animation check: how often this view has really been painted.
    this.host.dataset.frames = String(++this.frames);
  }
}

/** Draws every visible view; true while another frame is needed. */
export function renderViews(gl: THREE.WebGLRenderer, dt: number) {
  const now = performance.now() / 1000;
  let moving = false;
  views.forEach((v) => {
    if (v.tick(gl, dt, now)) moving = true;
  });
  return moving;
}
