"use client";

import { useEffect, useRef } from "react";
import type { FlowName } from "@/components/journey/engine/flows";

/** An ordinary section that lets the stage show through and drives a flow. */
export function StageZone({ flow, children, ...rest }: { flow: FlowName } & React.ComponentProps<"section">) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let off = () => {}, gone = false;
    void import("@/components/journey/engine/director").then(({ director }) => { if (!gone) off = director.add({ el, flow, onCue: () => {} }); });
    return () => { gone = true; off(); };
  }, [flow]);
  return <section ref={ref} {...rest}>{children}</section>;
}
