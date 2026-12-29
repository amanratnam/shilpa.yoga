"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Section, type Tone } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { PoseCut } from "@/components/journey/PoseCut";
import { Reveal } from "@/components/ui/Reveal";
import { cn } from "@/lib/utils";
import type { AccordionItem } from "@/components/ui/Accordion";

/** Questions as speech bubbles, called out to the guide in the middle. */
export function FAQ({ eyebrow = "Questions", title = "Ask me *anything*", items, tone = "light", torn }: { eyebrow?: string; title?: React.ReactNode; items: AccordionItem[]; tone?: Tone; torn?: number }) {
  // Several can be open at once, so opening one never moves another away.
  const [open, setOpen] = useState<Set<number>>(() => new Set([0]));
  const toggle = (i: number) => setOpen((p) => { const n = new Set(p); if (!n.delete(i)) n.add(i); return n; });
  const dark = tone === "dark", half = Math.ceil(items.length / 2);
  const bubble = (i: number, side: "l" | "r") => {
    const item = items[i], on = open.has(i);
    return (
      <Reveal key={i} delay={(i % half) * 0.07}>
        <div className={cn("relative rounded-[1.75rem] transition-colors duration-300", on ? "bg-brand-green text-brand-cream" : dark ? "bg-brand-cream text-brand-ink" : "bg-brand-white text-brand-ink shadow-[0_18px_44px_-28px_rgba(18,36,26,0.55)]", i % 2 ? "lg:mx-0" : side === "l" ? "lg:mr-8" : "lg:ml-8")}>
          <span aria-hidden className={cn("absolute top-6 hidden h-5 w-5 rotate-45 transition-colors duration-300 lg:block", side === "l" ? "-right-1.5" : "-left-1.5", on ? "bg-brand-green" : dark ? "bg-brand-cream" : "bg-brand-white")} />
          <button type="button" onClick={() => toggle(i)} aria-expanded={on} aria-controls={`faq-${i}`} className="relative flex min-h-16 w-full items-center gap-4 px-6 py-4 text-left">
            <span className="flex-1 text-[1.125rem] font-bold leading-snug">{item.question}</span>
            <span aria-hidden className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full transition-transform duration-300 ease-brand", on ? "rotate-45 bg-brand-gold text-brand-ink" : "bg-brand-green text-brand-cream")}><Plus className="h-5 w-5" strokeWidth={2.5} /></span>
          </button>
          <div id={`faq-${i}`} inert={!on || undefined} className={cn("grid transition-[grid-template-rows,opacity] duration-300 ease-brand", on ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
            <div className="overflow-hidden"><div className="px-6 pb-6 text-base leading-relaxed text-brand-cream/85">{item.answer}</div></div>
          </div>
        </div>
      </Reveal>
    );
  };
  return (
    <Section tone={tone} torn={torn} className="overflow-x-clip">
      <SectionHeading eyebrow={eyebrow} title={title} align="center" onLight={!dark} />
      <div className="mt-10 grid gap-4 lg:mt-14 lg:grid-cols-[1fr_17rem_1fr] lg:gap-8">
        <div className="flex flex-col gap-4">{items.slice(0, half).map((_, i) => bubble(i, "l"))}</div>
        <div className="relative hidden self-start pt-4 lg:block">
          <span aria-hidden className="absolute inset-x-[-30%] top-0 aspect-square rounded-full bg-[radial-gradient(closest-side,rgba(201,169,97,0.4),transparent)]" />
          <PoseCut pose="stand" className="relative mx-auto h-[26rem] w-auto" />
        </div>
        <div className="flex flex-col gap-4">{items.slice(half).map((_, i) => bubble(i + half, "r"))}</div>
      </div>
    </Section>
  );
}
