import { Section, type Tone } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { PoseCut, type Cut } from "@/components/journey/PoseCut";
import { cn } from "@/lib/utils";

export type Feature = { title: string; body: string };

/** Card grounds, all from the palette; the guide steps out of each one. */
const GROUNDS = ["bg-[#2f6249]", "bg-[#a98740]", "bg-[#16302a]", "bg-[#8a7a5c]"];
const POSES: Cut[] = ["triangle", "seat", "tree", "warrior"];

export function FeatureGrid({
  eyebrow, title, intro, items, tone = "light", numbered = false, torn, poses = POSES,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  intro?: React.ReactNode;
  items: Feature[];
  tone?: Tone;
  columns?: 2 | 3 | 4;
  numbered?: boolean;
  torn?: number;
  poses?: Cut[];
}) {
  return (
    <Section tone={tone} torn={torn}>
      <SectionHeading eyebrow={eyebrow} title={title} intro={intro} onLight={tone !== "dark"} />
      <ul className={cn("mt-10 grid gap-5 md:mt-14 md:gap-6", items.length === 4 ? "sm:grid-cols-2 lg:grid-cols-4" : items.length === 2 ? "md:grid-cols-2" : "md:grid-cols-3")}>
        {items.map((item, i) => (
          <Reveal key={item.title} delay={i * 0.09} className="h-full" as="li">
            <div className={cn("group j-snip flex h-full flex-col text-brand-cream", tone === "dark" ? "bg-brand-cream" : "bg-brand-white")}>
              <div className={cn("relative h-64 overflow-hidden md:h-72", GROUNDS[i % GROUNDS.length])}>
                {/* A slow turning sunburst behind her. */}
                <span aria-hidden className="absolute left-1/2 top-1/2 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[repeating-conic-gradient(from_0deg,rgba(247,244,237,0.09)_0deg_10deg,transparent_10deg_20deg)] motion-safe:animate-[spin_90s_linear_infinite]" />
                <PoseCut pose={poses[i % poses.length]} className="absolute inset-x-0 bottom-3 mx-auto max-h-[88%] w-auto max-w-[82%] object-contain transition-transform duration-500 ease-brand group-hover:-translate-y-2 group-hover:scale-[1.04]" />
              </div>
              <div className="j-slope relative -mt-6 flex flex-1 gap-4 bg-[inherit] px-6 pb-8 pt-12 text-brand-ink">
                {numbered ? <span className="text-[3.25rem] font-black leading-[0.8] text-brand-green">{i + 1}</span> : null}
                <div>
                  <h3 className="text-h3 font-black leading-none tracking-tight">{item.title}</h3>
                  <p className="mt-2.5 text-base leading-snug text-brand-stone">{item.body}</p>
                </div>
              </div>
            </div>
          </Reveal>
        ))}
      </ul>
    </Section>
  );
}
