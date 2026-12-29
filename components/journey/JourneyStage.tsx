"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { FlowName } from "@/components/journey/engine/flows";

/**
 * Wraps a page whose background is the 3D practice space.
 *
 * The space sits behind everything, fixed to the window. Stretches marked with
 * `<StageRun>` let it show through and drive it as they scroll; every other
 * section is opaque and slides over it. A still of the opening view is in the
 * HTML from the start, so there is something to look at before any 3D loads —
 * and it is all that visitors who prefer reduced motion or save data ever get.
 */
export function JourneyStage({ opening, children }: { opening: FlowName; children: React.ReactNode }) {
  const home = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const el = home.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let gone = false, off = () => {};
    const begin = async () => {
      const { director } = await import("@/components/journey/engine/director");
      if (gone) return;
      off = () => director.detach(el);
      await director.attach(el, () => !gone && setLive(true));
    };
    // Let the page paint and settle first; the 3D is an enhancement.
    const idle = window.requestIdleCallback?.(() => void begin(), { timeout: 900 }) ?? window.setTimeout(() => void begin(), 250);
    return () => {
      gone = true; off();
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle); else clearTimeout(idle);
    };
  }, []);

  useEffect(() => {
    if (!live || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let point: ((x: number, y: number) => void) | null = null;
    void import("@/components/journey/engine/director").then((m) => (point = (x, y) => m.director.point(x, y)));
    const move = (e: PointerEvent) => point?.((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [live]);

  return (
    <div className="relative" data-stage={live ? "live" : "still"}>
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-0 h-lvh overflow-hidden bg-brand-green motion-reduce:absolute motion-reduce:h-svh">
        <div ref={home} className={cn("absolute inset-0 transition-opacity duration-700", live ? "opacity-100" : "opacity-0")} />
        <picture className={cn("transition-opacity duration-700", live && "opacity-0")}>
          <source media="(max-aspect-ratio: 9/10)" srcSet={`/images/guide/${opening}-tall.webp`} />
          <img src={`/images/guide/${opening}-wide.webp`} alt="" fetchPriority="high" className={cn("absolute inset-0 h-full w-full object-cover transition-opacity duration-700 [filter:none]", live && "opacity-0")} />
        </picture>
      </div>
      <div className="relative z-10">{children}</div>
    </div>
  );
}
