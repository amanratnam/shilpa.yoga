import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

type Look = "gold" | "green" | "line" | "line-dark";
const looks: Record<Look, { pill: string; dot: string }> = {
  gold: { pill: "bg-brand-gold text-brand-ink hover:bg-[#d8ba75]", dot: "bg-brand-ink text-brand-gold" },
  green: { pill: "bg-brand-green text-brand-cream hover:bg-[#2b5a43]", dot: "bg-brand-gold text-brand-ink" },
  line: { pill: "bg-brand-cream/10 text-brand-cream ring-1 ring-inset ring-brand-cream/45 backdrop-blur-sm hover:bg-brand-cream hover:text-brand-green", dot: "bg-brand-cream text-brand-green" },
  "line-dark": { pill: "bg-brand-white/60 text-brand-green ring-1 ring-inset ring-brand-green/45 hover:bg-brand-green hover:text-brand-cream", dot: "bg-brand-green text-brand-cream" },
};

/** The site's call-to-action: a soft pill with a coin that rolls on hover. */
export function Pill({
  href, children, look = "gold", icon, external, className, onClick, "aria-label": label,
}: {
  href: string;
  children: React.ReactNode;
  look?: Look;
  icon?: React.ReactNode;
  external?: boolean;
  className?: string;
  onClick?: () => void;
  "aria-label"?: string;
}) {
  const cls = cn(
    "j-pill group inline-flex min-h-12 items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-5 text-small sm:min-h-14 sm:gap-3 sm:pr-6 sm:text-[0.9375rem] font-semibold transition-colors duration-300 ease-brand",
    looks[look].pill, className,
  );
  const inner = (
    <>
      <span aria-hidden className={cn("j-coin grid h-9 w-9 shrink-0 sm:h-11 sm:w-11 place-items-center rounded-full", looks[look].dot)}>
        {icon ?? <ArrowRight className="h-5 w-5" strokeWidth={2.25} />}
      </span>
      <span className="flex-1 text-center">{children}</span>
    </>
  );
  if (external || /^(https?:|mailto:|tel:)/.test(href))
    return <a href={href} className={cls} aria-label={label} onClick={onClick} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{inner}</a>;
  return <Link href={href} className={cls} aria-label={label} onClick={onClick}>{inner}</Link>;
}
