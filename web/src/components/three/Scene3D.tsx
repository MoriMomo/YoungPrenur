"use client";

import React, { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import type { View } from "./engine";
import type { SceneName, SceneParams, SceneTask } from "./types";

const Stage = dynamic(() => import("./Stage"), { ssr: false });

let wanted = false;
const listeners = new Set<() => void>();
function requestStage() {
  if (wanted) return;
  wanted = true;
  listeners.forEach((l) => l());
}

/** Mounted once in the root layout; loads three.js only after a page shows its first scene. */
export function SceneStage() {
  const on = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => wanted,
    () => false
  );
  return on ? <Stage /> : null;
}

let webgl: boolean | undefined;
function hasWebgl() {
  if (webgl === undefined) {
    const gl = document.createElement("canvas").getContext("webgl2");
    webgl = Boolean(gl);
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    if (!webgl) document.documentElement.classList.add("no-webgl");
  }
  return webgl;
}

/** Remote control for one scene. Commands sent before the scene has loaded are kept and applied when it does. */
class SceneControl {
  private view: View | null = null;
  private picked: (number | string)[] = [];
  private at = 0;
  private tasks: SceneTask[] | null = null;
  attach(view: View | null) {
    this.view = view;
    if (this.picked.length) view?.onSelect?.(...this.picked);
    if (this.at) view?.onProgress?.(this.at);
    if (this.tasks) view?.onMove?.(this.tasks);
  }
  select(...ids: (number | string)[]) {
    this.picked = ids;
    this.view?.onSelect?.(...ids);
  }
  hot(on: boolean) {
    this.view?.onHot?.(on);
    this.view?.touch();
  }
  /** Same tasks, new dates: the bars slide there. */
  move(tasks: SceneTask[]) {
    this.tasks = tasks;
    this.view?.onMove?.(tasks);
  }
  progress(p: number) {
    this.at = p;
    this.view?.onProgress?.(p);
    this.view?.touch();
  }
}
export const useScene = () => useState(() => new SceneControl())[0];

/**
 * A 3D view in the page. Everything it shows or lets people pick must also exist as text or a control nearby:
 * the canvas is hidden from assistive technology, and the whole host disappears without WebGL.
 */
export function Scene3D({
  name,
  params = {},
  className = "",
  control,
  onPick,
  introKey = 0,
}: {
  name: SceneName;
  params?: SceneParams;
  className?: string;
  control?: SceneControl;
  onPick?: (id: number | string) => void;
  /** The entrance plays once per value; change it to replay after new data arrives. */
  introKey?: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const played = useRef<number | null>(null);
  const [layout, setLayout] = useState(0);
  const pick = useEffectEvent((id: number | string) => onPick?.(id));
  const key = JSON.stringify(params);

  useEffect(() => {
    if (!hasWebgl()) return;
    requestStage();
    let view: View | null = null;
    let live = true;
    void import("./engine").then(({ View: Engine }) => {
      if (!live || !host.current) return;
      view = new Engine(host.current, name, JSON.parse(key) as SceneParams, (id) => pick(id), {
        intro: played.current !== introKey,
        onIntro: () => (played.current = introKey),
        onNarrow: () => setLayout((n) => n + 1),
      });
      control?.attach(view);
    });
    return () => {
      live = false;
      control?.attach(null);
      view?.destroy();
    };
  }, [name, key, control, introKey, layout]);

  return <div ref={host} data-scene={name} className={`v3d ${className}`} />;
}
