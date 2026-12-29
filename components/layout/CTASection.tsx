import { Section, type Tone } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Pill } from "@/components/journey/Pill";
import { PoseCut, type Cut } from "@/components/journey/PoseCut";
import { Reveal } from "@/components/ui/Reveal";

export type CTAAction = { label: string; href: string; variant?: "primary" | "secondary"; external?: boolean };

export function CTASection({
  eyebrow, title, subtitle, actions, tone = "dark", torn, pose = "reach",
}: {
  eyebrow?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions: CTAAction[];
  tone?: Tone;
  torn?: number;
  pose?: Cut;
}) {
  const dark = tone === "dark";
  return (
    <Section tone={tone} torn={torn} className="overflow-hidden">
      <div className="grid items-end gap-8 lg:grid-cols-[1.4fr_1fr]">
        <Reveal className="flex flex-col gap-8">
          <SectionHeading eyebrow={eyebrow} title={title} intro={subtitle} titleClassName="text-[clamp(2.6rem,6vw,5rem)] leading-[0.92]" onLight={!dark} />
          <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap">
            {actions.map((a) => (
              <Pill key={a.label} href={a.href} external={a.external} look={a.variant === "secondary" ? (dark ? "line" : "line-dark") : dark ? "gold" : "green"}>{a.label}</Pill>
            ))}
          </div>
        </Reveal>
        <Reveal delay={0.12} className="relative mx-auto -mb-12 hidden md:-mb-24 lg:block">
          <span aria-hidden className="absolute left-1/2 top-6 h-[26rem] w-[26rem] -translate-x-1/2 rounded-full bg-[repeating-conic-gradient(from_0deg,rgba(201,169,97,0.3)_0deg_9deg,transparent_9deg_18deg)] [mask-image:radial-gradient(closest-side,black_40%,transparent)] motion-safe:animate-[spin_80s_linear_infinite]" />
          <PoseCut pose={pose} className="relative h-[30rem] w-auto" />
        </Reveal>
      </div>
    </Section>
  );
}
