import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Section, type Tone } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { SmartImage } from "@/components/ui/SmartImage";
import { Reveal } from "@/components/ui/Reveal";
import { PoseCut } from "@/components/journey/PoseCut";
import { cn } from "@/lib/utils";
import type { Service } from "@/content/services";

export function ServiceCards({
  services, priceLabels, eyebrow = "What I offer", title, intro, tone = "light", torn, end = true,
}: {
  services: Service[];
  /** Live price summary per service key, resolved by the calling page. */
  priceLabels: Record<Service["key"], string>;
  eyebrow?: string;
  title: React.ReactNode;
  intro?: React.ReactNode;
  tone?: Tone;
  torn?: number;
  /** Tear the bottom edge too, when the stage follows. */
  end?: boolean;
}) {
  return (
    <Section tone={tone} torn={torn} tornEnd={end ? 3 : undefined}>
      <SectionHeading eyebrow={eyebrow} title={title} intro={intro} onLight={tone !== "dark"} />
      <div className="mt-12 grid gap-6 md:mt-20 md:grid-cols-2 md:gap-8">
        {services.map((s, i) => (
          <Reveal key={s.key} delay={i * 0.1} className="h-full">
            <Link href={s.href} className="group relative block h-full">
              <PoseCut pose={i ? "squat" : "warrior"} className={cn("absolute right-3 z-10 w-auto transition-transform duration-500 ease-brand group-hover:-translate-y-2 group-hover:rotate-2 md:right-6", i ? "top-10 h-56 md:-top-6 md:h-80" : "top-12 h-48 md:-top-2 md:h-72")} />
              <div className="j-snip flex h-full flex-col bg-brand-white text-brand-ink">
                <div className="relative h-64 overflow-hidden md:h-80">
                  <SmartImage image={s.image} fill sizes="(min-width: 768px) 50vw, 100vw" className="scale-105 object-[30%_50%] blur-[1px] transition-transform duration-700 ease-brand group-hover:scale-110" />
                  <div className={cn("absolute inset-0", i ? "bg-gradient-to-r from-[#7a5f22]/80 to-[#a98740]/70" : "bg-gradient-to-r from-brand-green/85 to-[#2f6249]/75")} />
                  <p className="absolute left-7 top-7 max-w-[9rem] text-eyebrow font-semibold uppercase leading-snug tracking-[0.1em] text-brand-cream">{s.category}</p>
                </div>
                <div className="j-slope relative -mt-7 flex flex-1 flex-col bg-brand-white px-7 pb-8 pt-12">
                  <h3 className="text-h2 font-black leading-none tracking-tight">{s.title}</h3>
                  <p className="mt-3 max-w-md text-body leading-snug text-brand-stone">{s.cardDescription}</p>
                  <p className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-6">
                    <span className="rounded-full bg-brand-green px-4 py-2 text-small font-semibold text-brand-cream">{priceLabels[s.key]}</span>
                    <span className="inline-flex items-center gap-2 text-small font-bold text-brand-green">See how it works <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" strokeWidth={2.5} aria-hidden /></span>
                  </p>
                </div>
              </div>
            </Link>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}
