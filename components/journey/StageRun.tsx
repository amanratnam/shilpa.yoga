"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Wind } from "lucide-react";
import { chime, primeAudio, tap } from "@/components/home/chime";
import { TwoVoice } from "@/components/journey/Title";
import { cn } from "@/lib/utils";
import type { Cue, FlowName } from "@/components/journey/engine/flows";

export type Chapter = {
  eyebrow?: React.ReactNode;
  /** Use *asterisks* for the light gold voice. */
  title: string;
  text?: React.ReactNode;
  children?: React.ReactNode;
  /** Ink on a bright sky, cream on a dark one. */
  tone: "cream" | "ink";
  align?: "left" | "center";
  /** Oversized type, for a page's opening line. */
  big?: boolean;
};

const SAY = { in: "inhale", out: "exhale", hold: "hold" } as const;

/**
 * A stretch of scroll that plays a flow. The words are ordinary HTML, all of it
 * present from the start, and each chapter slams in as its poses begin.
 */
export function StageRun({
  flow, screens, chapters, hud = true, breathe = false, first = false, label, id,
}: {
  flow: FlowName;
  /** Length of the run in window heights. */
  screens: number;
  chapters: Chapter[];
  /** Pose card and breath counter. */
  hud?: boolean;
  /** Offer the press-and-hold breath on the opening chapter. */
  breathe?: boolean;
  /** Makes the first title the page's h1 and shows the scroll cue. */
  first?: boolean;
  label: string;
  id?: string;
}) {
  const section = useRef<HTMLElement>(null), bar = useRef<HTMLSpanElement>(null), fill = useRef<HTMLSpanElement>(null);
  const [cue, setCue] = useState<(Cue & { x: number; y: number; n: number }) | null>(null);
  const [holding, setHolding] = useState(false);
  const chapter = cue?.chapter ?? 0;

  useEffect(() => {
    const el = section.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let off = () => {}, gone = false, n = 0;
    void import("@/components/journey/engine/director").then(({ director }) => {
      if (gone) return;
      off = director.add({
        el, flow,
        onCue: (c, a) => setCue({ ...c, ...a, n: n++ }),
        onProgress: (p) => { if (bar.current) bar.current.style.transform = `scaleX(${p.toFixed(4)})`; },
      });
      if (breathe) director.onPress = (v) => { if (fill.current) fill.current.style.transform = `scaleX(${v.toFixed(3)})`; };
    });
    return () => { gone = true; off(); };
  }, [flow, breathe]);

  const hold = (on: boolean) => {
    if (on === holding) return;
    setHolding(on);
    if (on) { primeAudio(); tap(12); chime({ pitch: 174, volume: 0.035 }); } else { tap(8); chime({ pitch: 131, volume: 0.035 }); }
    void import("@/components/journey/engine/director").then((m) => m.director.hold(on));
  };

  const ink = chapters[chapter]?.tone === "ink";
  return (
    <section ref={section} id={id} aria-label={label} className="relative motion-reduce:!h-auto" style={{ height: `${screens * 100}svh` }}>
      <div className={cn("sticky top-0 h-svh overflow-hidden motion-reduce:static motion-reduce:h-auto motion-reduce:overflow-visible", ink ? "text-brand-ink" : "text-brand-cream on-dark")}>
        {chapters.map((c, i) => {
          const on = i === chapter, H = first && i === 0 ? "h1" : "h2", center = c.align === "center";
          return (
            <div key={i} data-on={on} inert={!on || undefined}
              className={cn("j-chapter absolute inset-0 motion-reduce:relative motion-reduce:inset-auto motion-reduce:min-h-[70svh]", c.tone === "ink" ? "j-on-light text-brand-ink motion-reduce:bg-brand-cream" : "j-on-dark text-brand-cream on-dark motion-reduce:bg-brand-green/80", first && i === 0 && "motion-reduce:min-h-svh motion-reduce:!bg-transparent")}>
              <div aria-hidden className={cn("absolute inset-0", c.tone === "ink" ? "j-scrim-light" : "j-scrim-dark", center && "j-scrim-top")} />
              <div className={cn("container-content relative flex h-full flex-col pt-24 md:pt-28", center ? "items-center text-center" : c.big ? "lg:justify-center lg:pt-16" : "lg:justify-center lg:pt-10")}>
                {c.eyebrow ? <p className={cn("j-cap mb-3 text-eyebrow font-semibold uppercase tracking-[0.12em]", c.tone === "ink" ? "text-brand-green" : "text-brand-gold")}>{c.eyebrow}</p> : null}
                <H className={cn("j-title font-black lowercase tracking-[-0.035em]", !center && (c.big ? "lg:max-w-[54%]" : "lg:max-w-[46%]"), c.big ? "text-[clamp(3.1rem,min(7.4vw,13svh),7.2rem)]" : "text-[clamp(2.7rem,min(6.6vw,12svh),6.2rem)]", "leading-[0.9]")}>
                  <TwoVoice text={c.title} onLight={c.tone === "ink"} />
                </H>
                {c.text ? <div className={cn("j-cap j-cap-2 mt-4 max-w-[27rem] text-base font-medium leading-snug md:text-body", c.tone === "ink" ? "text-brand-ink/80" : "text-brand-cream/90")}>{c.text}</div> : null}
                {c.children ? <div className="j-cap j-cap-3 mt-6 w-full lg:mt-8">{c.children}</div> : null}
              </div>
            </div>
          );
        })}

        {/* The breath, called out beside her like a teacher's voice. */}
        {cue && hud && cue.n > 0 ? (
          <span key={cue.n} aria-hidden className={cn("j-say absolute top-[clamp(6rem,var(--y),72%)] z-10 rounded-full bg-brand-gold px-4 py-1.5 text-body font-black lowercase text-brand-ink motion-reduce:hidden",
              // On phones a chapter with buttons reaches further down; stay clear of them.
              chapters[chapter]?.children && "max-lg:top-[clamp(24rem,var(--y),72%)]")}
            style={{ left: `clamp(1rem, ${(cue.x * 100 + 7).toFixed(1)}%, calc(100% - 7rem))`, "--y": `${(cue.y * 100 - 7).toFixed(1)}%`, "--tilt": cue.n % 2 ? "7deg" : "-7deg" } as React.CSSProperties}>
            {SAY[cue.breath]}
          </span>
        ) : null}

        {hud ? (
          <div className={cn("transition-opacity duration-500 pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] motion-reduce:hidden md:p-7", first && chapter === 0 && "opacity-0")}>
            <div className="flex min-w-0 max-w-[15.5rem] flex-1 items-center gap-3 rounded-2xl bg-brand-green-deep/85 p-2.5 pr-4 text-brand-cream backdrop-blur md:max-w-xs">
              <span aria-hidden className={cn("j-lung grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-gold text-brand-ink", cue && `j-lung-${cue.breath}`)}><Wind className="h-5 w-5" strokeWidth={2.25} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-small font-bold leading-tight">{cue?.name || "Settle in"}</span>
                <span className="block truncate text-[0.75rem] italic leading-tight text-brand-cream/70">{cue?.sanskrit || "Sukhasana"}</span>
                <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-brand-cream/20"><span ref={bar} className="block h-full origin-left scale-x-0 rounded-full bg-brand-gold" /></span>
              </span>
            </div>
            <div className="shrink-0 rounded-2xl bg-brand-green-deep/85 px-4 py-2.5 text-right text-brand-cream backdrop-blur">
              <span className="block text-[0.75rem] leading-none text-brand-cream/70">Pose</span>
              <span className="tabular-nums"><span key={cue?.beat ?? 0} className="j-count inline-block text-h3 font-black leading-none">{(cue?.beat ?? 0) + 1}</span><span className="text-small text-brand-cream/70"> / {cue?.count ?? chapters.length}</span></span>
            </div>
          </div>
        ) : null}

        {breathe ? (
          <div className={cn("absolute inset-x-0 bottom-6 z-20 flex justify-center transition-opacity duration-500 motion-reduce:hidden lg:bottom-8 lg:left-[44%]", chapter !== 0 && "pointer-events-none opacity-0")} inert={chapter !== 0 || undefined}>
            <button type="button" data-holding={holding}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); hold(true); }} onPointerUp={() => hold(false)} onPointerCancel={() => hold(false)} onLostPointerCapture={() => hold(false)}
              onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); hold(true); } }} onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") hold(false); }} onBlur={() => hold(false)} onContextMenu={(e) => e.preventDefault()}
              className="j-hold relative flex min-h-14 touch-none select-none items-center gap-3 overflow-hidden rounded-full bg-brand-cream py-1.5 pl-1.5 pr-6 text-[0.9375rem] font-semibold text-brand-ink shadow-[0_14px_40px_-12px_rgba(0,0,0,0.5)]">
              <span ref={fill} aria-hidden className="absolute inset-0 origin-left scale-x-0 bg-brand-gold" />
              <span aria-hidden className="j-ring relative grid h-11 w-11 place-items-center rounded-full bg-brand-green text-brand-gold"><Wind className="h-5 w-5" strokeWidth={2.25} /></span>
              <span className="relative">{holding ? "Breathe in… let go to exhale" : "Press and hold to breathe with me"}</span>
            </button>
          </div>
        ) : null}
        {first && !breathe ? <ChevronDown aria-hidden className={cn("absolute bottom-7 left-1/2 hidden h-6 w-6 -translate-x-1/2 animate-bounce transition-opacity md:block", chapter !== 0 && "opacity-0")} /> : null}
      </div>
    </section>
  );
}
