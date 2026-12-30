"use client";

import { useEffect } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { onWake, renderViews } from "./engine";

function Loop() {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => onWake(() => invalidate()), [invalidate]);
  // Priority 1 takes rendering over from fiber: each view has its own scene and camera.
  useFrame(({ gl }, delta) => {
    if (renderViews(gl, Math.min(delta, 0.05))) invalidate();
  }, 1);
  return null;
}

/** The page's only WebGL context. It stays off screen; views copy their picture out of it. */
export default function Stage() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed left-0 top-0 h-px w-px overflow-hidden opacity-0">
      <Canvas frameloop="demand" shadows="percentage" flat dpr={1} resize={{ scroll: false }}>
        <Loop />
      </Canvas>
    </div>
  );
}
