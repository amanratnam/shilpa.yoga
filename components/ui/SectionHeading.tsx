import { cn } from "@/lib/utils";
import { Eyebrow } from "@/components/ui/Eyebrow";
import { TwoVoice } from "@/components/journey/Title";

export function SectionHeading({
  eyebrow,
  title,
  intro,
  align = "left",
  className,
  titleClassName,
  as: Tag = "h2",
  onLight = false,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  intro?: React.ReactNode;
  align?: "left" | "center";
  className?: string;
  titleClassName?: string;
  as?: "h1" | "h2" | "h3";
  /** On cream or white, where the light gold voice needs a deeper shade. */
  onLight?: boolean;
}) {
  const sizeClass =
    Tag === "h1" ? "text-h1" : Tag === "h3" ? "text-h3" : "text-h2";
  return (
    <div
      className={cn(
        "flex flex-col gap-4",
        align === "center" && "items-center text-center",
        className,
      )}
    >
      {eyebrow ? <Eyebrow className={onLight ? "text-brand-gold-deep" : undefined}>{eyebrow}</Eyebrow> : null}
      <Tag className={cn(sizeClass, "max-w-3xl font-black leading-[0.98] tracking-[-0.03em]", titleClassName)}><TwoVoice text={title} onLight={onLight} /></Tag>
      {intro ? (
        <p
          className={cn(
            "max-w-2xl text-body opacity-80",
            align === "center" && "mx-auto",
          )}
        >
          {intro}
        </p>
      ) : null}
    </div>
  );
}
