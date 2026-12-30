"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

/** A figure that rolls from its old value to the new one when the data changes. The first render is already final. */
export function CountUp({ value, format = String }: { value: number; format?: (n: number) => string }) {
  const el = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);

  useGSAP(
    () => {
      if (shown.current === value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        shown.current = value;
        return;
      }
      const from = { n: shown.current };
      if (el.current) el.current.textContent = format(from.n);
      const digits = Number.isInteger(value) ? 0 : 1;
      shown.current = value;
      gsap.to(from, {
        n: value,
        duration: 0.7,
        ease: "power2.out",
        onUpdate: () => {
          if (el.current) el.current.textContent = format(Number(from.n.toFixed(digits)));
        },
        onComplete: () => {
          if (el.current) el.current.textContent = format(value);
        },
      });
    },
    { dependencies: [value] }
  );

  return (
    <span ref={el} className="tabular">
      {format(value)}
    </span>
  );
}
