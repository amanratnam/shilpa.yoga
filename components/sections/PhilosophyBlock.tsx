import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { Snapshot } from "@/components/sections/FeatureSplit";
import { images } from "@/content/images";
import { philosophy } from "@/content/home";

export function PhilosophyBlock() {
  return (
    <Section tone="light" tornEnd={0}>
      <div className="grid items-center gap-14 lg:grid-cols-2 lg:gap-20">
        <div className="relative mx-auto w-full max-w-lg pb-24 pr-16 lg:max-w-none">
          <Reveal><Snapshot image={images.philosophy} aspect="aspect-[4/3]" tilt="-rotate-2" /></Reveal>
          <Reveal delay={0.15} className="absolute bottom-0 right-0 w-[46%]"><Snapshot image={images.aboutPortrait} aspect="aspect-[3/4]" tilt="rotate-3" sizes="22vw" /></Reveal>
        </div>
        <Reveal>
          <SectionHeading eyebrow={philosophy.eyebrow} title={philosophy.heading} onLight />
          <div className="mt-6 flex flex-col gap-4 text-body text-brand-stone">
            {philosophy.paragraphs.map((p) => <p key={p.slice(0, 24)}>{p}</p>)}
          </div>
          <p className="mt-6 text-h2 font-extralight text-brand-green">{philosophy.signature}</p>
        </Reveal>
      </div>
    </Section>
  );
}
