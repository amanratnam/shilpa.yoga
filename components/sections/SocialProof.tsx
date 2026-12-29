import { ArrowUpRight } from "lucide-react";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { PoseCut } from "@/components/journey/PoseCut";
import { InstagramIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { siteConfig } from "@/lib/site";
import type { Testimonial } from "@/content/home";

/** What students say, spoken in bubbles around the one listening. */
export function SocialProof({ testimonials }: { testimonials: Testimonial[] }) {
  const [first, second, third] = testimonials;
  const bubble = (t: Testimonial, tail: string, tilt: string, delay: number) => (
    <Reveal delay={delay}>
      <figure className={cn("relative rounded-[2rem] bg-brand-cream p-7 text-brand-ink shadow-[0_24px_60px_-30px_rgba(0,0,0,0.6)] transition-transform duration-500 ease-brand hover:rotate-0 md:p-8", tilt)}>
        <span aria-hidden className={cn("absolute h-7 w-7 rotate-45 bg-brand-cream", tail)} />
        <blockquote className="relative text-h4 font-medium leading-snug">{t.quote}</blockquote>
        <figcaption className="relative mt-4 text-small"><b className="text-brand-green">{t.name}</b><span className="text-brand-stone"> · {t.detail}</span></figcaption>
      </figure>
    </Reveal>
  );
  return (
    <Section tone="dark" torn={2} className="overflow-x-clip">
      <SectionHeading eyebrow="In their words" title="A practice *people stay with*" align="center" />
      <div className="mt-12 grid items-center gap-8 lg:mt-16 lg:grid-cols-[1fr_20rem_1fr] lg:gap-10">
        <div className="flex flex-col gap-8">
          {bubble(first, "-right-2 bottom-12 hidden lg:block", "-rotate-1", 0)}
          {second ? bubble(second, "-right-2 top-12 hidden lg:block", "rotate-1 lg:ml-10", 0.12) : null}
        </div>
        <div className="relative mx-auto hidden w-full max-w-xs lg:block">
          <span aria-hidden className="absolute inset-x-[-20%] top-[8%] aspect-square rounded-full bg-[radial-gradient(closest-side,rgba(201,169,97,0.42),transparent)]" />
          <PoseCut pose="namaste" className="relative mx-auto w-64" />
        </div>
        <div className="flex flex-col gap-8">
          {third ? bubble(third, "-left-2 bottom-12 hidden lg:block", "rotate-1", 0.08) : null}
          <Reveal delay={0.18}>
            <a href={siteConfig.social.instagram} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-5 rounded-[2rem] bg-brand-gold p-6 text-brand-ink transition-transform duration-500 ease-brand -rotate-1 hover:rotate-0 md:p-7 lg:mr-10">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-brand-ink text-brand-gold"><InstagramIcon className="h-6 w-6" /></span>
              <span className="flex-1"><span className="block text-h4 font-black leading-tight">See the practice in motion</span><span className="text-small text-brand-ink/80">Reels & moments from class · {siteConfig.social.instagramHandle}</span></span>
              <ArrowUpRight className="h-6 w-6 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
            </a>
          </Reveal>
        </div>
      </div>
    </Section>
  );
}
