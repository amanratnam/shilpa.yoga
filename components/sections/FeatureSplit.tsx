import { Section, type Tone } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { SmartImage } from "@/components/ui/SmartImage";
import { Reveal } from "@/components/ui/Reveal";
import { cn } from "@/lib/utils";
import type { SiteImage } from "@/content/images";

/** A photograph pinned at a slight angle, straightening when pointed at. */
export function Snapshot({ image, caption, aspect = "aspect-[4/5]", tilt = "-rotate-2", className, sizes }: { image: SiteImage; caption?: string; aspect?: string; tilt?: string; className?: string; sizes?: string }) {
  return (
    <figure className={cn("bg-brand-white p-3 pb-4 text-brand-ink shadow-[0_30px_70px_-30px_rgba(18,36,26,0.55)] transition-transform duration-500 ease-brand hover:rotate-0", tilt, className)}>
      <div className={cn("relative overflow-hidden", aspect)}>
        <SmartImage image={image} fill sizes={sizes ?? "(min-width: 1024px) 42vw, 92vw"} />
      </div>
      {caption ? <figcaption className="mt-3 px-1 text-small italic text-brand-stone">{caption}</figcaption> : null}
    </figure>
  );
}

export function FeatureSplit({
  eyebrow, title, image, imageSide = "right", tone = "dark", caption, aspect = "aspect-[4/5]", torn, children,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  image: SiteImage;
  imageSide?: "left" | "right";
  tone?: Tone;
  caption?: string;
  aspect?: string;
  torn?: number;
  children?: React.ReactNode;
}) {
  const left = imageSide === "left";
  return (
    <Section tone={tone} torn={torn} className="overflow-x-clip">
      <div className="grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-20">
        <Reveal className={cn(left && "lg:order-2")}>
          <SectionHeading eyebrow={eyebrow} title={title} onLight={tone !== "dark"} />
          {children ? <div className="mt-8">{children}</div> : null}
        </Reveal>
        <Reveal delay={0.1} className={cn("mx-auto w-full max-w-md lg:max-w-none", left && "lg:order-1")}>
          <Snapshot image={image} caption={caption} aspect={aspect} tilt={left ? "rotate-2" : "-rotate-2"} />
        </Reveal>
      </div>
    </Section>
  );
}
