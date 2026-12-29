import { cn } from "@/lib/utils";
import { TornEdge } from "@/components/journey/TornEdge";

export type Tone = "light" | "dark" | "white";

type SectionProps = {
  /** Alternating band tone (Section 5). */
  tone?: Tone;
  /** Render children edge-to-edge instead of inside the content container. */
  bleed?: boolean;
  /** Remove default vertical section padding. */
  flush?: boolean;
  /** Give the top a torn-paper edge, for panels that slide over the stage. */
  torn?: number;
  /** The same along the bottom, where the stage opens up again. */
  tornEnd?: number;
  as?: "section" | "div" | "header" | "footer";
  id?: string;
  className?: string;
  containerClassName?: string;
  children: React.ReactNode;
};

const toneClasses: Record<Tone, string> = {
  light: "bg-brand-cream text-brand-ink",
  white: "bg-brand-white text-brand-ink",
  dark: "bg-brand-green text-brand-cream on-dark",
};

/** The tear is drawn in the panel's own colour. */
const edgeClasses: Record<Tone, string> = { light: "text-brand-cream", white: "text-brand-white", dark: "text-brand-green" };

export function Section({
  tone = "light",
  bleed = false,
  flush = false,
  torn,
  tornEnd,
  as: Tag = "section",
  id,
  className,
  containerClassName,
  children,
}: SectionProps) {
  return (
    <Tag id={id} className={cn("relative", toneClasses[tone], className)}>
      {torn !== undefined ? <TornEdge seed={torn} className={edgeClasses[tone]} lip={tone === "dark" ? "#C9A961" : "#1F3D2E"} /> : null}
      {tornEnd !== undefined ? <TornEdge seed={tornEnd} className={cn("bottom-auto top-[calc(100%-1px)] rotate-180", edgeClasses[tone])} lip={tone === "dark" ? "#C9A961" : "#1F3D2E"} /> : null}
      {bleed ? (
        children
      ) : (
        <div className={cn("container-content", !flush && "section-y", containerClassName)}>
          {children}
        </div>
      )}
    </Tag>
  );
}

export function Container({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn("container-content", className)}>{children}</div>;
}
